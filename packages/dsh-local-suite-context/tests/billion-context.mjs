/** 拆分后 dsh-local-suite-context 子包：billion-context host 注入、设置 API 与 client 工厂检查。 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { loadCore, loadFeatureMounted } from '../../dsh-local-suite/tests/test-kit.mjs'

const dir = fileURLToPath(new URL('..', import.meta.url))
const mainDir = path.join(path.dirname(dir), 'dsh-local-suite')
const read = (name) => fs.readFileSync(path.join(dir, name), 'utf8')
const readMain = (name) => fs.readFileSync(path.join(mainDir, name), 'utf8')
const require = createRequire(import.meta.url)

// --- host adapters: inject lists must match upstream service usage ---
const biliHost = require(path.join(dir, 'host-billion-context.js'))
const gateHost = require(path.join(dir, 'host-billion-context-gate.js'))
assert.deepEqual(biliHost.inject, ['tools', 'commands', 'agents', 'connection'], 'bili-native wrapper declares every service its upstream apply reads')
assert.deepEqual(gateHost.inject, [], 'compaction gate needs no services')
// P-01 防复发：包装层 inject 必须是上游 inject 的超集（Cordis 禁止访问未注入服务）
for (const [wrapper, upstream] of [
  ['host-billion-context.js', 'billion-context/dist/agent/dsh-native.js'],
]) {
  const declared = read(wrapper).match(/export const inject = \[([^\]]*)\]/)?.[1] ?? ''
  const upstreamDeclared = read(upstream).match(/(?:var|export const) inject\s*=\s*\[([^\]]*)\]/)?.[1] ?? ''
  const items = upstreamDeclared.split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean)
  assert.ok(items.length > 0, `upstream ${upstream} declares inject services`)
  for (const item of items) {
    assert.ok(declared.includes(`'${item}'`), `${wrapper} must inject '${item}' required by ${upstream}`)
  }
}
const indexSrc = read('index.js')
assert.ok(indexSrc.includes("import * as billionContext from './host-billion-context.js'"), 'index imports billion-context host module')
assert.ok(indexSrc.includes("['billion-context', billionContext]"), 'billion-context registered in HOST_MODULES')
assert.ok(indexSrc.includes("['billion-context-gate', billionContextGate]"), 'bili-compaction-gate registered in HOST_MODULES')
assert.ok(read('host-billion-context.js').includes("export const ROUTE_PATH = '/api/local-suite/billion-context'"), 'billion-context settings API route is declared in its host adapter')

// --- settings API: percent thresholds, migration, conflict checks ---
const { createBillionContextSettings, PRESETS, detectConflicts, proxyPortOf } = await import(pathToFileURL(path.join(dir, 'host-billion-context.js')).href)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'suite-bili-'))
const cfgPath = path.join(tmp, 'billion-context.json')
fs.writeFileSync(cfgPath, JSON.stringify({ providers: { 'https://example.com': { models: { custom: { context: 1000000 } } } } }), 'utf8')
let reloaded = 0
const settingsApi = createBillionContextSettings({
  configPath: cfgPath,
  stateDir: tmp,
  fetchImpl: async (url) => { assert.ok(url.endsWith('/__bili/config/reload')); reloaded++; return { ok: true } },
})
const initial = settingsApi.snapshot()
assert.equal(initial.preset, '400k', 'unset compress migrates to the 400K personal preset')
assert.equal(initial.thresholdPct, 87.5, 'UI threshold is native-window percent (350K on 400K)')
assert.equal(initial.compress.outputHeadroomMaxPct, 0.1, 'output headroom lowered to 10% so 97.22% of 360K = 350K')
assert.equal(initial.compress.maxContextLimit, '97.22%', 'effective-window pressure threshold converts native 87.5%')
assert.equal(initial.compress.emergencyThresholdPercent, '99%')
assert.equal(initial.compress.nudgeGrowthTokens, 150000)
assert.equal(initial.dsh.contextTabLabel, '压缩账本', 'context tab label avoids dsh-context collision')
assert.equal(initial.compress.modelContextLimit, undefined, 'native window stays auto-detected')

await settingsApi.save({ preset: '1m' })
let saved = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
assert.equal(saved.compress.maxContextLimit, '97.22%', '1M preset uses the same native percentage threshold')
assert.equal(saved.compress.outputHeadroomMaxPct, 0.1)
assert.equal(saved.compress.nudgeGrowthTokens, 300000, '1M preset widens growth cadence')
assert.equal(saved.providers['https://example.com'].models.custom.context, 1000000, 'user providers are preserved')
assert.equal(reloaded, 1, 'hot reload is called after saving')

await settingsApi.save({ preset: 'custom', thresholdPct: 90, nudgeGrowthTokens: 200000, minPressureBenefitTokens: 50000 })
saved = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
assert.equal(saved.compress.maxContextLimit, '98%', 'custom 90% native clamps to 98% of effective window, below the 99% emergency line')
assert.equal(saved.compress.emergencyThresholdPercent, '99%', 'emergency threshold stays high enough without dipping below maxContextLimit')
assert.equal(saved.compress.modelContextLimit, undefined, 'custom save never hardcodes modelContextLimit')
assert.equal(reloaded, 2)
assert.equal(PRESETS['400k'].thresholdPct, 87.5)
assert.equal(proxyPortOf({ BILI_ZONE_PORT: '19000' }, tmp), 19000)
assert.ok(Array.isArray(detectConflicts({ DSH_HOME: path.join(tmp, 'none') })))
fs.rmSync(tmp, { recursive: true, force: true })

// --- host route: json(status, body) argument order (caught by live settings tab) ---
let route = null
const stub = new Proxy(function () {}, {
  get(target, prop) { return prop === 'then' || prop === Symbol.toPrimitive ? undefined : stub },
  apply() { return stub },
  construct() { return {} },
})
const hostCtx = new Proxy({
  connection: { fetch: { register(descriptor) { route = descriptor; return () => {} } } },
  effect(fn) { fn() },
  logger: { warn() {} },
}, { get(target, prop) { return prop in target ? target[prop] : stub } })
biliHost.apply(hostCtx)
assert.ok(route && route.path === '/api/local-suite/billion-context', 'host registers settings route')
const response = await route.fetch(new Request('http://127.0.0.1' + route.path))
assert.equal(response.status, 200, 'GET returns HTTP 200 with a JSON body')
const body = await response.json()
assert.equal(body.preset, '400k', 'GET returns the personal 400K preset')
const forbidden = await route.fetch(new Request('http://127.0.0.1' + route.path, { method: 'POST', body: '{}' }))
assert.equal(forbidden.status, 403, 'POST without the same-origin header returns 403')
assert.equal((await forbidden.json()).error, 'Forbidden')

// --- client 子包工厂返回插件对象（崩溃根因防线） ---
const { hub } = loadCore()
const { loaded, source: clientSource, mounted } = loadFeatureMounted('dsh-local-suite-context', hub)
assert.equal(loaded.id, 'dsh-local-suite-context', 'context feature bundle keeps its own module id')
assert.equal(mounted.length, 1, 'billion-context child plugin mounted')
const def = mounted[0]
assert.ok(def && typeof def.apply === 'function', 'billion-context factory returns a valid plugin object')
assert.ok(Array.isArray(def.inject), 'billion-context declares inject')
assert.ok(clientSource.includes("mountGated('billion-context', make_billion_context, 'billionContext')"), 'gated by 通用 master switch')
assert.ok(clientSource.includes("id: 'billion-context',\n    order: 38"), 'billion-context has its own settings tab')
assert.ok(readMain('client.js').includes('billionContext: true'), 'switch defaults on')

// --- upstream package retained ---
const pkg = JSON.parse(read('package.json'))
assert.match(pkg.version, /^\d+\.\d+\.\d+$/, 'package version is exact SemVer')
const [folder, version] = ['billion-context', '0.1.219']
assert.ok(fs.existsSync(path.join(dir, folder, 'LICENSE')), `${folder} retains upstream LICENSE`)
assert.equal(JSON.parse(read(`${folder}/package.json`)).version, version, `${folder} records upstream baseline`)
assert.ok(pkg.files.includes(folder), `${folder} is published`)

console.log('PASS billion-context host inject, settings API, client factory and merged defaults')
