/**
 * 会话框「技能与连接」选择器宿主路由测试，无需 DSH。
 *
 * 验证三件事：只返回自定义 MCP 展示所需的字段（不泄漏连接配置 / 密钥）、
 * 开关走 connectors.setServerEnabled 且带当前 revision、错误与缺服务可正确返回。
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { apply, collectConnectors } from '../host-connectors.js'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const indexSource = readFileSync(path.join(root, 'index.js'), 'utf8')

let failures = 0
function check(name, pass, extra = '') {
  if (!pass) failures += 1
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)
}

const routes = new Map()
let cleanup = null
const serverToggles = []
let serverToggleError = null
let serverList = {
  available: true,
  revision: 'rev-1',
  servers: [
    {
      id: 'mcp-fs', name: 'fastsh', state: 'off', inherited: false,
      raw: { transport: 'stdio', command: 'fastsh.exe', args: ['mcp'], env: { API_KEY: 'secret-env' } },
    },
    {
      id: 'mcp-gh', name: 'github', state: 'on', inherited: false,
      raw: {
        transport: 'streamable-http', url: 'https://example.invalid/mcp',
        headers: { Authorization: 'Bearer secret-token' },
      },
    },
    {
      id: 'mcp-broken', name: 'broken', state: 'failed', error: 'connection refused', inherited: false,
      raw: { transport: 'streamable-http', url: 'https://broken.invalid/mcp' },
    },
    { id: 'mcp-locked', name: 'locked', state: 'off', inherited: true },
  ],
}
let watchCalls = 0
let watchSignal = null

const connectorsService = {
  watchServers(signal) {
    watchCalls += 1
    watchSignal = signal
    return (async function* () {
      yield serverList
      await new Promise((resolve) => {
        if (signal.aborted) { resolve(); return }
        signal.addEventListener('abort', resolve, { once: true })
      })
    })()
  },
  async setServerEnabled(id, enabled, revision) {
    if (serverToggleError) throw serverToggleError
    serverToggles.push({ id, enabled, revision })
  },
}

const ctx = {
  connection: {
    fetch: {
      register({ path: routePath, fetch }) {
        routes.set(routePath, fetch)
        return () => { routes.delete(routePath) }
      },
    },
  },
  effect(fn) { cleanup = fn() },
  connectors: connectorsService,
}
apply(ctx)
check('registers connector list and toggle routes', routes.size === 2 && routes.has('/api/local-suite/connectors') && routes.has('/api/local-suite/connector-toggle'), `routes=${[...routes.keys()].join(',')}`)

const url = routePath => `http://local.test${routePath}`
async function getJson(routePath) {
  const response = await routes.get(routePath)(new Request(url(routePath)))
  return { status: response.status, body: await response.json() }
}
async function postJson(routePath, body) {
  const response = await routes.get(routePath)(new Request(url(routePath), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }))
  return { status: response.status, body: await response.json() }
}

try {
  // ---- list ----
  const listed = await getJson('/api/local-suite/connectors')
  check('GET connectors returns available snapshot', listed.status === 200 && listed.body.available === true
    && listed.body.customAvailable === true && listed.body.revision === 'rev-1', JSON.stringify(listed.body).slice(0, 200))
  check('list response contains custom MCP servers only',
    !('official' in listed.body) && !('officialAvailable' in listed.body)
    && listed.body.custom.length === 4 && Object.keys(listed.body).sort().join(',') === 'available,custom,customAvailable,revision',
    Object.keys(listed.body).join(','))
  const gh = listed.body.custom.find(item => item.id === 'mcp-gh')
  const fs = listed.body.custom.find(item => item.id === 'mcp-fs')
  const broken = listed.body.custom.find(item => item.id === 'mcp-broken')
  const locked = listed.body.custom.find(item => item.id === 'mcp-locked')
  check('custom rows map state / transport / editable',
    fs.state === 'off' && fs.transport === 'stdio' && fs.editable === true
    && gh.state === 'on' && gh.transport === 'streamable-http' && gh.editable === true
    && broken.state === 'failed' && broken.error === 'connection refused'
    && locked.editable === false && locked.inherited === true)
  const listedText = JSON.stringify(listed.body)
  check('connector list never leaks server config or secrets',
    !listedText.includes('secret-token') && !listedText.includes('Authorization') && !listedText.includes('secret-env')
    && !listedText.includes('fastsh.exe') && !listedText.includes('example.invalid') && !listedText.includes('raw'))
  check('watch stream is closed after the first snapshot', watchSignal?.aborted === true && watchCalls === 1, `aborted=${watchSignal?.aborted}`)

  // ---- custom server toggle ----
  const onServer = await postJson('/api/local-suite/connector-toggle', { kind: 'server', id: 'mcp-fs', enabled: true })
  check('server toggle calls connectors.setServerEnabled with current revision',
    onServer.status === 200 && JSON.stringify(serverToggles.at(-1)) === JSON.stringify({ id: 'mcp-fs', enabled: true, revision: 'rev-1' }),
    JSON.stringify(serverToggles.at(-1)))
  const lockedResult = await postJson('/api/local-suite/connector-toggle', { kind: 'server', id: 'mcp-locked', enabled: true })
  check('server without editable raw config is rejected', lockedResult.status === 400 && !serverToggles.some(item => item.id === 'mcp-locked'))
  const missingServer = await postJson('/api/local-suite/connector-toggle', { kind: 'server', id: 'mcp-nope', enabled: true })
  check('unknown server returns 404', missingServer.status === 404)

  serverToggleError = Object.assign(new Error('the server rows changed; read the servers again'), { code: 'connectors/conflict' })
  const conflict = await postJson('/api/local-suite/connector-toggle', { kind: 'server', id: 'mcp-fs', enabled: true })
  check('connectors/conflict maps to a Chinese 409 retry hint',
    conflict.status === 409 && conflict.body.error.includes('刷新后重试'), conflict.body.error)
  serverToggleError = Object.assign(new Error('the server did not start'), { code: 'connectors/refused' })
  const refused = await postJson('/api/local-suite/connector-toggle', { kind: 'server', id: 'mcp-fs', enabled: true })
  check('connectors/refused maps to a 409 with the reason', refused.status === 409 && refused.body.error.includes('did not start'))
  serverToggleError = null

  // ---- input validation ----
  check('rejects official and unknown kinds', (await postJson('/api/local-suite/connector-toggle', { kind: 'official', id: 'feishu', enabled: true })).status === 400
    && (await postJson('/api/local-suite/connector-toggle', { kind: 'bundle', id: 'x', enabled: true })).status === 400)
  check('rejects non-boolean enabled', (await postJson('/api/local-suite/connector-toggle', { kind: 'server', id: 'mcp-fs', enabled: 'yes' })).status === 400)
  check('rejects non-object JSON body', (await postJson('/api/local-suite/connector-toggle', '[1]')).status === 400)

  // ---- custom servers unavailable / no services ----
  const savedServerList = serverList
  serverList = { available: false }
  const customOff = await collectConnectors({ connectors: connectorsService }, undefined)
  serverList = savedServerList
  check('unavailable connector service returns an empty custom list',
    customOff.available === true && customOff.customAvailable === false
    && customOff.custom.length === 0 && !('official' in customOff))
  let noneError = null
  try { await collectConnectors({}, undefined) } catch (error) { noneError = error }
  check('missing connector service reports a 503', noneError?.status === 503, String(noneError?.message))

  // ---- cleanup ----
  await cleanup()
  check('cleanup releases every connector route', routes.size === 0)
  check('host index mounts the connectors module', indexSource.includes("import * as connectors from './host-connectors.js'")
    && indexSource.includes("['connectors', connectors]"))
} catch (error) {
  failures += 1
  console.error('UNEXPECTED', error)
}

process.exitCode = failures > 0 ? 1 : 0
