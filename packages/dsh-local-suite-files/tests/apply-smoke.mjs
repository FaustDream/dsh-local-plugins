/** 拆分后直接加载 files 子包 client.js，冒烟验证 workspace-show-files 子插件的 apply()。 */
import { loadCore, loadFeatureMounted } from '../../dsh-local-suite/tests/test-kit.mjs'

const { hub } = loadCore()
const { loaded, mounted } = loadFeatureMounted('dsh-local-suite-files', hub)
if (loaded.id !== 'dsh-local-suite-files') { console.log('FAIL unexpected bundle id: ' + loaded.id); process.exit(1) }

const feature = mounted.find(p => Array.isArray(p?.inject) && p.inject.includes('contextMenus') && p.inject.includes('sidebarRight'))
if (!feature) { console.log('FAIL no show-files child'); process.exit(1) }

const calls = []
const ctx = {
  effect: (fn, label) => { calls.push('effect:' + label); const d = fn(); return typeof d === 'function' ? d : () => {} },
  locale: {
    register: (ns) => { calls.push('locale.register:' + ns); return () => {} },
    bind: () => (k) => k,
  },
  slots: {
    inject: (name, cb) => { calls.push('slots.inject:' + name); try { cb() } catch (e) { calls.push('ERR:' + e.message) } },
    register: (opts, render) => { calls.push('slots.register:' + opts.name + ':' + (opts.key || opts.id || '')); return () => {} },
  },
  sidebarRightTabs: { register: (def) => { calls.push('tabs.register:' + def.id + ':' + def.kind); return () => {} } },
  contextMenus: { register: (def) => { calls.push('menus.register:' + def.target + ':' + def.id); return () => {} } },
  sidebarRight: { openTab: () => {} },
  inject: (deps, cb) => { calls.push('inject:' + deps.join(',')); cb(ctx) },
  slots_ok: true,
}
try {
  feature.apply(ctx)
  console.log('apply OK')
} catch (error) {
  console.log('FAIL apply threw:', error && error.stack || error)
  process.exitCode = 1
}
console.log(calls.join('\n'))
