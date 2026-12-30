/** Functional tests for the merged dshmarket updater (offline, no profile writes). */
import assert from 'node:assert/strict'
import { compareVersions, createUpdater, apply } from '../host-market-updater.js'
import * as hostMarketUpdater from '../host-market-updater.js'

assert.equal(compareVersions('1.2.0', '1.1.9'), 1)
assert.equal(compareVersions('1.1.0', '1.1.0'), 0)
assert.equal(compareVersions('1.0.9', '1.1.0'), -1)
assert.throws(() => compareVersions('1.1.0-beta.1', '1.1.0'), /stable/)

function createManager(overrides = {}) {
  const initial = {
    version: '1.0.0', source: 'dshmarket@^1.0.0', removable: true,
    availability: 'profile', enabled: true, ...overrides,
  }
  let bundle = { name: 'dshmarket', installed: true, ...initial }
  let removed = false
  return {
    get removed() { return removed },
    setBundle(next) { bundle = next },
    async listBundles() { return bundle ? [bundle] : [] },
    async removeBundle(name) {
      assert.equal(name, 'dshmarket')
      removed = true
      bundle = null
      return { application: 'applied' }
    },
    async installBundle(spec, options) {
      assert.equal(options.saveExact, true)
      assert.equal(options.registry, 'https://registry.npmjs.org/')
      bundle = { name: 'dshmarket', installed: true, version: spec.split('@')[1], source: spec, removable: true, availability: 'profile', enabled: options.enabled }
      return { application: 'applied' }
    },
  }
}

{
  const manager = createManager()
  const updater = createUpdater(manager, async () => '1.1.0')
  const before = await updater.status()
  assert.equal(before.installedVersion, '1.0.0')
  assert.equal(before.updateAvailable, null)
  const checked = await updater.check()
  assert.equal(checked.comparison, 'available')
  assert.equal(checked.updateAvailable, true)
  assert.equal(checked.check.latestVersion, '1.1.0')
  const done = await updater.update()
  assert.equal(done.phase, 'succeeded')
  assert.equal(done.installedVersion, '1.1.0')
  assert.equal(manager.removed, true)
  await updater.dispose()
}

{
  // A prerelease or local checkout must never be replaced with npm stable.
  const manager = createManager({ source: 'link:D:\\local\\dshmarket' })
  const updater = createUpdater(manager, async () => '1.1.0')
  const done = await updater.update()
  assert.equal(done.phase, 'failed')
  assert.match(done.error, /npm-installed stable/)
  assert.equal(done.installedVersion, '1.0.0')
  await updater.dispose()
}

{
  // Failed install rolls back to the previous version.
  const manager = createManager()
  let installs = 0
  const updater = createUpdater(manager, async () => '1.1.0')
  const originalInstall = manager.installBundle.bind(manager)
  manager.installBundle = async (spec, options) => {
    installs += 1
    if (installs === 1) throw new Error('network down')
    return originalInstall(spec, options)
  }
  const done = await updater.update()
  assert.equal(done.phase, 'rolled-back')
  assert.equal(done.installedVersion, '1.0.0')
  await updater.dispose()
}

{
  const manager = createManager()
  const updater = createUpdater(manager, async () => '1.1.0')
  assert.equal(hostMarketUpdater.createUpdateRoute, undefined, 'duplicate UI update route removed in favor of built-in plugin manager')
  const tools = []
  const effects = []
  apply({
    pluginManager: manager,
    tools: { register: (tool) => tools.push(tool) },
    approval: {},
    provide: () => () => {},
    effect: (fn) => { effects.push(fn); return typeof fn === 'function' ? fn() : undefined },
  })
  assert.equal(tools.length, 1)
  assert.equal(tools[0].name, 'dshmarket_update')
  assert.ok(effects.length >= 3, 'only provide/dispose/tool effects are registered, no fetch route')
  await updater.dispose()
}

console.log('PASS market updater: version check, approval-safe update, rollback, tool-only mount')
