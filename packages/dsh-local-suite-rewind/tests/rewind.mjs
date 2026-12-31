/** 拆分后 dsh-local-suite-rewind 子包：rewind host 注入、Config 与 client 工厂检查。 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCore, loadFeatureMounted } from '../../dsh-local-suite/tests/test-kit.mjs'

const dir = fileURLToPath(new URL('..', import.meta.url))
const mainDir = path.join(path.dirname(dir), 'dsh-local-suite')
const read = (name) => fs.readFileSync(path.join(dir, name), 'utf8')
const readMain = (name) => fs.readFileSync(path.join(mainDir, name), 'utf8')

// --- host adapter: inject 是上游 inject 的超集 ---
assert.ok(read('host-rewind.js').includes("export const inject = ['tools', 'settings']"), 'rewind wrapper injects tools and settings')
// P-01 防复发：包装层 inject 必须是上游 inject 的超集（Cordis 禁止访问未注入服务）
for (const [wrapper, upstream] of [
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
assert.ok(read('index.js').includes("import * as rewind from './host-rewind.js'"), 'index imports rewind host module')
assert.ok(read('index.js').includes("['rewind', rewind]"), 'rewind registered in HOST_MODULES')

// --- client 子包工厂返回插件对象 ---
const { hub } = loadCore()
const { loaded, source: clientSource, mounted } = loadFeatureMounted('dsh-local-suite-rewind', hub)
assert.equal(loaded.id, 'dsh-local-suite-rewind', 'rewind feature bundle keeps its own module id')
assert.equal(mounted.length, 1, 'rewind child plugin mounted')
const def = mounted[0]
assert.ok(def && typeof def.apply === 'function', 'rewind factory returns a valid plugin object')
assert.ok(Array.isArray(def.inject), 'rewind declares inject')
assert.ok(clientSource.includes("mountGated('rewind', make_rewind, 'rewind')"), 'gated by 通用 master switch')
assert.ok(/id: 'rewind',\s+order: 34/.test(clientSource), 'rewind settings tab moved into the suite')
assert.ok(clientSource.includes('case "target-missing":') && clientSource.includes('makeSettingsCardHook'), 'rewind surfaces compaction-folded targets clearly and adapts snapshot store')
assert.ok(clientSource.includes('async function discardBody(response)') && clientSource.includes('await discardBody(response)'), '0.30.2 cancels unread candidate response bodies on non-2xx')
assert.ok(read('rewind/lib/index.js').includes('async stageFirstTouch(') && read('rewind/lib/index.js').includes('async commitFirstTouch('), '0.30.x native checkpoint contract kept in host bundle')
for (const target of ['linux-arm64', 'linux-x64', 'macos-arm64', 'macos-x64', 'win-x64']) {
  assert.ok(fs.existsSync(path.join(dir, 'rewind', 'lib', 'native', target, 'store.node')), `native store retained for ${target}`)
}
assert.ok(readMain('client.js').includes('rewind: true'), 'switch defaults on')

// --- upstream package retained ---
const pkg = JSON.parse(read('package.json'))
assert.match(pkg.version, /^\d+\.\d+\.\d+$/, 'package version is exact SemVer')
const [folder, version] = ['rewind', '0.30.2']
assert.ok(fs.existsSync(path.join(dir, folder, 'LICENSE')), `${folder} retains upstream LICENSE`)
assert.equal(JSON.parse(read(`${folder}/package.json`)).version, version, `${folder} records upstream baseline`)
assert.ok(pkg.files.includes(folder), `${folder} is published`)
assert.ok(pkg.peerDependencies['@deepseek-ai/schemastery'], 'rewind exposes shared peerDependencies')

console.log('PASS rewind host inject, Config schema, client factory and merged defaults')
