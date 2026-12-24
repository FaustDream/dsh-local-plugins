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
