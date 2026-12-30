/**
 * Host half of the "current workspace archived conversations" panel.
 *
 * DSH's archive set lives on `ctx.workspaceRegistry.archivedSessionIds`. This
 * module filters that global set down to the sessions whose header cwd equals
 * one workspace directory, so the right sidebar can show only the archived
 * conversations belonging to the workspace the user right-clicked.
 */
import path from 'node:path'
import { json, workspaceMainDirectory } from './host-common.js'

export const name = 'dsh-local-suite-archived-sessions'
// Note: `workspaces` is a client-only service on DSH 0.4; depending on it here
// would keep this module from ever starting. The ctx.workspaces snapshot below
// is consumed opportunistically when a host exposes it.
export const inject = ['connection', 'workspaceRegistry', 'sessionPersistence', 'sessionQuery']

const LIST_PATH = '/api/local-suite/workspace-archives'
const RESTORE_PATH = '/api/local-suite/workspace-archives-restore'


function normalizePath(value) {
  if (typeof value !== 'string' || value === '') return ''
  const normalized = path.normalize(value).replace(/[\\/]+$/, '')
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

function samePath(left, right) {
  const a = normalizePath(left)
  const b = normalizePath(right)
  return a !== '' && a === b
}

function archivedIdsOf(registry) {
  if (Array.isArray(registry.archivedSessionIds)) return registry.archivedSessionIds
  const state = typeof registry.requireState === 'function' ? registry.requireState() : registry.state
  return Array.isArray(state?.archivedSessionIds) ? state.archivedSessionIds : []
}

async function titleOf(ctx, sessionId) {
  try {
    const snapshot = await ctx.sessionQuery?.readTitle?.(sessionId)
    if (typeof snapshot === 'string' && snapshot.trim() !== '') return snapshot.trim()
    if (typeof snapshot?.title === 'string' && snapshot.title.trim() !== '') return snapshot.title.trim()
    if (typeof snapshot?.text === 'string' && snapshot.text.trim() !== '') return snapshot.text.trim()
  } catch {}
  return ''
}

export function apply(ctx) {
  const disposers = []

  async function handleList(request) {
    const url = new URL(request.url)
    const workspaceId = url.searchParams.get('workspaceId') ?? ''
    const workspacePath = url.searchParams.get('path') ?? ''
    const workspaceTitle = url.searchParams.get('title') ?? ''
    const registryWorkspaces = ctx.workspaceRegistry.list?.() ?? []
    const uiWorkspaces = ctx.workspaces?.list?.getSnapshot?.()?.items ?? []
    // Context-menu targets come from `ui-workspace`'s WorkspaceView list, whose
    // ids/paths can differ from (or be absent in) `workspaceRegistry.list()`.
    // Resolve against both so the panel never fails with "workspace not found".
    const workspace = registryWorkspaces.find((item) =>
      (workspaceId !== '' && String(item.id) === workspaceId)
      || (workspacePath !== '' && samePath(workspaceMainDirectory(ctx.workspaceRegistry, item), workspacePath)),
    ) ?? uiWorkspaces.find((item) =>
      (workspaceId !== '' && String(item.workspaceId ?? item.id) === workspaceId)
      || (workspacePath !== '' && samePath(item.path ?? item.cwd, workspacePath))
      || (workspaceTitle !== '' && item.title === workspaceTitle),
    )
    const resolvedId = workspace?.id ?? workspace?.workspaceId ?? workspaceId
    const workspaceDirectory = workspace !== undefined
      ? (workspaceMainDirectory(ctx.workspaceRegistry, workspace) || workspace.path || '')
      : ''
    const resolvedPath = workspaceDirectory || workspacePath
    const resolvedTitle = workspace?.title ?? workspaceTitle

    const archived = archivedIdsOf(ctx.workspaceRegistry)
    const sessions = []
    for (const id of archived) {
      let header
      try {
        header = (await ctx.sessionPersistence.stat(id))?.header
      } catch {}
      if (header === undefined) {
        try {
          header = await ctx.workspaceRegistry.readSessionHeader?.(id)
        } catch {}
      }
      if (!header) continue
      const matchesPath = resolvedPath !== '' && samePath(header.cwd, resolvedPath)
      const matchesId = resolvedId !== '' && String(header.workspaceId ?? '') === resolvedId
      if (workspace !== undefined) {
        if (!samePath(header.cwd, workspaceDirectory) && !matchesId) continue
      } else if (resolvedPath !== '') {
        if (!matchesPath && !matchesId) continue
      } else if (resolvedId !== '') {
        if (!matchesId) continue
      } else {
        continue
      }
      sessions.push({
        id: String(id),
        title: await titleOf(ctx, id),
        cwd: header.cwd,
        createdAt: header.createdAt ?? null,
        origin: header.origin ?? null,
      })
    }
    sessions.sort((left, right) => (right.createdAt ?? 0) - (left.createdAt ?? 0))
    return json(200, {
      workspace: { id: resolvedId, title: resolvedTitle, path: resolvedPath },
      total: sessions.length,
      archivedTotal: archived.length,
      sessions,
    })
  }

  async function handleRestore(request) {
    let body
    try { body = await request.json() } catch { return json(400, { error: 'invalid JSON body' }) }
    const sessionId = body?.sessionId
    if (typeof sessionId !== 'string' || sessionId === '') return json(400, { error: 'sessionId is required' })
    try {
      await ctx.workspaceRegistry.unarchiveSession(sessionId)
      return json(200, { restored: true, sessionId })
    } catch (error) {
      return json(500, { error: error instanceof Error ? error.message : String(error) })
    }
  }

  try {
    for (const [routePath, methods, handler] of [
      [LIST_PATH, ['GET'], handleList],
      [RESTORE_PATH, ['POST'], handleRestore],
    ]) {
      const dispose = ctx.connection.fetch.register({
        path: routePath,
        methods,
        requestBody: 'buffered',
        fetch: handler,
      })
      if (typeof dispose === 'function') disposers.push(dispose)
    }
  } catch (error) {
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
  }, 'local-suite: workspace archives')
}
