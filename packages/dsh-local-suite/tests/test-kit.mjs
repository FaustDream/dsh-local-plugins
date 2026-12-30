/**
 * Shared loader for the split local-suite bundles.
 *
 * Loads the core bundle first so its factory builds the shared settings hub,
 * then loads a feature bundle with `require('dsh-local-suite-hub')` resolved
 * to that hub — mirroring how the browser module table connects the rows.
 * No browser or DSH required.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const mainRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const packagesRoot = path.dirname(mainRoot)

function tolerant () {
  return new Proxy(function () {}, {
    get (target, prop) {
      if (prop === 'then' || prop === Symbol.toPrimitive) return undefined
      return tolerant
    },
    apply () { return tolerant() },
    construct () { return {} },
  })
}

function browserWindow (onLoad) {
  return {
    __ModuleLoader__: { load: onLoad },
    addEventListener: () => {},
    removeEventListener: () => {},
    localStorage: { getItem: () => null, setItem: () => {} },
  }
}

export function loadCore () {
  let loaded = null
  globalThis.window = browserWindow(module => { loaded = module })
  new Function('window', readFileSync(path.join(mainRoot, 'client.js'), 'utf8'))(globalThis.window)
  if (loaded === null) throw new Error('core client.js did not call __ModuleLoader__.load')
  const api = loaded.factory(tolerant)
  api.apply({ plugin: () => {} })
  const hub = loaded.provides['dsh-local-suite-hub']()
  if (hub === undefined || hub === null) throw new Error('core client.js did not expose the hub')
  return { loaded, api, hub }
}

export function loadFeature (pkgName, hub) {
  let loaded = null
  globalThis.window = browserWindow(module => { loaded = module })
  new Function('window', readFileSync(path.join(packagesRoot, pkgName, 'client.js'), 'utf8'))(globalThis.window)
  if (loaded === null) throw new Error(`${pkgName} client.js did not call __ModuleLoader__.load`)
  const req = id => (id === 'dsh-local-suite-hub' ? hub : tolerant())
  const api = loaded.factory(req)
  return { loaded, api, source: readFileSync(path.join(packagesRoot, pkgName, 'client.js'), 'utf8') }
}

/** Feature bundle plus the child plugins its apply() mounts.
 *  `mounted` holds the raw plugin definitions; `disposed` records the ones
 *  whose suite-switch gate tears them down (the bundle stub instance exposes
 *  dispose, mirroring what the Cordis host hands back from ctx.plugin). */
export function loadFeatureMounted (pkgName, hub) {
  const { loaded, api, source } = loadFeature(pkgName, hub)
  const mounted = []
  const disposed = []
  const collect = {
    plugin(pluginDef) {
      mounted.push(pluginDef)
      return Object.assign(Object.create(null), pluginDef, {
        dispose () { disposed.push(pluginDef) },
      })
    },
    effect: (fn) => {
      const dispose = fn()
      if (typeof dispose === 'function') return dispose
      return () => {}
    },
  }
  api.apply(collect)
  return { loaded, api, source, mounted, disposed }
}

export function rootDir () { return mainRoot }
