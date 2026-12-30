/**
 * Shared Host helpers for dsh-local-suite route modules.
 *
 * Keeps HTTP response headers, JSON body validation and error formatting in
 * one place so the per-domain route modules only carry their own business
 * logic. Path-normalization helpers stay local to each module: workspace
 * membership, folder operations and skill roots intentionally use slightly
 * different normalization rules.
 */

export function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}

export function errorOf(error) {
  return error instanceof Error ? error.message : String(error)
}

/** An input error with an explicit HTTP status. */
export function httpError(status, message) {
  return Object.assign(new Error(message), { status })
}

/** Parse a JSON request body that must be a plain object. */
export async function readJsonObject(request) {
  let value
  try {
    value = await request.json()
  } catch {
    throw httpError(400, 'invalid JSON body')
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw httpError(400, 'JSON body must be an object')
  }
  return value
}

/** True when a POST carries the expected custom header and is same-origin. */
export function isSameOriginPost(request, headerName) {
  if (request.headers.get(headerName) !== '1') return false
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    const parsed = new URL(origin)
    const host = request.headers.get('host')
    return !!host && parsed.origin === new URL(`${parsed.protocol}//${host}`).origin
  } catch { return false }
}

/**
 * Resolve a workspace's main directory across DSH versions.
 *
 * DSH 0.4 workspace storage v3 removed `Workspace.path` and `Workspace.status()`;
 * the physical directory now lives in the default environment
 * (`registry.environments.mainDirectory(workspace.defaultEnvironmentId)`).
 * Older runtimes and client-side workspace views still expose `path` / `cwd`.
 */
export function workspaceMainDirectory(registry, workspace) {
  if (workspace === null || workspace === undefined) return ''
  for (const candidate of [workspace.path, workspace.cwd, workspace.mainDirectory, workspace.rootDir]) {
    if (typeof candidate === 'string' && candidate !== '') return candidate
  }
  const environmentId = workspace.defaultEnvironmentId ?? workspace.record?.defaultEnvironmentId
  if (environmentId !== undefined && environmentId !== null) {
    const environments = registry?.environments
    if (typeof environments?.mainDirectory === 'function') {
      try {
        const directory = environments.mainDirectory(environmentId)
        if (typeof directory === 'string' && directory !== '') return directory
      } catch {}
    }
  }
  return ''
}
