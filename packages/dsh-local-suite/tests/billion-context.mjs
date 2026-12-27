/** Structural + runtime checks for the merged billion-context, prompt-rewriter and rewind integrations. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const dir = fileURLToPath(new URL('..', import.meta.url))
const read = (name) => fs.readFileSync(path.join(dir, name), 'utf8')
const require = createRequire(import.meta.url)

// --- host adapters: inject lists must match upstream service usage ---
const biliHost = require(path.join(dir, 'host-billion-context.js'))
const gateHost = require(path.join(dir, 'host-billion-context-gate.js'))
assert.deepEqual(biliHost.inject, ['tools', 'commands', 'agents', 'connection'], 'bili-native wrapper declares every service its upstream apply reads')
assert.deepEqual(gateHost.inject, [], 'compaction gate needs no services')
assert.ok(read('host-prompt-rewriter.js').includes("export const inject = ['connection']"), 'prompt-rewriter wrapper injects connection')
assert.ok(read('host-rewind.js').includes("export const inject = ['tools', 'settings']"), 'rewind wrapper injects tools and settings')
// P-01 防复发：包装层 inject 必须是上游 inject 的超集（Cordis 禁止访问未注入服务）
for (const [wrapper, upstream] of [
  ['host-billion-context.js', 'billion-context/dist/agent/dsh-native.js'],
  ['host-prompt-rewriter.js', 'prompt-rewriter/index.js'],
  ['host-rewind.js', 'rewind/lib/index.js'],
]) {
  const declared = read(wrapper).match(/export const inject = \[([^\]]*)\]/)?.[1] ?? ''
  const upstreamDeclared = read(upstream).match(/(?:var|export const) inject\s*=\s*\[([^\]]*)\]/)?.[1] ?? ''
  const items = upstreamDeclared.split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean)
  assert.ok(items.length > 0, `upstream ${upstream} declares inject services`)
  for (const item of items) {
    assert.ok(declared.includes(`'${item}'`), `${wrapper} must inject '${item}' required by ${upstream}`)
  }
}
assert.ok(read('suite-config.js').includes('export const Config = z.object({'), 'suite exports a merged Config schema')
assert.ok(read('index.js').includes("export { Config }"), 'index re-exports Config')
assert.ok(read('index.js').includes("['billion-context', billionContext]"), 'bili-native registered in HOST_MODULES')
assert.ok(read('index.js').includes("['billion-context-gate', billionContextGate]"), 'bili-compaction-gate registered in HOST_MODULES')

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

// --- client factories must return plugin objects (crash root cause) ---
const clientSource = read('client.js')
let loaded = null
globalThis.window = { __ModuleLoader__: { load: (m) => { loaded = m } } }
new Function('window', clientSource)(globalThis.window)
assert.ok(loaded && loaded.id === 'dsh-local-suite', 'client bundle loads as dsh-local-suite')
const api = loaded.factory(() => stub)
const features = []
const ctx = {
  plugin(def) { features.push(def); return { then(resolve) { return resolve() } } },
  get effect() { throw new Error('suite wrapper must not call ctx.effect directly') },
  get slots() { throw new Error('suite wrapper must not touch ctx.slots directly') },
  get locale() { throw new Error('suite wrapper must not touch ctx.locale directly') },
}
api.apply(ctx)
assert.equal(features.length, 17, 'all 17 child plugins are captured')
for (const [index, id] of [[14, 'billion-context'], [15, 'prompt-rewriter'], [16, 'rewind']]) {
  const def = features[index]
  assert.ok(def && typeof def.apply === 'function', `${id} factory returns a valid plugin object`)
  assert.ok(Array.isArray(def.inject), `${id} declares inject`)
}
assert.ok(clientSource.includes("id: 'billion-context',\n    order: 38"), 'billion-context has its own settings tab')
assert.ok(clientSource.includes("id: 'prompt-enhance',\n\t\t\t\t\torder: 32"), 'prompt-rewriter settings tab moved into the suite')
assert.ok(/id: 'rewind',\s+order: 34/.test(clientSource), 'rewind settings tab moved into the suite')
assert.ok(clientSource.includes('case "target-missing":') && clientSource.includes('makeSettingsCardHook'), 'rewind surfaces compaction-folded targets clearly and adapts snapshot store')
assert.ok(clientSource.includes("'/api/local-suite/billion-context'"), 'billion-context settings API is in FEATURE_CATALOG')

// --- upstream packages retained ---
const pkg = JSON.parse(read('package.json'))
assert.match(pkg.version, /^\d+\.\d+\.\d+$/, 'package version is exact SemVer')
for (const [folder, version] of [['billion-context', '0.1.219'], ['prompt-rewriter', '1.14.0'], ['rewind', '0.29.0']]) {
  assert.ok(fs.existsSync(path.join(dir, folder, 'LICENSE')), `${folder} retains upstream LICENSE`)
  assert.equal(JSON.parse(read(`${folder}/package.json`)).version, version, `${folder} records upstream baseline`)
  assert.ok(pkg.files.includes(folder), `${folder} is published`)
}
assert.ok(JSON.parse(read('rewind/package.json')).peerDependencies['@deepseek-ai/schemastery'], 'rewind exposes shared peerDependencies')

console.log('PASS billion-context / prompt-rewriter / rewind host injects, settings API, client factories and merged defaults')
