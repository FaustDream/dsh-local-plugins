/**
 * Host routes behind the composer picker's 「连接」 tab.
 *
 * They reuse DSH's own services instead of touching the profile files:
 *  - custom MCP servers are the rows the Connectors tab manages; the list is
 *    the first snapshot of `connectors.watchServers()`, and switching calls
 *    `connectors.setServerEnabled(id, enabled, revision)` with that revision.
 *
 * Only the data the picker needs is returned: no server config, environment,
 * URL or authorization header ever leaves the Host through these routes.
 */
import { json, httpError, readJsonObject as readBody } from './host-common.js'

export const name = 'dsh-local-suite-connectors'
export const inject = ['connection']

const LIST_PATH = '/api/local-suite/connectors'
const TOGGLE_PATH = '/api/local-suite/connector-toggle'
const READ_TIMEOUT_MS = 8000

function service(ctx, key) {
  if (!ctx) return undefined
  try {
    if (typeof ctx.get === 'function') {
      const value = ctx.get(key)
      if (value !== undefined) return value
    }
  } catch {}
  return ctx[key]
}

function failureText(error) {
  if (error === undefined || error === null) return ''
  if (typeof error === 'string') return error
  if (typeof error.message === 'string' && error.message !== '') return error.message
  try { return JSON.stringify(error) } catch { return String(error) }
}

function connectorFailure(error) {
  const code = String(error?.code ?? error?.data?.code ?? '')
  if (code.endsWith('connectors/conflict')) return httpError(409, '连接列表已变化，请刷新后重试')
  if (code.endsWith('connectors/refused')) {
    return httpError(409, failureText(error) || '连接切换未生效')
  }
  return error
}

async function readCustomList(connectors, signal) {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, READ_TIMEOUT_MS)
  if (typeof timer.unref === 'function') timer.unref()
  const onAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  let iterator = null
  try {
    const stream = connectors.watchServers(controller.signal)
    iterator = typeof stream?.[Symbol.asyncIterator] === 'function'
      ? stream[Symbol.asyncIterator]()
      : stream
    const first = await iterator.next()
    if (timedOut) throw httpError(504, '读取连接列表超时')
    return first && first.done ? null : first?.value ?? null
  } catch (error) {
    if (timedOut) throw httpError(504, '读取连接列表超时')
    throw error
  } finally {
    clearTimeout(timer)
    controller.abort()
    if (signal) signal.removeEventListener('abort', onAbort)
    if (iterator && typeof iterator.return === 'function') {
      try { await iterator.return() } catch {}
    }
  }
}

/** Public shape of one connector row: never includes raw config or secrets. */
function customView(server) {
  const transport = typeof server?.raw?.transport === 'string' ? server.raw.transport : undefined
  return {
    id: String(server?.id ?? ''),
    name: String(server?.name ?? server?.id ?? ''),
    state: server?.state === 'on' || server?.state === 'failed' ? server.state : 'off',
    ...(server?.state === 'failed' && typeof server.error === 'string' ? { error: server.error } : {}),
    ...(transport ? { transport } : {}),
    editable: server?.raw !== undefined && server?.raw !== null,
    inherited: server?.inherited === true,
  }
}

export async function collectConnectors(ctx, signal) {
  const connectors = service(ctx, 'connectors')
  if (!connectors) throw httpError(503, '当前环境未提供自定义 MCP 连接管理')

  let customAvailable = false
  let revision = ''
  let custom = []
  if (connectors && typeof connectors.watchServers === 'function') {
    const list = await readCustomList(connectors, signal)
    if (list && list.available === true) {
      customAvailable = true
      revision = typeof list.revision === 'string' ? list.revision : ''
      custom = (Array.isArray(list.servers) ? list.servers : []).map(customView)
    }
  }

  return {
    available: true,
    revision,
    customAvailable,
    custom,
  }
}

export async function toggleConnector(ctx, input) {
  const kind = input?.kind
  const id = typeof input?.id === 'string' ? input.id : ''
  const enabled = input?.enabled
  if (kind !== 'server') throw httpError(400, '仅支持自定义 MCP 连接')
  if (id === '') throw httpError(400, '缺少连接标识')
  if (typeof enabled !== 'boolean') throw httpError(400, 'enabled 必须是布尔值')

  const connectors = service(ctx, 'connectors')
  if (!connectors || typeof connectors.watchServers !== 'function' || typeof connectors.setServerEnabled !== 'function') {
    throw httpError(503, '当前环境未提供自定义 MCP 连接管理')
  }
  const before = await readCustomList(connectors)
  if (!before || before.available !== true) throw httpError(503, '当前环境未提供自定义 MCP 连接管理')
  const target = (Array.isArray(before.servers) ? before.servers : []).find((server) => server?.id === id)
  if (!target) throw httpError(404, '连接不存在或已移除')
  if (target.raw === undefined || target.raw === null) {
    throw httpError(400, '该连接来自组合配置，不能在会话框中切换')
  }
  try {
    await connectors.setServerEnabled(id, enabled, before.revision)
  } catch (error) {
    throw connectorFailure(error)
  }
  return { ok: true, kind, id, enabled }
}

function statusOf(error) {
  if (typeof error?.status === 'number') return error.status
  return 500
}

async function handleList(ctx, request) {
  if (request.method !== 'GET') return json(405, { error: 'GET only' })
  try {
    return json(200, await collectConnectors(ctx, request.signal))
  } catch (error) {
    if (request?.signal?.aborted) return json(499, { error: '请求已取消' })
    return json(statusOf(error), { error: failureText(error) })
  }
}

async function handleToggle(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    return json(200, await toggleConnector(ctx, await readBody(request)))
  } catch (error) {
    return json(statusOf(error), { error: failureText(error) })
  }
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
    register(TOGGLE_PATH, ['POST'], (request) => handleToggle(ctx, request))
  } catch (error) {
    release()
    throw error
  }
  ctx.effect(() => async () => {
    const pending = disposers.splice(0)
    await Promise.allSettled(pending.map(async (dispose) => { await dispose() }))
  }, 'local-suite: connectors')
}
