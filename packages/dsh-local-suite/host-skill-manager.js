/**
 * Host half of the local-suite Skills tab.
 *
 * DSH already owns the skill registry (`ctx.skills`) and the composed filesystem
 * provider. This module adds a small, authenticated surface for the Plugins page:
 * list skills across workspace catalogs, read their bodies and frontmatter,
 * toggle the two invocation flags, and duplicate / create / delete / restore
 * skill files (flat `<name>.md` files as well as `<name>/SKILL.md` bundles).
 *
 * Safety rules enforced here (not in the browser):
 *  - every path is resolved through `ctx.fs` and all Host I/O uses the canonical
 *    `processPath()` result (symlinks are followed to their real target);
 *  - reads and writes only touch files that are in the current skill catalog;
 *  - writes are refused for bundled / runtime sources and for non-regular files;
 *  - new skills may only be created inside roots the catalog already knows;
 *  - writes carry the version observed when the file was read (optimistic
 *    concurrency) and take a backup first; a failed backup aborts the mutation;
 *  - restore is limited to the exact backup file that belongs to the target.
 * No session is opened or switched.
 */
import { randomBytes } from 'node:crypto'
import { isAbsolute, dirname, basename, join } from 'node:path'
import { homedir } from 'node:os'
import { cp, lstat, mkdir, rename, rm } from 'node:fs/promises'
import { json, httpError, readJsonObject as readBody, workspaceMainDirectory } from './host-common.js'

export const name = 'dsh-local-suite-skill-manager'
export const inject = ['connection', 'fs', 'skills', 'tools', 'workspaceRegistry', 'workingDirectory', 'agents']

const LIST_PATH = '/api/local-suite/skills'
const FILE_PATH = '/api/local-suite/skill-file'
const SAVE_PATH = '/api/local-suite/skill-save'
const TOGGLE_PATH = '/api/local-suite/skill-toggle'
const DUPLICATE_PATH = '/api/local-suite/skill-duplicate'
const DELETE_PATH = '/api/local-suite/skill-delete'
const CREATE_PATH = '/api/local-suite/skill-create'
const RESTORE_PATH = '/api/local-suite/skill-restore'
const MAX_BODY_BYTES = 512 * 1024


function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

/** Error with an explicit HTTP status; `errorStatus()` falls back to `code`. */
export { httpError }

/** Map filesystem / Node errors onto HTTP statuses. */
export function errorStatus(error) {
  if (typeof error?.status === 'number') return error.status
  switch (error?.code) {
    case 'ENOENT':
    case 'ENOTDIR':
    case 'FS_NOT_FOUND':
      return 404
    case 'EEXIST':
    case 'ENOTEMPTY':
    case 'EISDIR':
    case 'FS_ALREADY_EXISTS':
    case 'FS_STALE_VERSION':
    case 'FS_AMBIGUOUS_EDIT':
    case 'FS_NOT_OBSERVED':
      return 409
    case 'EACCES':
    case 'EPERM':
    case 'EBUSY':
    case 'EROFS':
    case 'FS_PERMISSION_DENIED':
    case 'FS_SANDBOX_DENIED':
      return 403
    case 'FS_TOO_LARGE':
    case 'EFBIG':
      return 413
    case 'FS_ABORTED':
    case 'ABORT_ERR':
      return 499
    case 'FS_NOT_REGULAR_FILE':
    case 'FS_NOT_TEXT':
      return 415
    default:
      return 400
  }
}

export function isValidSkillName(value) {
  return typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function frontmatterLines(content) {
  if (typeof content !== 'string') return null
  const newline = content.match(/\r?\n/)
  const eol = newline === null ? '\n' : newline[0]
  const lines = content.split(/\r?\n/)
  if (lines[0] === undefined || lines[0].trim() !== '---') return null
  let end = -1
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index].trim() === '---') { end = index; break }
  }
  if (end < 0) return null
  return { lines, end, eol }
}

/**
 * Set a top-level frontmatter key. Only column-0 keys match, so a nested key
 * with the same name (for example inside `metadata:`) is never touched.
 */
function setFrontmatterKey(content, key, value) {
  const parsed = frontmatterLines(content)
  if (parsed === null) return content
  const { lines, eol } = parsed
  let end = parsed.end
  const pattern = new RegExp(`^(${escapeRegExp(key)})(\\s*:\\s*)(.*)$`)
  let found = false
  for (let index = 1; index < end; index += 1) {
    if (!pattern.test(lines[index])) continue
    lines[index] = lines[index].replace(pattern, `$1$2${value}`)
    found = true
  }
  if (!found) {
    lines.splice(end, 0, `${key}: ${value}`)
    end += 1
  }
  return lines.join(eol)
}

/** Update DSH's two skill invocation flags while preserving the rest of the file. */
export function updateInvocationFrontmatter(content, { modelInvocable, userInvocable }) {
  let next = content
  if (typeof modelInvocable === 'boolean') {
    next = setFrontmatterKey(next, 'disable-model-invocation', modelInvocable ? 'false' : 'true')
  }
  if (typeof userInvocable === 'boolean') {
    next = setFrontmatterKey(next, 'user-invocable', userInvocable ? 'true' : 'false')
  }
  return next
}

export function renameFrontmatterName(content, name) {
  if (!isValidSkillName(name)) throw new Error('invalid skill name')
  return setFrontmatterKey(content, 'name', name)
}

function newSkillContent(name, description) {
  const safeDescription = String(description || `Local skill ${name}`).replace(/\s+/g, ' ').trim()
  // A JSON string is a valid YAML double-quoted scalar, so characters such as
  // `: `, `#`, quotes or leading brackets cannot break the frontmatter.
  return `---\nname: ${name}\ndescription: ${JSON.stringify(safeDescription)}\n---\n\n# ${name}\n\nAdd the reusable instructions for this skill here.\n`
}

function parseScalar(value) {
  const text = String(value ?? '').trim()
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    // newSkillContent writes descriptions as JSON strings; decode them back.
    try {
      const decoded = JSON.parse(text)
      if (typeof decoded === 'string') return decoded
    } catch {}
    return text.slice(1, -1)
  }
  if (text.length >= 2 && text.startsWith("'") && text.endsWith("'")) {
    return text.slice(1, -1).replace(/''/g, "'")
  }
  return text
}

function parseBoolean(value) {
  return /^(true|yes|on|1)$/i.test(parseScalar(value))
}

function parseSkillFrontmatter(content) {
  const parsed = frontmatterLines(content)
  if (parsed === null) return {}
  const fields = {}
  // Only column-0 keys are top-level fields; indented keys belong to nested
  // mappings (for example `metadata:`) and must not shadow them.
  for (let index = 1; index < parsed.end; index += 1) {
    const match = parsed.lines[index].match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/)
    if (match !== null) fields[match[1]] = parseScalar(match[2])
  }
  return fields
}

function normalizePathKey(value) {
  let key = String(value ?? '').replace(/\\/g, '/').replace(/\/+$/, '')
  if (key === '' && String(value ?? '').length > 0) key = '/'
  return process.platform === 'win32' ? key.toLowerCase() : key
}

function samePath(left, right) {
  return typeof left === 'string' && typeof right === 'string'
    && left.length > 0 && right.length > 0 && normalizePathKey(left) === normalizePathKey(right)
}

function keyForSkillRoot(hostPath, bundle) {
  return normalizePathKey(bundle ? dirname(dirname(hostPath)) : dirname(hostPath))
}

function cwdForPath(skillPath, cwds) {
  if (typeof skillPath !== 'string' || skillPath.length === 0) return ''
  const key = normalizePathKey(skillPath)
  return cwds.find((cwd) => {
    const root = normalizePathKey(cwd)
    return root !== '' && (key === root || key.startsWith(`${root}/`))
  }) ?? ''
}

/** Classify a discovered skill as project-scoped or global-scoped. */
export function classifySkillScope(source, cwd, currentCwd) {
  const value = String(source ?? '')
  const projectSource = value.startsWith('project-')
  const globalSource = value === 'bundled' || value === 'runtime' || value.startsWith('user-')
  const scope = projectSource ? 'project' : globalSource ? 'global' : (cwd ? 'project' : 'global')
  return {
    scope,
    current: scope === 'project' && samePath(cwd, currentCwd),
  }
}

function skillRoots(cwds) {
  const rows = []
  const add = (value, source, cwd = '', scope = cwd ? 'project' : 'global', label = source) => {
    if (typeof value !== 'string' || value.length === 0) return
    const key = normalizePathKey(value)
    if (rows.some((row) => normalizePathKey(row.path) === key)) return
    rows.push({
      path: value,
      source,
      cwd,
      scope,
      label,
      current: samePath(cwd, cwds[0]),
      editable: source !== 'bundled',
    })
  }
  for (const cwd of cwds) {
    add(join(cwd, '.dsh', 'skills'), 'project-dsh', cwd, 'project', '.dsh/skills')
    add(join(cwd, '.agents', 'skills'), 'project-agents', cwd, 'project', '.agents/skills')
  }
  const dshHome = process.env.DSH_HOME || join(homedir(), '.dsh')
  add(join(dshHome, 'skills'), 'user-dsh', '', 'global', '~/.dsh/skills')
  add(join(homedir(), '.agents', 'skills'), 'user-agents', '', 'global', '~/.agents/skills')
  if (typeof process.env.DSH_BUNDLED_SKILL_DIR === 'string' && process.env.DSH_BUNDLED_SKILL_DIR.length > 0) {
    add(process.env.DSH_BUNDLED_SKILL_DIR, 'bundled', '', 'global', 'bundled')
  }
  return rows
}

async function resolveHostPath(ctx, raw, signal) {
  if (typeof raw !== 'string' || raw.length === 0) return undefined
  const mapped = ctx.fs.processPathFromHostPath(raw)
  if (mapped === undefined) return undefined
  try {
    return await ctx.fs.resolve(mapped, { signal })
  } catch (error) {
    // A missing root is a normal empty state; any other failure (permission,
    // abort, I/O) must surface so the caller can report partial coverage.
    const code = String(error?.code ?? '')
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'FS_NOT_FOUND') return undefined
    throw error
  }
}

/** Resolve a Host path through the composed filesystem to its canonical path. */
async function probeHostPath(ctx, raw, signal) {
  if (typeof raw !== 'string' || raw.length === 0) throw httpError(400, 'missing path')
  if (!isAbsolute(raw) || raw.includes('\0')) throw httpError(400, 'absolute path required')
  const mapped = ctx.fs.processPathFromHostPath(raw)
  if (mapped === undefined) throw httpError(400, 'path is not on this filesystem')
  const target = await ctx.fs.resolve(mapped, { signal })
  const info = await ctx.fs.stat(target, signal)
  let hostPath = raw
  if (typeof ctx.fs.processPath === 'function') {
    const canonical = ctx.fs.processPath(target)
    if (typeof canonical === 'string' && canonical.length > 0) hostPath = canonical
  }
  return { target, info, hostPath }
}

async function discoverLocalSkills(ctx, cwds, signal) {
  const rows = []
  let complete = true
  for (const root of skillRoots(cwds)) {
    let rootTarget
    try {
      rootTarget = await resolveHostPath(ctx, root.path, signal)
    } catch (error) {
      if (signal?.aborted) throw error
      complete = false
      continue
    }
    if (rootTarget === undefined) continue
    let children
    try {
      const rootInfo = await ctx.fs.stat(rootTarget, signal)
      if (rootInfo === undefined || rootInfo.type !== 'directory') continue
      children = await ctx.fs.listDir(rootTarget, signal)
    } catch {
      // Missing roots are a normal empty state; listing failures are reported.
      complete = false
      continue
    }
    for (const child of children) {
      let fileTarget
      let filePath
      if (child.type === 'directory') {
        if (child.target === undefined) { complete = false; continue }
        try {
          const nested = await ctx.fs.listDir(child.target, signal)
          const skillFile = nested.find((entry) => entry.type === 'file' && entry.name.toLowerCase() === 'skill.md')
          if (skillFile === undefined) continue
          fileTarget = skillFile.target
          // Keep the on-disk spelling (`SKILL.md` or `skill.md`); a hard-coded
          // `SKILL.md` misses the file on case-sensitive file systems.
          filePath = join(root.path, child.name, skillFile.name)
        } catch {
          complete = false
          continue
        }
      } else if (child.type === 'file' && /\.md$/i.test(child.name)) {
        fileTarget = child.target
        filePath = join(root.path, child.name)
      } else {
        continue
      }
      try {
        const content = await ctx.fs.readText(fileTarget, signal)
        const fields = parseSkillFrontmatter(content)
        const fallback = child.type === 'directory'
          ? child.name
          : child.name.replace(/\.(md|markdown)$/i, '')
        const name = fields.name || fallback
        if (typeof name !== 'string' || name.length === 0) continue
        const valid = isValidSkillName(name) && Boolean(fields.description)
        rows.push({
          name,
          description: fields.description || '',
          whenToUse: fields.whenToUse || fields['when-to-use'] || '',
          modelInvocable: !parseBoolean(fields['disable-model-invocation']),
          userInvocable: fields['user-invocable'] === undefined ? true : parseBoolean(fields['user-invocable']),
          source: root.source,
          sourceLabel: root.label,
          scope: root.scope,
          current: root.current === true,
          provider: 'filesystem',
          path: filePath,
          cwd: root.cwd,
          resourceBase: null,
          editable: root.source !== 'bundled',
          issues: valid ? [] : ['invalid-frontmatter'],
          status: valid ? 'ok' : 'warning',
          version: null,
        })
      } catch {
        // One unreadable skill must not hide its siblings, but coverage is partial.
        complete = false
      }
    }
  }
  return { rows, complete }
}

function skillView(skill, cwd, currentCwd = '') {
  const invocation = skill.invocation && typeof skill.invocation === 'object' ? skill.invocation : {}
  const name = String(skill.name ?? '')
  const path = typeof skill.path === 'string' ? skill.path : ''
  const source = String(skill.source ?? 'custom')
  const { scope, current } = classifySkillScope(source, cwd, currentCwd)
  const issues = []
  if (!isValidSkillName(name)) issues.push('invalid-name')
  if (!String(skill.description ?? '').trim()) issues.push('missing-description')
  if (path !== '') {
    const file = basename(path)
    const parent = basename(dirname(path))
    const flat = file.toLowerCase().replace(/\.(md|markdown)$/, '')
    const matches = file.toLowerCase() === 'skill.md' ? parent.toLowerCase() === name.toLowerCase() : flat === name
    if (!matches) issues.push('path-name-mismatch')
  }
  const editable = path !== '' && !/^(bundled|runtime)$/.test(source)
  return {
    name,
    description: String(skill.description ?? ''),
    whenToUse: typeof skill.whenToUse === 'string' ? skill.whenToUse : '',
    modelInvocable: invocation.modelInvocable !== false,
    userInvocable: invocation.userInvocable !== false,
    source,
    sourceLabel: typeof skill.sourceLabel === 'string' && skill.sourceLabel !== '' ? skill.sourceLabel : source,
    scope,
    current,
    provider: String(skill.provider ?? 'unknown'),
    path,
    hostPath: '',
    bundle: false,
    cwd: typeof cwd === 'string' ? cwd : '',
    resourceBase: skill.resourceBase && typeof skill.resourceBase === 'object' ? skill.resourceBase : null,
    editable,
    issues,
    status: issues.length === 0 ? 'ok' : 'warning',
    version: null,
  }
}

/** The active session's cwd, when the call comes from a running agent. */
function activeSessionCwd(ctx) {
  const cwdOf = (session) => {
    if (session === undefined || session === null) return ''
    try {
      const mapped = ctx.workingDirectory?.get?.(session)
      if (typeof mapped === 'string' && mapped.length > 0) return mapped
    } catch {}
    const header = session.header
    return typeof header?.cwd === 'string' ? header.cwd : ''
  }
  try {
    const agent = ctx.agents?.currentInitiator?.()
    const session = agent?.session
      ?? (agent?.id !== undefined ? ctx.sessions?.get?.(agent.id) : undefined)
    return cwdOf(session)
  } catch {
    return ''
  }
}

function workspaceCwds(ctx) {
  const rows = []
  const add = (value) => {
    if (typeof value !== 'string' || value.length === 0) return
    const key = normalizePathKey(value)
    if (rows.some((row) => normalizePathKey(row) === key)) return
    rows.push(value)
  }
  add(activeSessionCwd(ctx))
  try { add(ctx.workingDirectory?.defaultDirectory) } catch {}
  try {
    for (const workspace of ctx.workspaceRegistry?.list?.() ?? []) {
      add(workspaceMainDirectory(ctx.workspaceRegistry, workspace) || workspace.path || workspace.cwd)
    }
  } catch {}
  if (rows.length === 0) add(process.cwd())
  return rows
}

/**
 * Collect every skill visible to the registry (authoritative for invocation
 * policy), topping up with a direct scan of the documented local roots when a
 * provider misses them. Every entry — not only the first page — is enriched
 * with its canonical Host path, version and editability.
 */
export async function collectSkills(ctx, signal) {
  const cwds = workspaceCwds(ctx)
  const currentCwd = cwds[0] ?? ''
  const rootRows = skillRoots(cwds)
  const roots = rootRows.map((row) => row.path)
  const seen = new Set()
  const skills = []
  let complete = true

  // Canonical form of each documented root (best effort; used for rootKeys).
  // `rootTargets` lets a write check prove that a skill still lives inside one
  // of these roots even when its path went through a symlink.
  const rootKeys = new Set()
  const rootTargets = []
  for (const row of rootRows) {
    let canonical = row.path
    let target
    try {
      const mapped = ctx.fs.processPathFromHostPath(row.path)
      if (mapped !== undefined) {
        target = await ctx.fs.resolve(mapped, { signal })
        const real = typeof ctx.fs.processPath === 'function' ? ctx.fs.processPath(target) : undefined
        if (typeof real === 'string' && real.length > 0) canonical = real
      }
    } catch {}
    if (row.editable) {
      rootKeys.add(normalizePathKey(canonical))
      if (target !== undefined) rootTargets.push(target)
    }
  }
  const insideKnownRoot = (target) => {
    if (target === undefined || typeof ctx.fs.contains !== 'function') return false
    return rootTargets.some((rootTarget) => {
      try {
        return ctx.fs.contains(rootTarget, target)
      } catch {
        return false
      }
    })
  }

  const add = (view) => {
    if (view.name.length === 0) return
    const key = view.path !== ''
      ? `path:${normalizePathKey(view.hostPath || view.path)}`
      : `name:${view.name}|${view.provider}|${view.source}`
    if (seen.has(key)) return
    seen.add(key)
    skills.push(view)
  }

  if (ctx.skills && typeof ctx.skills.snapshot === 'function') {
    const observe = (snapshot, cwd) => {
      for (const skill of Array.isArray(snapshot?.skills) ? snapshot.skills : []) {
        const inferredCwd = cwd || cwdForPath(skill?.path, cwds)
        add(skillView(skill, inferredCwd, currentCwd))
      }
      if (snapshot?.complete === false) complete = false
    }
    for (const cwd of cwds) {
      try {
        observe(await ctx.skills.snapshot({ cwd, signal }), cwd)
      } catch {
        complete = false
      }
    }
    try {
      observe(await ctx.skills.snapshot({ signal }), '')
    } catch {
      complete = false
    }
  } else {
    complete = false
  }

  try {
    const discovered = await discoverLocalSkills(ctx, cwds, signal)
    for (const row of discovered.rows) add(row)
    if (!discovered.complete) complete = false
  } catch {
    complete = false
  }

  // First pass: resolve every entry to its canonical file and version.
  const inspected = []
  for (const skill of skills) {
    skill.version = null
    skill.hostPath = ''
    skill.bundle = false
    if (skill.path === '') { skill.editable = false; continue }
    let probe
    try {
      probe = await probeHostPath(ctx, skill.path, signal)
    } catch {
      skill.editable = false
      continue
    }
    if (probe.info === undefined || probe.info.type !== 'file') {
      skill.editable = false
      continue
    }
    skill.hostPath = probe.hostPath
    skill.version = probe.info.version ?? null
    // Editable only when the real target still sits inside a documented,
    // editable skill root. A symlinked skill that points elsewhere (or a
    // provider-root skill outside the known roots) stays read-only, so its
    // folder can never become a writable root by implication.
    skill.editable = !/^(bundled|runtime)$/.test(skill.source) && insideKnownRoot(probe.target)
    inspected.push(skill)
  }
  // A `skill.md` file directly inside a skill root is a flat skill; only a
  // `skill.md` one level below a root belongs to a bundle folder.
  for (const skill of inspected) {
    if (basename(skill.hostPath).toLowerCase() !== 'skill.md') continue
    const parent = dirname(skill.hostPath)
    if (rootKeys.has(normalizePathKey(parent))) continue
    skill.bundle = true
  }
  // Editable skills may define a nested root (for example `<root>/group/x.md`);
  // because editability now requires containment, every such key stays inside
  // a documented root.
  for (const skill of inspected) {
    if (skill.editable) rootKeys.add(keyForSkillRoot(skill.hostPath, skill.bundle))
  }
  // Canonical paths dedupe: the registry entry is added before the local
  // fallback, so a symlinked duplicate keeps the authoritative invocation flags.
  const unique = new Set()
  let write = 0
  for (const skill of skills) {
    const key = skill.path !== ''
      ? `path:${normalizePathKey(skill.hostPath || skill.path)}`
      : `name:${skill.name}|${skill.provider}|${skill.source}`
    if (unique.has(key)) continue
    unique.add(key)
    skills[write] = skill
    write += 1
  }
  skills.length = write

  skills.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    || normalizePathKey(a.path).localeCompare(normalizePathKey(b.path)))

  const projects = cwds.map((cwd) => ({
    cwd,
    current: samePath(cwd, currentCwd),
    count: skills.filter((skill) => skill.scope === 'project' && samePath(skill.cwd, cwd)).length,
  }))
  const scopeCounts = {
    project: skills.filter((skill) => skill.scope === 'project').length,
    global: skills.filter((skill) => skill.scope === 'global').length,
    current: skills.filter((skill) => skill.current === true).length,
  }
  return {
    skills,
    complete,
    cwds,
    roots,
    rootInfo: rootRows,
    rootKeys: [...rootKeys],
    projects,
    scopeCounts,
  }
}

/**
 * Find the catalog entry for a Host path. The catalog is rebuilt on every call
 * so a path that is not (or no longer) a skill can never be read or written.
 */
async function catalogSkill(ctx, raw, signal) {
  const probe = await probeHostPath(ctx, raw, signal)
  const key = normalizePathKey(probe.hostPath)
  const result = await collectSkills(ctx, signal)
  const skill = result.skills.find((item) => item.path !== ''
    && normalizePathKey(item.hostPath || item.path) === key)
  if (skill === undefined) throw httpError(404, 'skill is not found in the current catalog')
  return { skill, result }
}

/** Writes are limited to catalog skills that are local, regular and not bundled. */
async function assertEditableSkill(ctx, raw, signal) {
  const { skill } = await catalogSkill(ctx, raw, signal)
  if (skill.editable !== true) throw httpError(403, 'this skill source is read-only')
  return skill
}

/** Open the canonical file behind a catalog entry, requiring a regular file. */
async function openHostFile(ctx, raw, signal) {
  const probe = await probeHostPath(ctx, raw, signal)
  if (probe.info === undefined || probe.info.type !== 'file') {
    throw httpError(404, 'skill file is not found')
  }
  return probe
}

function backupPathFor(skill) {
  const host = skill.hostPath || skill.path
  if (skill.bundle) {
    // A bundle is backed up as a whole sibling folder (like `<name>.bak`), so
    // deleting or editing it keeps every resource file for a later restore.
    return `${dirname(host)}.bak`
  }
  return `${host}.bak`
}

/**
 * Write a flat skill's previous content next to it. The backup path must be
 * exactly the sibling that belongs to the skill (a symlinked or redirected
 * backup is refused) and an existing backup must be a regular file. Any
 * failure aborts the mutation: the caller never reports a backup that does
 * not exist.
 */
async function backupHostFile(ctx, backupPath, content, signal) {
  const probe = await probeHostPath(ctx, backupPath, signal)
  if (normalizePathKey(probe.hostPath) !== normalizePathKey(backupPath)) {
    throw httpError(403, 'backup file does not match the skill path')
  }
  if (probe.info !== undefined && probe.info.type !== 'file') {
    throw httpError(409, 'backup path is not a regular file')
  }
  await ctx.fs.writeText(probe.target, content, undefined, signal)
  return backupPath
}

/**
 * Replace the sibling backup folder of a bundle with a full copy of the
 * bundle's current files. The copy is staged under a random sibling name and
 * swapped in with rename, so an interrupted backup never leaves a half copy
 * at `backupDir`.
 */
async function backupBundleDir(ctx, bundleDir, backupDir, signal) {
  const probe = await probeHostPath(ctx, backupDir, signal)
  if (normalizePathKey(probe.hostPath) !== normalizePathKey(backupDir)) {
    throw httpError(403, 'backup folder does not match the skill folder')
  }
  if (probe.info !== undefined && probe.info.type !== 'directory') {
    throw httpError(409, 'backup path is not a folder')
  }
  if (normalizePathKey(probe.hostPath) === normalizePathKey(bundleDir)) {
    throw httpError(400, 'backup folder cannot be the skill folder itself')
  }
  const stagingDir = join(dirname(backupDir), `.${basename(backupDir)}.tmp-${randomBytes(4).toString('hex')}`)
  try {
    await cp(bundleDir, stagingDir, { recursive: true, force: false, errorOnExist: true })
    if (probe.info !== undefined) await rm(backupDir, { recursive: true, force: true })
    await rename(stagingDir, backupDir)
  } catch (error) {
    await rm(stagingDir, { recursive: true, force: true }).catch(() => {})
    throw error
  }
  return backupDir
}

/** Back up the skill before a mutation; returns the backup path that was written. */
async function backupSkill(ctx, skill, before, signal) {
  const backupPath = backupPathFor(skill)
  if (skill.bundle) {
    await backupBundleDir(ctx, dirname(skill.hostPath), backupPath, signal)
    return backupPath
  }
  return backupHostFile(ctx, backupPath, before, signal)
}

function checkVersion(info, version, requireVersion) {
  if (info?.version === undefined) return
  if (version === undefined || version === null) {
    if (requireVersion) throw httpError(409, 'skill file version is missing; reload and try again')
    return
  }
  if (version !== info.version) throw httpError(409, 'skill file changed since it was opened')
}

async function pathExists(hostPath) {
  try {
    await lstat(hostPath)
    return true
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false
    throw error
  }
}

async function saveSkill(ctx, input, signal) {
  if (typeof input?.content !== 'string') throw httpError(400, 'missing content')
  if (Buffer.byteLength(input.content, 'utf8') > MAX_BODY_BYTES) throw httpError(413, 'skill file content is too large')
  const skill = await assertEditableSkill(ctx, input.path, signal)
  const { target, info, hostPath } = await openHostFile(ctx, skill.hostPath, signal)
  skill.hostPath = hostPath
  checkVersion(info, input.version, true)
  const before = await ctx.fs.readText(target, signal)
  const backupPath = await backupSkill(ctx, skill, before, signal)
  const outcome = await ctx.fs.writeText(
    target,
    input.content,
    info.version !== undefined ? { kind: 'replaceIfVersion', version: info.version } : undefined,
    signal,
  )
  return { saved: true, path: skill.path, version: outcome.version ?? null, backupPath }
}

async function toggleSkill(ctx, input, signal) {
  const { modelInvocable, userInvocable } = input ?? {}
  if (modelInvocable !== undefined && typeof modelInvocable !== 'boolean') {
    throw httpError(400, 'modelInvocable must be a boolean')
  }
  if (userInvocable !== undefined && typeof userInvocable !== 'boolean') {
    throw httpError(400, 'userInvocable must be a boolean')
  }
  if (modelInvocable === undefined && userInvocable === undefined) {
    throw httpError(400, 'provide modelInvocable or userInvocable')
  }
  const skill = await assertEditableSkill(ctx, input.path, signal)
  const { target, info, hostPath } = await openHostFile(ctx, skill.hostPath, signal)
  skill.hostPath = hostPath
  const content = await ctx.fs.readText(target, signal)
  if (frontmatterLines(content) === null) throw httpError(400, 'skill file has no YAML frontmatter to update')
  const next = updateInvocationFrontmatter(content, { modelInvocable, userInvocable })
  if (next === content) {
    return { changed: false, path: skill.path, content, version: info.version ?? null }
  }
  const backupPath = await backupSkill(ctx, skill, content, signal)
  const outcome = await ctx.fs.writeText(
    target,
    next,
    info.version !== undefined ? { kind: 'replaceIfVersion', version: info.version } : undefined,
    signal,
  )
  return { changed: true, path: skill.path, content: next, version: outcome.version ?? null, backupPath }
}

async function duplicateSkill(ctx, input, signal) {
  if (!isValidSkillName(input?.name)) throw httpError(400, 'invalid skill name')
  const skill = await assertEditableSkill(ctx, input.path, signal)
  const { target, info, hostPath } = await openHostFile(ctx, skill.hostPath, signal)
  const content = await ctx.fs.readText(target, signal)
  if (Buffer.byteLength(content, 'utf8') > MAX_BODY_BYTES) throw httpError(413, 'skill file is too large to duplicate')
  const next = renameFrontmatterName(content, input.name)
  if (skill.bundle) {
    const rootDir = dirname(dirname(hostPath))
    const destDir = join(rootDir, input.name)
    // Keep the source's on-disk spelling (`SKILL.md` or `skill.md`).
    const destFile = join(destDir, basename(hostPath))
    if (await pathExists(destDir) || await pathExists(join(rootDir, `${input.name}.md`))) {
      throw httpError(409, 'a skill with this name already exists')
    }
    // Copy and rewrite in a private staging folder, then publish it with a
    // single rename. A failure can only ever delete this request's staging
    // folder — never a destination another request or process just created.
    const stagingDir = join(rootDir, `.${input.name}.copy-${randomBytes(4).toString('hex')}`)
    try {
      await cp(dirname(hostPath), stagingDir, { recursive: true, force: false, errorOnExist: true })
      const dest = await openHostFile(ctx, join(stagingDir, basename(hostPath)), signal)
      const outcome = await ctx.fs.writeText(
        dest.target,
        next,
        dest.info.version !== undefined ? { kind: 'replaceIfVersion', version: dest.info.version } : undefined,
        signal,
      )
      if (await pathExists(destDir) || await pathExists(join(rootDir, `${input.name}.md`))) {
        throw httpError(409, 'a skill with this name already exists')
      }
      await rename(stagingDir, destDir)
      return { path: destFile, version: outcome.version ?? null, sourceVersion: info.version ?? null, duplicated: true }
    } catch (error) {
      try { await rm(stagingDir, { recursive: true, force: true }) } catch {}
      throw error
    }
  }
  const rootDir = dirname(hostPath)
  const destFile = join(rootDir, `${input.name}.md`)
  if (await pathExists(destFile) || await pathExists(join(rootDir, input.name))) {
    throw httpError(409, 'a skill with this name already exists')
  }
  const dest = await probeHostPath(ctx, destFile, signal)
  const outcome = await ctx.fs.writeText(dest.target, next, { kind: 'createIfAbsent' }, signal)
  return { path: destFile, version: outcome.version ?? null, sourceVersion: info.version ?? null, duplicated: true }
}

async function deleteSkill(ctx, input, signal) {
  const skill = await assertEditableSkill(ctx, input.path, signal)
  const { target, info, hostPath } = await openHostFile(ctx, skill.hostPath, signal)
  checkVersion(info, input.version, true)
  const before = await ctx.fs.readText(target, signal)
  const backupPath = await backupSkill(ctx, skill, before, signal)
  if (skill.bundle) {
    // A bundle delete removes the whole folder: make sure nothing changed after
    // the backup was taken, then remove the resources together with SKILL.md.
    const again = await openHostFile(ctx, hostPath, signal)
    if (again.info.version !== info.version) throw httpError(409, 'skill file changed since it was opened')
    await rm(dirname(hostPath), { recursive: true, force: false })
  } else {
    await ctx.fs.deleteFile(target, info.version !== undefined ? { version: info.version } : undefined, signal)
  }
  return { deleted: true, path: input.path, backupPath }
}

async function createSkill(ctx, input, signal) {
  if (!isValidSkillName(input?.name)) throw httpError(400, 'invalid skill name')
  if (input.description !== undefined && typeof input.description !== 'string') {
    throw httpError(400, 'description must be a string')
  }
  const description = typeof input.description === 'string' ? input.description.trim() : ''
  if (description.length > 1024) throw httpError(400, 'description is too long')
  if (typeof input.root !== 'string' || !isAbsolute(input.root) || input.root.includes('\0')) {
    throw httpError(400, 'absolute skill root required')
  }
  const result = await collectSkills(ctx, signal)
  const allowed = new Set(result.rootKeys)
  const rootProbe = await probeHostPath(ctx, input.root, signal)
  const rootKey = normalizePathKey(rootProbe.hostPath)
  if (!allowed.has(rootKey)) throw httpError(403, 'root is not an editable skill root')
  let rootInfo = rootProbe.info
  let rootHost = rootProbe.hostPath
  if (rootInfo === undefined) {
    // The canonical path was checked against the allowed roots above, so a
    // missing root is created only inside the workspace's own skill tree.
    await mkdir(rootHost, { recursive: true })
    const again = await probeHostPath(ctx, input.root, signal)
    rootInfo = again.info
    rootHost = again.hostPath
  }
  if (rootInfo === undefined || rootInfo.type !== 'directory') throw httpError(409, 'skill root is not a folder')
  const destFile = join(rootHost, `${input.name}.md`)
  if (await pathExists(destFile) || await pathExists(join(rootHost, input.name))) {
    throw httpError(409, 'a skill with this name already exists')
  }
  const dest = await probeHostPath(ctx, destFile, signal)
  const outcome = await ctx.fs.writeText(dest.target, newSkillContent(input.name, description), { kind: 'createIfAbsent' }, signal)
  return { path: destFile, version: outcome.version ?? null, created: true }
}

/**
 * Layout of a restore destination: `<root>/<name>/SKILL.md` is a bundle unless
 * its folder is itself an editable root; every other `.md` file is flat.
 * A flat skill's backup is the sibling `<file>.bak`; a bundle's backup is the
 * sibling `<name>.bak` folder holding the whole bundle.
 */
function restoreLayout(hostPath, allowedRootKeys) {
  const file = basename(hostPath)
  const dir = dirname(hostPath)
  const dirKey = normalizePathKey(dir)
  if (file.toLowerCase() === 'skill.md' && !allowedRootKeys.has(dirKey)) {
    const rootDir = dirname(dir)
    const name = basename(dir)
    return { bundle: true, rootDir, name, bundleDir: dir, backupPath: join(rootDir, `${name}.bak`) }
  }
  if (!/\.(md|markdown)$/i.test(file)) return null
  const name = file.replace(/\.(md|markdown)$/i, '')
  return { bundle: false, rootDir: dir, name, bundleDir: '', backupPath: `${hostPath}.bak` }
}

/** Read the SKILL.md (whatever its casing) stored inside a bundle backup folder. */
async function readBundleBackup(ctx, backupProbe, signal) {
  const children = await ctx.fs.listDir(backupProbe.target, signal)
  const skillFile = children.find((entry) => entry.type === 'file' && entry.name.toLowerCase() === 'skill.md')
  if (skillFile === undefined || skillFile.target === undefined) {
    throw httpError(409, 'backup folder does not contain a skill file')
  }
  if (skillFile.size !== undefined && skillFile.size > MAX_BODY_BYTES) {
    throw httpError(413, 'backup file is too large to restore')
  }
  const content = await ctx.fs.readText(skillFile.target, signal)
  if (Buffer.byteLength(content, 'utf8') > MAX_BODY_BYTES) {
    throw httpError(413, 'backup file is too large to restore')
  }
  return content
}

async function restoreSkill(ctx, input, signal) {
  if (typeof input?.backupPath !== 'string' || typeof input?.path !== 'string') {
    throw httpError(400, 'missing restore paths')
  }
  const result = await collectSkills(ctx, signal)
  const allowed = new Set(result.rootKeys)
  const destProbe = await probeHostPath(ctx, input.path, signal)
  const layout = restoreLayout(destProbe.hostPath, allowed)
  if (layout === null) throw httpError(400, 'restore path must be a skill file (*.md or .../SKILL.md)')
  if (!isValidSkillName(layout.name)) throw httpError(400, 'invalid skill name')
  if (!allowed.has(normalizePathKey(layout.rootDir))) {
    throw httpError(403, 'restore path is outside the editable skill roots')
  }
  const backupProbe = await probeHostPath(ctx, input.backupPath, signal)
  if (backupProbe.info === undefined) throw httpError(404, 'backup file is not found')
  if (normalizePathKey(backupProbe.hostPath) !== normalizePathKey(layout.backupPath)) {
    throw httpError(403, 'backup file does not match the restore path')
  }

  if (layout.bundle) {
    if (backupProbe.info.type !== 'directory') {
      throw httpError(409, 'backup path is not a skill backup folder')
    }
    const content = await readBundleBackup(ctx, backupProbe, signal)
    if (destProbe.info === undefined) {
      // The bundle is gone: recreate the folder from the backup so SKILL.md and
      // every resource file (scripts, references, notes…) come back together.
      if (await pathExists(layout.bundleDir)) {
        throw httpError(409, 'a folder already exists at the restore path')
      }
      await cp(backupProbe.hostPath, layout.bundleDir, { recursive: true, force: false, errorOnExist: true })
      const restored = await openHostFile(ctx, join(layout.bundleDir, basename(destProbe.hostPath)), signal)
      return { restored: true, path: input.path, version: restored.info.version ?? null }
    }
    if (destProbe.info.type !== 'file') throw httpError(409, 'restore path is not a regular file')
    // The bundle exists again (for example recreated by hand): only the skill
    // file is restored, and only when it is still the version that was opened.
    checkVersion(destProbe.info, input.version, true)
    const outcome = await ctx.fs.writeText(
      destProbe.target,
      content,
      destProbe.info.version !== undefined ? { kind: 'replaceIfVersion', version: destProbe.info.version } : undefined,
      signal,
    )
    return { restored: true, path: input.path, version: outcome.version ?? null }
  }

  if (backupProbe.info.type !== 'file') throw httpError(404, 'backup file is not found')
  if (backupProbe.info.size !== undefined && backupProbe.info.size > MAX_BODY_BYTES) {
    throw httpError(413, 'backup file is too large to restore')
  }
  const content = await ctx.fs.readText(backupProbe.target, signal)
  if (Buffer.byteLength(content, 'utf8') > MAX_BODY_BYTES) {
    throw httpError(413, 'backup file is too large to restore')
  }
  if (destProbe.info !== undefined) {
    if (destProbe.info.type !== 'file') throw httpError(409, 'restore path is not a regular file')
    checkVersion(destProbe.info, input.version, true)
  }
  // `createIfAbsent` only when the file is really absent: a file system without
  // version numbers still reports the existing file and must be replaced in
  // place (with no version precondition) instead of failing as a conflict.
  const expected = destProbe.info === undefined
    ? { kind: 'createIfAbsent' }
    : destProbe.info.version !== undefined
      ? { kind: 'replaceIfVersion', version: destProbe.info.version }
      : undefined
  const outcome = await ctx.fs.writeText(destProbe.target, content, expected, signal)
  return { restored: true, path: input.path, version: outcome.version ?? null }
}

async function readSkillContent(ctx, raw, signal) {
  const { skill } = await catalogSkill(ctx, raw, signal)
  if (skill.path === '') throw httpError(404, 'skill file is not found')
  const { target, info } = await openHostFile(ctx, skill.hostPath || skill.path, signal)
  if (info.size !== undefined && info.size > MAX_BODY_BYTES) {
    throw httpError(413, 'skill file is too large to preview')
  }
  const content = await ctx.fs.readText(target, signal)
  return { path: raw, content, version: info.version ?? null }
}


function failureResponse(error, request) {
  if (request?.signal?.aborted) return json(499, { error: 'request aborted' })
  return json(errorStatus(error), { error: errorMessage(error) })
}

async function handleList(ctx, request) {
  if (request.method !== 'GET') return json(405, { error: 'GET only' })
  try {
    return json(200, await collectSkills(ctx, request.signal))
  } catch (error) {
    return failureResponse(error, request)
  }
}

async function handleFile(ctx, request) {
  if (request.method !== 'GET') return json(405, { error: 'GET only' })
  try {
    const raw = new URL(request.url).searchParams.get('path')
    return json(200, await readSkillContent(ctx, raw, request.signal))
  } catch (error) {
    return failureResponse(error, request)
  }
}

async function handleSave(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    return json(200, await saveSkill(ctx, await readBody(request), request.signal))
  } catch (error) {
    return failureResponse(error, request)
  }
}

async function handleToggle(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    return json(200, await toggleSkill(ctx, await readBody(request), request.signal))
  } catch (error) {
    return failureResponse(error, request)
  }
}

async function handleDuplicate(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    return json(200, await duplicateSkill(ctx, await readBody(request), request.signal))
  } catch (error) {
    return failureResponse(error, request)
  }
}

async function handleDelete(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    return json(200, await deleteSkill(ctx, await readBody(request), request.signal))
  } catch (error) {
    return failureResponse(error, request)
  }
}

async function handleCreate(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    return json(200, await createSkill(ctx, await readBody(request), request.signal))
  } catch (error) {
    return failureResponse(error, request)
  }
}

async function handleRestore(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    return json(200, await restoreSkill(ctx, await readBody(request), request.signal))
  } catch (error) {
    return failureResponse(error, request)
  }
}

function registerTool(ctx) {
  if (!ctx.tools || typeof ctx.tools.register !== 'function') return () => {}
  return ctx.tools.register({
    name: 'local_suite_skills',
    description: '列出并管理本地 DSH 技能：查看清单、读取正文、启停模型/用户调用、复制或新建技能文件。',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'read', 'toggle', 'duplicate', 'create'],
          description: 'list=列出技能；read=读取技能正文；toggle=切换调用开关；duplicate=复制为新技能；create=在指定根目录新建技能。',
        },
        query: { type: 'string', description: 'list 时按名称、描述或 whenToUse 过滤。' },
        scope: { type: 'string', enum: ['project', 'global', 'current'], description: 'list 时按技能范围过滤：项目级、全局级或当前项目。' },
        path: { type: 'string', description: '技能 SKILL.md / .md 文件路径。' },
        root: { type: 'string', description: 'create 时的技能根目录绝对路径（必须是列表中已有的可写技能根）。' },
        name: { type: 'string', description: 'duplicate / create 的新技能名，kebab-case。' },
        description: { type: 'string', description: 'create 时的技能描述。' },
        modelInvocable: { type: 'boolean', description: 'toggle：是否允许模型调用。' },
        userInvocable: { type: 'boolean', description: 'toggle：是否允许用户用 /name 调用。' },
      },
      required: ['action'],
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    execute: async (args, exec) => {
      const signal = exec?.signal
      const action = String(args?.action ?? '')
      if (action === 'list') {
        const result = await collectSkills(ctx, signal)
        const query = typeof args.query === 'string' ? args.query.toLowerCase() : ''
        const scope = String(args?.scope ?? '')
        let skills = result.skills
        if (scope === 'project' || scope === 'global') skills = skills.filter((skill) => skill.scope === scope)
        else if (scope === 'current') skills = skills.filter((skill) => skill.current === true)
        return {
          ...result,
          skills: query === ''
            ? skills
            : skills.filter((skill) => `${skill.name} ${skill.description} ${skill.whenToUse}`.toLowerCase().includes(query)),
        }
      }
      if (action === 'read') return readSkillContent(ctx, args?.path, signal)
      if (action === 'toggle') return toggleSkill(ctx, args, signal)
      if (action === 'duplicate') return duplicateSkill(ctx, args, signal)
      if (action === 'create') return createSkill(ctx, args, signal)
      throw new Error(`unsupported action: ${action}`)
    },
  })
}

export function apply(ctx) {
  const disposers = []
  const register = (path, methods, fetch) => {
    const dispose = ctx.connection.fetch.register({
      path,
      methods,
      requestBody: 'buffered',
      fetch,
    })
    if (typeof dispose === 'function') disposers.push(dispose)
  }
  const release = () => {
    for (const dispose of disposers.splice(0)) {
      try {
        const pending = dispose()
        if (pending && typeof pending.catch === 'function') pending.catch(() => {})
      } catch {}
    }
  }
  try {
    register(LIST_PATH, ['GET'], (request) => handleList(ctx, request))
    register(FILE_PATH, ['GET'], (request) => handleFile(ctx, request))
    register(SAVE_PATH, ['POST'], (request) => handleSave(ctx, request))
    register(TOGGLE_PATH, ['POST'], (request) => handleToggle(ctx, request))
    register(DUPLICATE_PATH, ['POST'], (request) => handleDuplicate(ctx, request))
    register(DELETE_PATH, ['POST'], (request) => handleDelete(ctx, request))
    register(RESTORE_PATH, ['POST'], (request) => handleRestore(ctx, request))
    register(CREATE_PATH, ['POST'], (request) => handleCreate(ctx, request))
    const disposeTool = registerTool(ctx)
    if (typeof disposeTool === 'function') disposers.push(disposeTool)
  } catch (error) {
    // Registration failed half way: release whatever did register before the
    // error reaches the caller, so no route or tool is left half-mounted.
    release()
    throw error
  }
  ctx.effect(() => async () => {
    const pending = disposers.splice(0)
    await Promise.allSettled(pending.map(async (dispose) => { await dispose() }))
  }, 'local-suite: skill-manager')
}
