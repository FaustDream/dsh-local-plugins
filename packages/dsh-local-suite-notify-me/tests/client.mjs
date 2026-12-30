import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const clientSrc = fs.readFileSync(path.join(HERE, 'client.js'), 'utf8')

assert.ok(clientSrc.includes('id: "dsh-local-suite-notify-me"'), 'client module id')
assert.ok(!clientSrc.includes('ctx.slots.inject("settings.section"'), 'no duplicate settings.section')
assert.ok(clientSrc.includes('suite.registerSettingsTab'), 'settings moved to suite tab')
assert.ok(clientSrc.includes('e.id === "dsh-notify-me" || e.id === "dsh-local-suite-notify-me"'), 'service worker self registration')
assert.ok(clientSrc.includes('getSuiteSwitch("notifyMe")'), 'master switch gate')

const zh = JSON.parse(fs.readFileSync(path.join(HERE, 'locale', 'zh.json'), 'utf8'))
assert.ok(zh.meta.title.includes('消息提醒'), 'Chinese title')
assert.ok(zh.meta.description.includes('本地工具设置'), 'Chinese description')

const pkg = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8'))
assert.equal(pkg.name, 'dsh-local-suite-notify-me')
assert.ok(pkg.description.includes('消息提醒'))

let loaded = null
const sandbox = {
  window: {
    __ModuleLoader__: { load: (module) => { loaded = module } },
    addEventListener: () => {},
    removeEventListener: () => {},
    localStorage: { getItem: () => null, setItem: () => {} },
  },
  navigator: {},
  console,
}
vm.runInNewContext(clientSrc, sandbox, { filename: 'client.js' })
assert.ok(loaded, 'client.js should call __ModuleLoader__.load')
assert.equal(loaded.id, 'dsh-local-suite-notify-me')

const listeners = new Set()
let enabled = true
const hub = {
  suite: { registerSettingsTab: () => () => {} },
  getSuiteSwitch: () => enabled,
  subscribeSuiteSwitches: (fn) => { listeners.add(fn); return () => listeners.delete(fn) },
}
const plugins = []
const ctx = {
  plugin: (p) => { plugins.push(p); return { dispose: () => {} } },
  effect: () => {},
}
const outer = loaded.factory((id) => (id === 'dsh-local-suite-hub' ? hub : null))
assert.equal(typeof outer.apply, 'function')
assert.deepEqual([...outer.inject], [])

outer.apply(ctx)
assert.equal(plugins.length, 1, 'mounts when notifyMe switch is on')
assert.equal(typeof plugins[0].apply, 'function')
assert.deepEqual([...plugins[0].inject], ['sessions', 'locale', 'slots'])

enabled = false
for (const fn of listeners) fn()
console.log('client.mjs: ALL PASSED')
