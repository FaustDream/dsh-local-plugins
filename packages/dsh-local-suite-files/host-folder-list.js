/**
 * Host half of the workspace "show files" feature.
 *
 * A tiny authenticated route that lists one verified Host directory. The
 * built-in Files tab is rooted at a Session's cwd and cannot be re-rooted to
 * the folder the reader right-clicked; this route lets the custom rightbar
 * tree start at any absolute folder instead. It mirrors the path-verification
 * pattern from louisremi/dsh-always-on (MIT): absolute host path, mapped
 * through the composed filesystem, resolved and stat-ed before any listing.
 */
import { isAbsolute } from 'node:path'
import { json } from './host-common.js'
import { attachLiveFs } from './live-fs.js'

export const inject = ['connection', 'fs']

const PATH = '/api/local-suite/folder-list'
const MAX_ENTRIES = 2000


export async function listFolder(ctx, request) {
  if (request.method !== 'GET') return json(405, { error: 'GET only' })
  const raw = new URL(request.url).searchParams.get('path')
  if (typeof raw !== 'string' || raw.length === 0) return json(400, { error: 'missing path' })
  if (raw.includes('\0') || !isAbsolute(raw)) return json(400, { error: 'absolute path required' })

  try {
    const mapped = ctx.fs.processPathFromHostPath(raw)
    if (mapped === undefined) return json(422, { error: 'path has no verified Host path' })
    const target = await ctx.fs.resolve(mapped, { signal: request.signal })
    const info = await ctx.fs.stat(target, request.signal)
    if (info === undefined) return json(404, { error: 'not found' })
    if (info.type !== 'directory') return json(403, { error: 'not a folder' })
    const children = await ctx.fs.listDir(target, request.signal)
    const entries = children.slice(0, MAX_ENTRIES).map((entry) => ({
      name: entry.name,
      type: entry.type === 'directory' || entry.type === 'file' ? entry.type : 'other',
      ...entry.size === undefined ? {} : { size: entry.size },
    }))
    return json(200, {
      path: raw,
      entries,
      truncated: children.length > entries.length,
    })
  } catch (error) {
    if (request.signal.aborted) return json(499, { error: 'cancelled' })
    const code = error && typeof error === 'object' ? String(error.code ?? '') : ''
    const status = ['ENOENT', 'ENOTDIR', 'FS_NOT_FOUND'].includes(code) ? 404
      : ['EACCES', 'EPERM', 'FS_PERMISSION_DENIED', 'FS_SANDBOX_DENIED'].includes(code) ? 403
        : 500
    return json(status, { error: 'folder unavailable' })
  }
}

export function apply(ctx) {
  const dispose = ctx.connection.fetch.register({
    path: PATH,
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: (request) => listFolder(ctx, request),
  })
  const disposeLive = attachLiveFs(ctx)
  ctx.effect(() => disposeLive, 'local-suite: live fs routes')
  if (typeof dispose !== 'function') return
  ctx.effect(() => async () => {
    await dispose()
  }, 'local-suite: folder-list route')
}
