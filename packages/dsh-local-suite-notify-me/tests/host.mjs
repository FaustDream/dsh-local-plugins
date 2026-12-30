import assert from 'node:assert/strict'
import { apply, name } from '../index.js'
import { FOCUS_ROUTE, ICON_ROUTE, REPLY_SNIPPET_ROUTE } from '../lib/index.js'
import { BRIDGE_ROUTE } from '../lib/page-bridge.js'

assert.equal(name, 'dsh-local-suite-notify-me')

const routes = new Map()
const effects = []
const ctx = {
  logger: { warn: () => {}, info: () => {} },
  webServer: {
    register: (entry) => {
      routes.set(entry.path, entry)
      return () => routes.delete(entry.path)
    },
  },
  effect: (fn) => { effects.push(fn); fn(); return () => {} },
  inject: (deps, fn) => fn(ctx),
  get: () => undefined,
}

apply(ctx, { winToast: { enabled: false }, macNotify: { enabled: false } })

for (const route of [FOCUS_ROUTE, REPLY_SNIPPET_ROUTE, ICON_ROUTE, BRIDGE_ROUTE]) {
  assert.ok(routes.has(route), `missing route ${route}`)
}
assert.ok(effects.length >= 4, 'webServer route effects should be registered')
console.log('host.mjs: ALL PASSED')
