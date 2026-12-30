/**
 * Session workspace moves.
 *
 * A cold session is stored as `<root>/<projectKey(cwd)>/<sessionId>/session.v4.jsonl[.zstd]`.
 * Moving it to another workspace rewrites the header line (cwd), moves the
 * session directory to the destination project key and updates the workspace
 * registry. Everything here is deliberately conservative: every failure path
 * restores the on-disk log, the directory and the registry caches, and a
 * failed rollback is reported instead of being hidden.
 */
import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import path from 'node:path'
import {
  constants as zstdConstants,
  zstdCompressSync,
  zstdDecompressSync,
} from 'node:zlib'
import { errorOf, workspaceMainDirectory } from './host-common.js'
import {
  appendFile,
  copyFile,
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises'

export const name = 'dsh-session-workspace-move'
export const inject = ['tools', 'commands', 'workspaceRegistry', 'sessionPersistence', 'sessions', 'agents']

const ZSTD_MAGIC = 0xfd2fb528
const CHECKSUM_OPTIONS = {
  params: { [zstdConstants.ZSTD_c_checksumFlag]: 1 },
}
const CANCEL_NOTE = '停止运行中的任务不会让会话变冷；关闭该会话的标签页或断开连接后它才会脱离内存。'
const CANCEL_TIMEOUT_MS = 2000
const CANCEL_POLL_MS = 25

function normalizePath(value) {
  if (typeof value !== 'string') return ''
  return process.platform === 'win32' ? path.normalize(value).toLowerCase() : path.normalize(value)
}

function samePath(left, right) {
  const a = normalizePath(left)
  const b = normalizePath(right)
  return a !== '' && a === b
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Structural scan of concatenated Zstandard frames, matching the DSH JSONL backend container. */
export function scanZstdFrames(buffer) {
  const frames = []
  let offset = 0
  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 4) return { frames, tornStart: start }
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) {
      throw new Error(`会话日志 Zstandard 帧头损坏（字节 ${offset}）`)
    }
    offset += 4
    if (offset === buffer.length) return { frames, tornStart: start }
    const descriptor = buffer.readUInt8(offset)
    offset += 1
    if ((descriptor & 0x18) !== 0) throw new Error(`会话日志 Zstandard 保留位非法（字节 ${offset - 1}）`)
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 0x20) !== 0
    const checksum = (descriptor & 0x04) !== 0
    const dictionaryFlag = descriptor & 0x03
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag
    const remainingHeaderBytes = (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
    if (buffer.length - offset < remainingHeaderBytes) return { frames, tornStart: start }
    offset += remainingHeaderBytes
    for (;;) {
      if (buffer.length - offset < 3) return { frames, tornStart: start }
      const blockHeader = buffer.readUIntLE(offset, 3)
      offset += 3
      const lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >>> 1) & 0x03
      const blockSize = blockHeader >>> 3
      if (blockType === 0x03) throw new Error(`会话日志 Zstandard 块类型非法（字节 ${offset - 3}）`)
      const payloadBytes = blockType === 0x01 ? 1 : blockSize
      if (buffer.length - offset < payloadBytes) return { frames, tornStart: start }
      offset += payloadBytes
      if (lastBlock) break
    }
    if (checksum) {
      if (buffer.length - offset < 4) return { frames, tornStart: start }
      offset += 4
    }
    frames.push({ start, end: offset })
  }
  return { frames }
}

/** DSH JSONL backend's readable project-directory key. */
function projectKey(cwd) {
  if (cwd.length === 0) throw new Error('project path is empty')
  let readable = ''
  let separatorRun = false
  for (let i = 0; i < cwd.length; i += 1) {
    const code = cwd.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch === '/' || ch === '\\' || ch === ':') {
      if (!separatorRun) readable += '-'
      separatorRun = true
    } else if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) {
      readable += ch
      separatorRun = false
    } else {
      readable += `~${code.toString(16).toUpperCase().padStart(4, '0')}`
      separatorRun = false
    }
  }
  const slug = readable.replace(/^-+/, '') || 'root'
  return `--${slug.slice(0, 251)}--`
}

function parseHeaderLine(text, label) {
  const newline = text.indexOf('\n')
  if (newline < 0) throw new Error(`${label}: 找不到会话头行`)
  let header
  try {
    header = JSON.parse(text.slice(0, newline))
  } catch (error) {
    throw new Error(`${label}: 会话头不是合法 JSON`, { cause: error })
  }
  if (header?.type !== 'session' || typeof header.id !== 'string') {
    throw new Error(`${label}: 第一行不是受支持的会话头`)
  }
  return { header, rest: text.slice(newline + 1) }
}

export async function rewrittenLog(filePath, newCwd) {
  const bytes = await readFile(filePath)
  if (filePath.endsWith('.zstd')) {
    const { frames, tornStart } = scanZstdFrames(bytes)
    if (tornStart !== undefined || frames.length === 0) {
      throw new Error('会话日志尾部不完整或没有完整帧，拒绝移动')
    }
    const headerFrame = bytes.subarray(frames[0].start, frames[0].end)
    const plain = zstdDecompressSync(headerFrame).toString('utf8')
    const { header, rest } = parseHeaderLine(plain, 'Zstandard 会话日志')
    if (rest.length !== 0) throw new Error('Zstandard 会话头帧必须只包含一行会话头')
    const oldCwd = header.cwd
    const id = header.id
    header.cwd = newCwd
    const newFrame = zstdCompressSync(Buffer.from(`${JSON.stringify(header)}\n`), CHECKSUM_OPTIONS)
    const tail = frames.slice(1).map((frame) => bytes.subarray(frame.start, frame.end))
    return { data: Buffer.concat([newFrame, ...tail]), oldCwd, id }
  }
  const { header, rest } = parseHeaderLine(bytes.toString('utf8'), 'JSONL 会话日志')
  const oldCwd = header.cwd
  const id = header.id
  header.cwd = newCwd
  return { data: Buffer.from(`${JSON.stringify(header)}\n${rest}`), oldCwd, id }
}

export function apply(ctx, config = {}) {
  const historyLimit = Number.isInteger(config.historyLimit) && config.historyLimit > 0
    ? config.historyLimit
    : 200
  let queue = Promise.resolve()

  const persistence = () => ctx.sessionPersistence
  const registry = () => ctx.workspaceRegistry
  /** DSH 0.4 v3 workspaces expose defaultEnvironmentId instead of `path`. */
  const mainDir = (workspace, registryApi = registry()) =>
    workspaceMainDirectory(registryApi, workspace) || undefined

  function storageRoot() {
    const configured = persistence()?.config?.root
    if (typeof configured === 'string' && configured !== '') return path.resolve(configured)
    const home = process.env.DSH_HOME || path.join(homedir(), '.dsh')
    return path.join(home, 'sessions')
  }

  function virtualRoot() {
    return path.resolve(config.virtualRoot || path.join(storageRoot(), 'virtual-groups'))
  }

  function workspaceView(workspace) {
    const directory = workspaceMainDirectory(registry(), workspace)
    return {
      id: String(workspace.id),
      title: workspace.title,
      path: directory,
      sessionIds: [...workspace.sessionIds].map(String),
      virtual: isVirtual(directory),
    }
  }

  function isVirtual(candidate) {
    const root = normalizePath(virtualRoot())
    const value = normalizePath(candidate)
    const relative = path.relative(root, value)
    return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
  }

  function enqueue(operation) {
    const result = queue.then(operation)
    queue = result.then(() => undefined, () => undefined)
    return result
  }

  /** Newest first; the persistence service makes no ordering promise. */
  function byNewest(left, right) {
    const a = Date.parse(left.header?.createdAt ?? '') || 0
    const b = Date.parse(right.header?.createdAt ?? '') || 0
    return b - a
  }

  async function list() {
    const workspaces = registry().list().map(workspaceView)
    const snapshots = await persistence().list()
    const sessions = [...snapshots].sort(byNewest).slice(0, historyLimit).map((snapshot) => {
      const header = snapshot.header
      const owner = workspaces.find((workspace) => samePath(workspace.path, header.cwd))
      const resident = ctx.sessions.get(header.id) !== undefined
      const running = ctx.agents?.get?.(header.id)?.status === 'running'
      return {
        id: String(header.id),
        cwd: header.cwd ?? null,
        createdAt: header.createdAt,
        bytes: snapshot.sizeBytes ?? null,
        location: snapshot.location?.path ?? null,
        workspaceId: owner?.id ?? null,
        live: resident,
        running,
        state: running ? 'running' : resident ? 'resident' : 'cold',
      }
    })
    return {
      workspaces,
      sessions,
      total: snapshots.length,
      virtualRoot: virtualRoot(),
    }
  }

  function findWorkspace(target) {
    const workspaces = registry().list()
    return workspaces.find((workspace) => String(workspace.id) === String(target))
      ?? workspaces.find((workspace) => workspace.title === target)
      ?? workspaces.find((workspace) => samePath(workspaceMainDirectory(registry(), workspace), target))
  }

  /** Serialized through the same queue as moves so two creates cannot race on the title. */
  function createGroup(rawName) {
    return enqueue(() => createGroupUnlocked(rawName))
  }

  async function createGroupUnlocked(rawName) {
    const name = typeof rawName === 'string' ? rawName.trim() : ''
    if (name === '' || name.length > 80) throw new Error('虚拟分组名必须是 1–80 个字符')
    // DSH 0.4 allows duplicate workspace titles; identity is the workspace id.
    const slug = name
      .replace(/[^\p{L}\p{N}._-]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'group'
    const directory = path.join(
      virtualRoot(),
      `${slug}-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`,
    )
    await mkdir(directory, { recursive: true })
    try {
      return await registry().create(directory, name)
    } catch (error) {
      await rm(directory, { recursive: true, force: true }).catch(() => {})
      throw error
    }
  }

  /** DSH has two distinct facts: a turn actively running, and a Session still resident in memory. */
  function sessionState(sessionId) {
    const resident = ctx.sessions.get(sessionId) !== undefined
    const running = ctx.agents?.get?.(sessionId)?.status === 'running'
    return { resident, running, state: running ? 'running' : resident ? 'resident' : 'cold' }
  }

  async function waitForAgentIdle(agent) {
    const deadline = Date.now() + CANCEL_TIMEOUT_MS
    while (agent.status === 'running' && Date.now() < deadline) await sleep(CANCEL_POLL_MS)
    return agent.status !== 'running'
  }

  /**
   * "Freeze" a session: cancel a running turn so its Agent goes idle. This does NOT
   * make the session cold — DSH keeps the Session resident until its owner fiber
   * unloads (close its tab / disconnect). Only a cold session can be file-moved.
   *
   * `cancel(..., { keepInbox: true })` only aborts the active turn; queued input
   * would immediately start the next turn and keep the agent running. When such
   * queued input exists, a second cancel without `keepInbox` clears the queue
   * (the same behaviour as the host's Stop action) and `clearedQueuedInput`
   * reports that this happened.
   */
  async function freezeSession({ sessionId }) {
    if (typeof sessionId !== 'string' || sessionId === '') throw new Error('缺少 sessionId')
    const agent = ctx.agents?.get?.(sessionId)
    if (agent === undefined) {
      const state = sessionState(sessionId)
      if (state.state === 'cold') return { changed: false, sessionId, state: 'cold', reason: 'coldAlready' }
      return { changed: false, sessionId, state: state.state, reason: 'noLiveAgent' }
    }
    const wasRunning = agent.status === 'running'
    if (!wasRunning) {
      return { changed: false, sessionId, state: sessionState(sessionId).state, reason: 'idleAlready', note: CANCEL_NOTE }
    }
    const hadQueuedInput = agent.inbox?.hasPending === true
    agent.cancel({ kind: 'user' }, { keepInbox: true })
    if (hadQueuedInput) agent.cancel({ kind: 'user' })
    const settled = await waitForAgentIdle(agent)
    const after = sessionState(sessionId)
    return {
      changed: true,
      sessionId,
      state: after.state,
      reason: settled ? 'turnCancelled' : 'cancelRequested',
      clearedQueuedInput: hadQueuedInput,
      note: CANCEL_NOTE,
    }
  }

  async function moveSession({ sessionId, target, createGroup: allowCreate = false }) {
    return enqueue(async () => {
      if (typeof sessionId !== 'string' || sessionId === '') throw new Error('缺少 sessionId')
      if (typeof target !== 'string' || target === '') throw new Error('缺少目标工作区')

      const snapshot = await persistence().stat(sessionId)
      if (snapshot === undefined) throw new Error(`持久化存储里没有会话 ${sessionId}`)
      const fromCwd = snapshot.header.cwd
      if (typeof fromCwd !== 'string' || fromCwd === '') {
        throw new Error('该会话没有记录工作目录，不能安全移动')
      }

      // DSH 0.3+ keeps recently viewed sessions resident in memory
      // (`recentViewLimit` defaults to 10, via RecentSessionViews), so closing a
      // tab no longer reliably makes a session cold. When the archive manager
      // overlay is installed, its moveSessionToWorkspace detaches the live
      // agent handle, rewrites the log with backup, refreshes the projection
      // cache and re-attaches at the new cwd — safe for resident sessions too.
        const registryApi = registry()
        if (typeof registryApi?.moveSessionToWorkspace === 'function') {
          let destinationWorkspace = registry().list().find(workspace =>
            String(workspace.id) === target || workspace.title === target || samePath(mainDir(workspace, registryApi), target),
          )
        if (destinationWorkspace === undefined && allowCreate) {
          destinationWorkspace = workspaceView(await createGroupUnlocked(target))
        }
        if (destinationWorkspace === undefined) throw new Error(`目标工作区不存在：${target}`)
        // Keep the registry as the receiver: the overlay method calls
        // `this.enqueueOperation(...)` and fails when detached.
        const overlayMove = registryApi.moveSessionToWorkspace.bind(registryApi)
        const result = await overlayMove({
          sessionId,
          targetWorkspaceId: String(destinationWorkspace.id),
        })
        if (result && result.ok === true) {
          return {
            moved: true, delegated: true, sessionId,
            from: fromCwd, to: mainDir(destinationWorkspace),
            workspaceId: destinationWorkspace.id,
            ...result,
          }
        }
        return result
      }

      // Refuse before creating anything: an invalid or live session must not
      // leave a freshly created virtual group behind.
      const state = sessionState(sessionId)
      if (state.running) {
        throw new Error('会话正在执行任务：Agent 有运行中的轮次。可先冻结（取消轮次），再关闭该会话标签页使其变冷后移动')
      }
      if (state.resident) {
        throw new Error('会话仍驻留在内存中（DSH 的 recentViews 会保留最近打开的会话，默认 10 个；或标签页仍打开）。关闭标签页、将 ui-workspace.recentViewLimit 设为 0，或启用归档管理器以直接移动驻留会话')
      }
      const sourceFile = snapshot.location?.path
      if (typeof sourceFile !== 'string' || sourceFile === '') {
        throw new Error('持久化存储没有给出会话日志路径')
      }
      const sourceDir = path.dirname(sourceFile)
      const root = path.dirname(path.dirname(sourceDir))
      if (!samePath(path.basename(path.dirname(sourceDir)), projectKey(fromCwd))) {
        throw new Error('会话日志目录与记录的工作目录不匹配，拒绝移动以避免写错位置')
      }

      let destination
      let createdDestination = false
      let destDir
      let destPath
      let sourceWorkspace
      let backupFile
      let tempFile
      let moved = false
      let logReplaced = false
      let registryTouched = false
      let detachedSource = false
      let destinationHadSession = false
      const internal = registry()
      const cache = {
        hasHeader: internal.headers?.has?.(sessionId) === true,
        header: internal.headers?.get?.(sessionId),
        hasSessionPath: internal.sessionPaths?.has?.(sessionId) === true,
        sessionPath: internal.sessionPaths?.get?.(sessionId),
        missing: internal.missingSessionPaths?.has?.(sessionId) === true,
        hasInvalid: internal.invalidSessionPaths?.has?.(sessionId) === true,
        invalid: internal.invalidSessionPaths?.get?.(sessionId),
      }
      const restoreCache = () => {
        if (cache.hasHeader) internal.headers?.set?.(sessionId, cache.header)
        else internal.headers?.delete?.(sessionId)
        if (cache.hasSessionPath) internal.sessionPaths?.set?.(sessionId, cache.sessionPath)
        else internal.sessionPaths?.delete?.(sessionId)
        if (cache.missing) internal.missingSessionPaths?.add?.(sessionId)
        else internal.missingSessionPaths?.delete?.(sessionId)
        if (cache.hasInvalid) internal.invalidSessionPaths?.set?.(sessionId, cache.invalid)
        else internal.invalidSessionPaths?.delete?.(sessionId)
      }

      try {
        destination = findWorkspace(target)
        if (destination === undefined) {
          if (!allowCreate) throw new Error(`找不到工作区或虚拟分组：${target}`)
          destination = await createGroupUnlocked(target)
          createdDestination = true
        }
        destPath = mainDir(destination)
        if (destPath === undefined || destPath === '') {
          throw new Error(`目标工作区没有可用的主目录：${target}`)
        }
        if (samePath(fromCwd, destPath)) {
          return { changed: false, sessionId, workspaceId: String(destination.id), cwd: destPath }
        }

        destDir = path.join(root, projectKey(destPath), path.basename(sourceDir))
        if (normalizePath(destDir) === normalizePath(sourceDir)) throw new Error('源目录与目标目录相同')
        try {
          await stat(destDir)
          throw new Error(`目标路径已存在：${destDir}`)
        } catch (error) {
          if (error?.code !== 'ENOENT') throw error
        }

        // The state was checked before creating anything; await points in between
        // could have let another tab open the session. Re-check right before the
        // log is touched and again before the directory moves.
        const stillCold = () => {
          const current = sessionState(sessionId)
          if (current.state === 'cold') return
          throw new Error(current.running
            ? '会话在移动过程中开始执行任务，已中止并保持原状'
            : '会话在移动过程中变为驻留内存，已中止并保持原状')
        }
        stillCold()
        const stamp = new Date().toISOString().replace(/[:.]/g, '-')
        backupFile = `${sourceFile}.bak-session-move-${stamp}`
        tempFile = `${sourceFile}.tmp-session-move-${stamp}`
        await copyFile(sourceFile, backupFile)
        const rewritten = await rewrittenLog(sourceFile, destPath)
        if (rewritten.id !== sessionId) {
          throw new Error('会话日志头里的会话 id 与要移动的会话不一致，拒绝移动')
        }
        if (typeof rewritten.oldCwd !== 'string' || !samePath(rewritten.oldCwd, fromCwd)) {
          throw new Error('会话日志头记录的工作目录与持久化索引不一致，拒绝移动')
        }
        await writeFile(tempFile, rewritten.data, { flag: 'wx' })
        await rename(tempFile, sourceFile)
        logReplaced = true

        const workspaces = registry().list()
        sourceWorkspace = workspaces.find((workspace) => samePath(mainDir(workspace), fromCwd))
          ?? workspaces.find((workspace) => workspace.sessionIds.includes(sessionId))
        destinationHadSession = destination.sessionIds.includes(sessionId)

        await mkdir(path.dirname(destDir), { recursive: true })
        stillCold()
        await rename(sourceDir, destDir)
        moved = true

        // WorkspaceRegistry caches cold headers by id. Publish the rewritten
        // header into that cache before asking the public attach API to
        // validate and durably update the workspace account.
        const newHeader = { ...snapshot.header, cwd: destPath }
        internal.headers?.set?.(sessionId, newHeader)
        internal.sessionPaths?.set?.(sessionId, destPath)
        internal.missingSessionPaths?.delete?.(sessionId)
        internal.invalidSessionPaths?.delete?.(sessionId)
        registryTouched = true

        if (sourceWorkspace !== undefined && sourceWorkspace !== destination
          && sourceWorkspace.sessionIds.includes(sessionId)) {
          await sourceWorkspace.detachSession(sessionId)
          detachedSource = true
        }
        await destination.attachSession(sessionId)
        const verified = await persistence().stat(sessionId)
        if (verified?.header.cwd !== destPath) {
          throw new Error('移动后核验失败：持久化的 cwd 未指向目标工作区')
        }
      } catch (error) {
        const rollbackFailures = []
        if (moved) {
          await rename(destDir, sourceDir).catch((failure) => rollbackFailures.push(`目录回移: ${errorOf(failure)}`))
        }
        // The source log is only replaced by the final rename. If anything failed
        // before that (backup copy, rewrite, temp write) the original is untouched
        // and there is nothing to restore — reporting a bogus restore failure would
        // mislead the user about the state of their log.
        if (logReplaced) {
          await copyFile(backupFile, sourceFile).catch((failure) => rollbackFailures.push(`日志恢复: ${errorOf(failure)}`))
        }
        if (registryTouched) {
          try {
            restoreCache()
            if (!destinationHadSession) await destination?.detachSession(sessionId)
            if (detachedSource) await sourceWorkspace?.attachSession(sessionId)
          } catch (failure) {
            rollbackFailures.push(`工作区归属恢复: ${errorOf(failure)}`)
          }
        }
        if (tempFile !== undefined) await rm(tempFile, { force: true }).catch(() => {})
        if (createdDestination && destination !== undefined) {
          try {
            await registry().delete(destination.id)
            await rm(destPath, { recursive: true, force: true })
          } catch (failure) {
            rollbackFailures.push(`清理新建分组: ${errorOf(failure)}`)
          }
        }
        if (root !== undefined) {
          await appendFile(
            path.join(root, 'session-workspace-move-audit.jsonl'),
            `${JSON.stringify({
              at: new Date().toISOString(),
              sessionId,
              from: fromCwd,
              to: destPath,
              ok: false,
              error: errorOf(error),
              rollbackFailures,
              backup: backupFile,
            })}\n`,
          ).catch(() => {})
        }
        throw new Error(
          `会话移动失败：${errorOf(error)}${rollbackFailures.length > 0 ? `；回滚未完成：${rollbackFailures.join('；')}` : '；已回滚'}`,
          { cause: error },
        )
      }

      const entry = {
        at: new Date().toISOString(),
        sessionId,
        from: fromCwd,
        to: destPath,
        workspaceId: String(destination.id),
        backup: path.join(destDir, path.basename(backupFile)),
      }
      // The move itself already succeeded. An audit-log write failure must not
      // turn that into an error that would make the caller retry or "roll back".
      const auditFailure = await appendFile(
        path.join(root, 'session-workspace-move-audit.jsonl'),
        `${JSON.stringify(entry)}\n`,
      ).then(() => undefined, (error) => errorOf(error))
      return {
        changed: true,
        sessionId,
        from: fromCwd,
        to: destPath,
        workspaceId: String(destination.id),
        workspaceTitle: destination.title,
        backup: entry.backup,
        ...(auditFailure === undefined ? {} : { auditWarning: `移动已完成，但审计日志写入失败：${auditFailure}` }),
      }
    })
  }

  const disposeTool = ctx.tools.register({
    name: 'session_move',

    description: '跨工作区移动冷会话：改写持久化会话头与存储目录，更新工作区归属；也可列出会话/工作区、创建虚拟分组或冻结运行中的轮次。',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'create_group', 'move', 'freeze'],
          description: 'list=列出会话与工作区；create_group=创建虚拟分组；move=移动冷会话；freeze=取消会话运行中的轮次（不会使其变冷）。',
        },
        sessionId: { type: 'string', description: 'move 或 freeze 时的会话 id。' },
        target: { type: 'string', description: '目标工作区 id、标题或虚拟分组名。' },
        name: { type: 'string', description: 'create_group 时的虚拟分组名。' },
        createGroup: { type: 'boolean', description: 'move 时目标不存在是否自动创建虚拟分组。' },
      },
      required: ['action'],
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    execute: async (args) => {
      if (args.action === 'list') return await list()
      if (args.action === 'create_group') {
        const workspace = await createGroup(args.name)
        return { created: true, workspace: workspaceView(workspace) }
      }
      if (args.action === 'freeze') {
        return await freezeSession({ sessionId: args.sessionId })
      }
      if (args.action === 'move') {
        return await moveSession({
          sessionId: args.sessionId,
          target: args.target,
          createGroup: args.createGroup === true,
        })
      }
      throw new Error(`未知操作：${args.action}`)
    },
  })
  ctx.effect(() => disposeTool, 'session-move: tool')

  let disposeCommand
  try {
    disposeCommand = ctx.commands.register({
    name: 'session-move',
    description: '列出工作区/会话、创建虚拟分组、冻结会话轮次，或把冷会话移到另一个工作区',
    input: { hint: '<list|group <name>|freeze <sessionId>|to <sessionId> <workspaceId|groupName>>' },
    recordInput: false,
    handler: async ({ rawInput }) => {
      const input = rawInput.trim()
      try {
        let result
        if (input === '' || input === 'list') {
          result = await list()
        } else if (input.startsWith('{')) {
          const payload = JSON.parse(input)
          if (payload?.action === 'group' || payload?.action === 'create_group') {
            const workspace = await createGroup(payload.name)
            result = { created: true, workspace: workspaceView(workspace) }
          } else if (payload?.action === 'move' || payload?.action === 'to') {
            result = await moveSession({
              sessionId: payload.sessionId,
              target: payload.target,
              createGroup: payload.createGroup === true,
            })
          } else if (payload?.action === 'freeze') {
            result = await freezeSession({ sessionId: payload.sessionId })
          } else {
            result = await list()
          }
        } else {
          const [verb, ...rest] = input.split(/\s+/)
          if (verb === 'group') {
            const workspace = await createGroup(rest.join(' '))
            result = { created: true, workspace: workspaceView(workspace) }
          } else if (verb === 'to') {
            result = await moveSession({ sessionId: rest[0], target: rest.slice(1).join(' ') })
          } else if (verb === 'freeze') {
            result = await freezeSession({ sessionId: rest[0] })
          } else {
            result = await list()
          }
        }
        return { kind: 'success', text: JSON.stringify(result) }
      } catch (error) {
        return { kind: 'error', text: errorOf(error) }
      }
    },
    })
  } catch (error) {
    // The tool registered; a failed command registration must not leave it behind.
    try {
      const pending = disposeTool?.()
      if (pending && typeof pending.catch === 'function') pending.catch(() => {})
    } catch {}
    throw error
  }
  ctx.effect(() => disposeCommand, 'session-move: command')
}
