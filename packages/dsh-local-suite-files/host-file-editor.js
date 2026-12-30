/**
 * Host half of the local-suite editable file preview.
 *
 * The built-in document preview already claims `dsh-resource://file/session/...`
 * addresses and recognizes formats. This module adds an authenticated read /
 * save surface for text-like files so a document renderer can become editable
 * without reaching into DSH private stores.
 *
 * Confinement rules:
 *  - only `session` file addresses are accepted;
 *  - relative paths may not contain `..`, NUL or separator characters after
 *    percent-decoding, and absolute paths are still checked by `contains`;
 *  - both the file and the session workspace root must map to a Host path, and
 *    the file must be contained by the root (a root that cannot be mapped is
 *    a refusal, never a skipped check);
 *  - saves are optimistic-concurrency writes (`replaceIfVersion`) whenever the
 *    filesystem reports a version, and a requested `.bak` backup must succeed
 *    before the file is touched.
 */
import { isAbsolute, join, basename, dirname, normalize } from 'node:path'
import { json, errorOf, httpError } from './host-common.js'

export const name = 'dsh-local-suite-file-editor'
export const inject = ['connection', 'fs', 'sessions', 'workspaceFiles']

const READ_PATH = '/api/local-suite/session-file'
const SAVE_PATH = '/api/local-suite/session-file-save'
const MAX_BYTES = 8 * 1024 * 1024


export function errorStatus(error) {
  if (Number.isInteger(error?.status)) return error.status
  const code = error && typeof error === 'object' ? String(error.code ?? '') : ''
  if (['ENOENT', 'ENOTDIR', 'FS_NOT_FOUND'].includes(code)) return 404
  if (['EEXIST', 'EISDIR', 'ENOTEMPTY', 'FS_STALE_VERSION', 'FS_AMBIGUOUS_EDIT', 'FS_ALREADY_EXISTS'].includes(code)) return 409
  if (['EACCES', 'EPERM', 'EBUSY', 'EROFS', 'FS_PERMISSION_DENIED', 'FS_SANDBOX_DENIED'].includes(code)) return 403
  if (['FS_TOO_LARGE', 'EFBIG'].includes(code)) return 413
  if (['FS_ABORTED', 'ABORT_ERR'].includes(code)) return 499
  if (['FS_NOT_REGULAR_FILE', 'FS_NOT_TEXT'].includes(code)) return 415
  return 400
}

/** Parse the documented `dsh-resource://file/session/<id>/<path>` address. */
export function parseSessionFileAddress(address) {
  if (typeof address !== 'string' || !address.startsWith('dsh-resource://file/')) return undefined
  try {
    const end = address.search(/[?#]/)
    const body = address.slice('dsh-resource://file/'.length, end === -1 ? undefined : end)
    const [scope, ...rest] = body.split('/')
    if (scope !== 'session') return undefined
    const [id, ...segments] = rest
    if (id === undefined || id === '' || segments.length === 0) return undefined
    return {
      sessionId: decodeURIComponent(id),
      path: segments.map(decodeURIComponent).join('/'),
      hostId: end === -1 ? undefined : new URLSearchParams(address.slice(end + 1).replace(/^#/, '')).get('host') ?? undefined,
    }
  } catch {
    return undefined
  }
}

function isAbsoluteWorkspacePath(value) {
  return value.startsWith('/') || /^[A-Za-z]:[/\\]/.test(value) || value.startsWith('\\\\')
}

async function resolveFile(ctx, address, signal) {
  const parsed = parseSessionFileAddress(address)
  if (parsed === undefined) throw httpError(400, 'only session file addresses can be edited')
  if (parsed.path.includes('\0')) throw httpError(400, 'file address contains a NUL character')
  if (parsed.hostId !== undefined && parsed.hostId !== 'local') {
    throw httpError(400, 'editing files on a remote execution host is not supported')
  }
  const session = ctx.sessions?.get?.(parsed.sessionId)
  let cwd = session?.header?.cwd
  if (typeof cwd !== 'string' || cwd.length === 0) {
    try {
      const scope = await ctx.workspaceFiles?.scopeOf?.(parsed.sessionId, signal)
      // DSH 0.4 replaced WorkspaceFileScope.workspaceRoot with `roots`.
      const roots = Array.isArray(scope?.roots) ? scope.roots : []
      const root = roots.find((binding) => binding?.host?.kind === 'local') ?? roots[0]
      cwd = root?.rootDir ?? scope?.workspaceRoot
    } catch {
      // Fall through to the workspace-unavailable error below.
    }
  }
  if (typeof cwd !== 'string' || cwd.length === 0) throw httpError(400, 'session workspace is unavailable')
  const windows = /^[A-Za-z]:/.test(cwd) || cwd.startsWith('\\\\')
  let rawPath
  if (isAbsoluteWorkspacePath(parsed.path)) {
    rawPath = windows ? normalize(parsed.path.replace(/\//g, '\\')) : normalize(parsed.path)
  } else {
    const segments = []
    for (const segment of parsed.path.split(windows ? /[\\/]/ : '/')) {
      if (segment === '' || segment === '.') continue
      if (segment === '..') throw httpError(400, 'file address contains an unsafe path segment')
      segments.push(segment)
    }
    if (segments.length === 0) throw httpError(400, 'file address has no file name')
    rawPath = join(cwd, ...segments)
  }
  const mapped = ctx.fs.processPathFromHostPath(rawPath)
  if (mapped === undefined) throw httpError(400, 'file is not on this filesystem')
  const target = await ctx.fs.resolve(mapped, { signal })
  const rootMapped = ctx.fs.processPathFromHostPath(cwd)
  if (rootMapped === undefined) throw httpError(400, 'session workspace is not on this filesystem')
  const root = await ctx.fs.resolve(rootMapped, { signal })
  if (!ctx.fs.contains(root, target)) throw httpError(403, 'file is outside the session workspace')
  const info = await ctx.fs.stat(target, signal)
  if (info === undefined || info.type !== 'file') throw httpError(404, 'not a regular file')
  if (info.size !== undefined && info.size > MAX_BYTES) throw httpError(413, 'file is too large to edit')
  const hostPath = ctx.fs.processPath(target)
  if (typeof hostPath !== 'string' || hostPath.length === 0 || !isAbsolute(hostPath)) {
    throw httpError(400, 'file has no verified Host path')
  }
  return { target, info, rawPath: hostPath, path: hostPath }
}

function comparablePath(value) {
  const normalized = normalize(value)
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

async function backupFile(ctx, hostPath, content, signal) {
  const backupPath = `${hostPath}.bak`
  const mapped = ctx.fs.processPathFromHostPath(backupPath)
  if (mapped === undefined) throw httpError(500, 'backup path is not on this filesystem')
  const target = await ctx.fs.resolve(mapped, { signal })
  // The backup must be the literal sibling `<file>.bak`. resolve() follows
  // symlinks, so a pre-existing `.bak` link could otherwise redirect this write
  // outside the workspace.
  const actual = ctx.fs.processPath(target)
  const expected = join(dirname(hostPath), `${basename(hostPath)}.bak`)
  if (typeof actual !== 'string' || comparablePath(actual) !== comparablePath(expected)) {
    throw httpError(403, 'backup path is not a sibling file of the edited file')
  }
  await ctx.fs.writeText(target, content, undefined, signal)
  return backupPath
}

async function handleRead(ctx, request) {
  if (request.method !== 'GET') return json(405, { error: 'GET only' })
  try {
    const address = new URL(request.url).searchParams.get('address')
    const { target, info, path } = await resolveFile(ctx, address, request.signal)
    const content = await ctx.fs.readText(target, request.signal)
    return json(200, {
      path,
      name: basename(path),
      content,
      version: info.version ?? null,
      size: info.size ?? null,
    })
  } catch (error) {
    if (request.signal?.aborted) return json(499, { error: 'cancelled' })
    return json(errorStatus(error), { error: errorOf(error) })
  }
}

async function handleSave(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    let body
    try {
      body = await request.json()
    } catch {
      return json(400, { error: 'invalid JSON body' })
    }
    if (typeof body?.content !== 'string') return json(400, { error: 'missing content' })
    if (Buffer.byteLength(body.content, 'utf8') > MAX_BYTES) return json(413, { error: 'content is too large to edit' })
    const { target, info, path } = await resolveFile(ctx, body.address, request.signal)
    // When the filesystem versions files, a save must present the version it
    // was based on. A missing version is a conflict, not a licence to overwrite.
    if (info.version !== undefined && body.version !== info.version) {
      return json(409, { error: 'file changed since it was opened' })
    }
    const current = await ctx.fs.readText(target, request.signal)
    const backupPath = body.backup === false
      ? null
      : await backupFile(ctx, path, current, request.signal)
    const outcome = await ctx.fs.writeText(
      target,
      body.content,
      info.version !== undefined ? { kind: 'replaceIfVersion', version: info.version } : undefined,
      request.signal,
    )
    return json(200, { saved: true, version: outcome.version ?? null, backupPath })
  } catch (error) {
    if (request.signal?.aborted) return json(499, { error: 'cancelled' })
    return json(errorStatus(error), { error: errorOf(error) })
  }
}

export function apply(ctx) {
  const disposers = []
  try {
    for (const [routePath, methods, handler] of [
      [READ_PATH, ['GET'], handleRead],
      [SAVE_PATH, ['POST'], handleSave],
    ]) {
      const dispose = ctx.connection.fetch.register({
        path: routePath,
        methods,
        requestBody: 'buffered',
        fetch: handler.bind(null, ctx),
      })
      if (typeof dispose === 'function') disposers.push(dispose)
    }
  } catch (error) {
    // Registration failed half way: release the route that did register.
    for (const dispose of disposers.splice(0)) {
      try {
        const pending = dispose()
        if (pending && typeof pending.catch === 'function') pending.catch(() => {})
      } catch {}
    }
    throw error
  }
  ctx.effect(() => async () => {
    await Promise.allSettled(disposers.map(async (dispose) => {
      if (typeof dispose === 'function') await dispose()
    }))
  }, 'local-suite: file editor')
}
