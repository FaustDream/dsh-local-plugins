/** 拆分后 dsh-local-suite-prompt 子包：prompt-rewriter host 注入、Config 与 client 工厂检查。 */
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
assert.ok(read('host-prompt-rewriter.js').includes("export const inject = ['connection']"), 'prompt-rewriter wrapper injects connection')
// P-01 防复发：包装层 inject 必须是上游 inject 的超集（Cordis 禁止访问未注入服务）
for (const [wrapper, upstream] of [
  ['host-prompt-rewriter.js', 'prompt-rewriter/index.js'],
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
assert.ok(read('index.js').includes("import * as promptRewriter from './host-prompt-rewriter.js'"), 'index imports prompt-rewriter host module')
assert.ok(read('index.js').includes("['prompt-rewriter', promptRewriter]"), 'prompt-rewriter registered in HOST_MODULES')

// --- client 子包工厂返回插件对象 ---
const { hub } = loadCore()
const { loaded, source: clientSource, mounted } = loadFeatureMounted('dsh-local-suite-prompt', hub)
assert.equal(loaded.id, 'dsh-local-suite-prompt', 'prompt feature bundle keeps its own module id')
assert.equal(mounted.length, 1, 'prompt-rewriter child plugin mounted')
const def = mounted[0]
assert.ok(def && typeof def.apply === 'function', 'prompt-rewriter factory returns a valid plugin object')
assert.ok(Array.isArray(def.inject), 'prompt-rewriter declares inject')
assert.ok(clientSource.includes("mountGated('prompt-rewriter', make_prompt_rewriter, 'promptEnhance')"), 'gated by 通用 master switch')
assert.ok(clientSource.includes("id: 'prompt-enhance',\n\t\t\t\t\torder: 32"), 'prompt-rewriter settings tab moved into the suite')
assert.ok(readMain('client.js').includes('promptEnhance: true'), 'switch defaults on')

// --- upstream package retained ---
const pkg = JSON.parse(read('package.json'))
assert.match(pkg.version, /^\d+\.\d+\.\d+$/, 'package version is exact SemVer')
const [folder, version] = ['prompt-rewriter', '1.14.0']
assert.ok(fs.existsSync(path.join(dir, folder, 'LICENSE')), `${folder} retains upstream LICENSE`)
assert.equal(JSON.parse(read(`${folder}/package.json`)).version, version, `${folder} records upstream baseline`)
assert.ok(pkg.files.includes(folder), `${folder} is published`)

console.log('PASS prompt-rewriter host inject, Config schema, client factory and merged defaults')
