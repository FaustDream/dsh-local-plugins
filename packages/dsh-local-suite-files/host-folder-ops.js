/**
 * Host half of folder-entry mutations for the rightbar folder preview.
 *
 * Complements host-folder-list.js (read-only listing) with create / rename /
 * delete of a single file or folder. Every path — the source, the parent and
 * the destination — is verified through the composed filesystem first, and the
 * actual mutation acts on the Host path returned by `ctx.fs.processPath()`,
 * never on the raw request string. Directory operations use node fs because
 * the abstract fs service has no mkdir / directory-rename / directory-delete
 * primitive.
 */
import { isAbsolute, basename, dirname, join, parse as parsePath } from 'node:path'
import { lstat, mkdir, rename as fsRename, rm, writeFile } from 'node:fs/promises'
import { json } from './host-common.js'
import { errorOf, httpError, readJsonObject as readBody } from './host-common.js'

export const name = 'dsh-local-suite-folder-ops'
export const inject = ['connection', 'fs']

const CREATE_PATH = '/api/local-suite/folder-create'
const RENAME_PATH = '/api/local-suite/folder-rename'
const DELETE_PATH = '/api/local-suite/folder-delete'
const MAX_NAME = 255




export function errorStatus(error) {
  if (Number.isInteger(error?.status)) return error.status
  const code = error && typeof error === 'object' ? String(error.code ?? '') : ''
  if (['ENOENT', 'ENOTDIR', 'FS_NOT_FOUND'].includes(code)) return 404
  if (['EEXIST', 'ENOTEMPTY', 'FS_ALREADY_EXISTS', 'FS_STALE_VERSION', 'FS_AMBIGUOUS_EDIT'].includes(code)) return 409
  if (['EACCES', 'EPERM', 'EBUSY', 'EROFS', 'FS_PERMISSION_DENIED', 'FS_SANDBOX_DENIED'].includes(code)) return 403
  if (['FS_ABORTED', 'ABORT_ERR'].includes(code)) return 499
  return 400
}

/** Reject path segments, control characters and names the OS cannot create. */
export function validEntryName(value) {
  if (typeof value !== 'string') return false
  if (value.length === 0 || value.length > MAX_NAME) return false
  if (value === '.' || value === '..') return false
  if (/[\u0000-\u001f/\\]/u.test(value)) return false
  if (/[. ]$/u.test(value)) return false
  if (process.platform === 'win32') {
    // NTFS also rejects these characters and reserved device names (CON, NUL,
    // COM1…) including their `name.ext` spellings.
    if (/[<>:"|?*]/u.test(value)) return false
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/iu.test(value)) return false
  }
  return true
}

/**
 * Refuse to rename or delete a symbolic-link entry. `verifyPath` resolves the
 * composed target (following links) so acting on its Host path would mutate the
 * link's target — possibly outside the folder the user picked — instead of the
 * entry itself.
 */
async function rejectSymlinkEntry(raw, action) {
  let info
  try {
    info = await lstat(raw)
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return
    throw error
  }
  if (info.isSymbolicLink()) throw httpError(403, `refusing to ${action} a symbolic link entry`)
}


/**
 * Resolve an existing Host path through the composed filesystem. Returns the
 * composed target, its stat info, and the Host path the composed filesystem
 * maps that target back to (the only path callers may hand to node fs).
 */
async function verifyPath(ctx, raw, signal) {
  if (typeof raw !== 'string' || raw.length === 0 || raw.includes('\0') || !isAbsolute(raw)) {
    throw httpError(400, 'absolute path required')
  }
  const mapped = ctx.fs.processPathFromHostPath(raw)
  if (mapped === undefined) throw httpError(400, 'path has no verified Host path')
  const target = await ctx.fs.resolve(mapped, { signal })
  const info = await ctx.fs.stat(target, signal)
  if (info === undefined) {
    const missing = new Error('path not found')
    missing.code = 'ENOENT'
    throw missing
  }
  const hostPath = ctx.fs.processPath(target)
  if (typeof hostPath !== 'string' || hostPath.length === 0 || !isAbsolute(hostPath)) {
    throw httpError(400, 'path has no verified Host path')
  }
  return { target, info, hostPath }
}

async function handleCreate(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    const body = await readBody(request)
    const parent = typeof body.parent === 'string' ? body.parent : ''
    const name = typeof body.name === 'string' ? body.name : ''
    if (body.type !== undefined && body.type !== 'file' && body.type !== 'directory') {
      return json(400, { error: 'invalid type' })
    }
    const type = body.type === 'directory' ? 'directory' : 'file'
    if (!validEntryName(name)) return json(400, { error: 'invalid name' })
    const parentResolved = await verifyPath(ctx, parent, request.signal)
    if (parentResolved.info.type !== 'directory') return json(403, { error: 'parent is not a folder' })
    // `validEntryName` rejects separators, so the child is always a direct
    // entry of the verified (already canonical) parent folder.
    const targetHost = join(parentResolved.hostPath, name)
    try {
      // Both primitives are atomic against a concurrent create: mkdir without
      // `recursive` and writeFile with O_EXCL fail with EEXIST (mapped to 409).
      if (type === 'directory') await mkdir(targetHost)
      else await writeFile(targetHost, '', { flag: 'wx' })
    } catch (error) {
      if (error?.code === 'EEXIST') return json(409, { error: 'already exists' })
      throw error
    }
    return json(200, { path: targetHost, name, type })
  } catch (error) {
    return json(errorStatus(error), { error: errorOf(error) })
  }
}

async function handleRename(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    const body = await readBody(request)
    const source = typeof body.path === 'string' ? body.path : ''
    const name = typeof body.name === 'string' ? body.name : ''
    if (!validEntryName(name)) return json(400, { error: 'invalid name' })
    await rejectSymlinkEntry(source, 'rename')
    const sourceResolved = await verifyPath(ctx, source, request.signal)
    const sourceHost = sourceResolved.hostPath
    if (parsePath(sourceHost).root === sourceHost) return json(403, { error: 'cannot rename a filesystem root' })

    const targetHost = join(dirname(sourceHost), name)
    if (targetHost === sourceHost) return json(200, { path: targetHost, name, changed: false })

    // On a case-insensitive volume a bare lstat(target) sees the source entry
    // itself when only the casing changes (Note.txt -> note.txt). Equal target
    // keys mean the same entry, so a casing-only rename is allowed; any other
    // existing destination is a collision.
    let destinationInfo = null
    try {
      destinationInfo = await lstat(targetHost)
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
    }
    if (destinationInfo !== null) {
      if (destinationInfo.isSymbolicLink()) return json(409, { error: 'destination already exists' })
      const mapped = ctx.fs.processPathFromHostPath(targetHost)
      const destination = mapped === undefined ? undefined : await ctx.fs.resolve(mapped, { signal: request.signal })
      const sameEntry = sourceResolved.target?.targetKey !== undefined
        && sourceResolved.target.targetKey === destination?.targetKey
      if (!sameEntry) return json(409, { error: 'destination already exists' })
    }
    await fsRename(sourceHost, targetHost)
    return json(200, { path: targetHost, name, changed: true })
  } catch (error) {
    return json(errorStatus(error), { error: errorOf(error) })
  }
}

async function handleDelete(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    const body = await readBody(request)
    const source = typeof body.path === 'string' ? body.path : ''
    await rejectSymlinkEntry(source, 'delete')
    const { info, hostPath } = await verifyPath(ctx, source, request.signal)
    if (parsePath(hostPath).root === hostPath) return json(403, { error: 'cannot delete a filesystem root' })
    await rm(hostPath, { recursive: info.type === 'directory', force: false })
    return json(200, { deleted: true, path: hostPath })
  } catch (error) {
    return json(errorStatus(error), { error: errorOf(error) })
  }
}

export function apply(ctx) {
  const disposers = []
  try {
    for (const [routePath, handler] of [
      [CREATE_PATH, handleCreate],
      [RENAME_PATH, handleRename],
      [DELETE_PATH, handleDelete],
    ]) {
      const dispose = ctx.connection.fetch.register({
        path: routePath,
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: handler.bind(null, ctx),
      })
      if (typeof dispose === 'function') disposers.push(dispose)
    }
  } catch (error) {
    // Registration failed half way: release the routes that did register.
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
  }, 'local-suite: folder ops')
}
