/**
 * Behavioural test for the workspace right-click "隐藏工作区" shortcut.
 * Uses a minimal fake DOM / Cordis context — no browser or DSH required.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = readFileSync(path.join(root, 'client.js'), 'utf8')

function makeStyle(initial = {}) {
  const values = new Map(Object.entries(initial))
  return {
    setProperty(name, value) { values.set(name, String(value)) },
    removeProperty(name) { values.delete(name) },
    getPropertyValue(name) { return values.get(name) ?? '' },
    get display() { return values.get('display') ?? '' },
    set display(value) {
      if (value === '' || value === null || value === undefined) values.delete('display')
      else values.set('display', String(value))
    },
  }
}

function makeRow(key, label, indent, session = false) {
  const classes = new Set(session ? ['sessionRow'] : ['projectRow'])
  const style = makeStyle({ '--bw-indent': indent + 'px' })
  return {
    style,
    classList: { contains: (name) => classes.has(name) },
    getAttribute(name) { return name === 'data-row-key' ? key : null },
    querySelector(selector) {
      return selector === '.bw-row-label' || selector === '[class*="label"]'
        ? { textContent: label } : null
    },
    get textContent() { return label },
  }
}

const rows = [
  makeRow('workspace:alpha', '项目 Alpha', 0),
  makeRow('session:s1', '会话 1', 16, true),
  makeRow('workspace:beta', '项目 Beta', 0),
]
const styleTags = new Map()
const scrollport = {
  children: [],
  querySelectorAll(selector) { return selector === '[data-row-key]' ? rows : [] },
}
const bodyAttrs = {}
const document = {
  body: { setAttribute(name, value) { bodyAttrs[name] = value } },
  head: {
    appendChild(tag) {
      const name = tag.dataset && tag.dataset.plugin
      if (name) styleTags.set(name, tag)
    },
  },
  activeElement: null,
  createElement() { return { dataset: {}, textContent: '', remove() {} } },
  querySelector(selector) {
    const match = /^style\[data-plugin="([^"]+)"\]$/.exec(selector)
    if (match) return styleTags.get(match[1]) ?? null
    if (selector === '[data-sidebar-scrollport]') return scrollport
    return null
  },
  querySelectorAll() { return [] },
  addEventListener() {},
  removeEventListener() {},
}

const storage = new Map()
const localStorage = {
  getItem: key => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => { storage.set(key, String(value)) },
  removeItem: key => { storage.delete(key) },
}
globalThis.document = document
globalThis.localStorage = localStorage
globalThis.getComputedStyle = () => ({ paddingLeft: '0px' })
globalThis.MutationObserver = class { observe() {} disconnect() {} }
globalThis.setInterval = () => 0
globalThis.clearInterval = () => {}

const win = { __ModuleLoader__: { load(module) { win.loaded = module } }, localStorage }
globalThis.window = win
new Function('window', source)(win)

const tolerant = new Proxy(function () {}, {
  get(target, prop) {
    if (prop === 'then' || prop === Symbol.toPrimitive) return undefined
    return tolerant
  },
  apply() { return tolerant },
  construct() { return {} },
})
const api = win.loaded.factory(() => tolerant)
const mounted = []
api.apply({ plugin(plugin) { mounted.push(plugin); return { then(resolve) { return resolve() } } } })
const feature = mounted.find(plugin => typeof plugin?.apply === 'function'
  && plugin.apply.toString().includes('sidebar-tidy: hide workspace menu'))
assert.ok(feature, 'sidebar-tidy feature mounted with workspace hide menu')

const cleanups = []
const menuContributions = []
const notices = []
const iconKeys = []
let menuRemoved = false
const ctx = {
  effect(fn) {
    const dispose = fn()
    if (typeof dispose === 'function') cleanups.push(dispose)
  },
  slots: {
    inject(_name, fn) { const dispose = fn?.(); return () => { if (typeof dispose === 'function') dispose() } },
    register(options) {
      if (options?.name === 'contextMenu.icon') iconKeys.push(options.key)
      return () => {}
    },
    entries() { return [] },
  },
  locale: { register: () => () => {}, bind: () => key => key },
  sidebarRightTabs: { guide: () => [], subscribe: () => () => {} },
  contextMenus: {
    register(input) {
      menuContributions.push(input)
      return () => { if (input.id === 'local-suite.sidebar-tidy.hide-workspace') menuRemoved = true }
    },
    notify(text, success, action) { notices.push({ text, success, action }) },
  },
}
feature.apply(ctx)

const menu = menuContributions.find(entry => entry.target === 'workspace'
  && entry.id === 'local-suite.sidebar-tidy.hide-workspace')
assert.ok(menu, 'workspace context menu contribution registered')
assert.equal(menu.order, 150)

const resolveAction = () => menu.resolve({ workspaceId: 'w-alpha', path: 'D:/Alpha', displayTitle: '项目 Alpha' })
const action = resolveAction()[0]
assert.equal(action.label, '隐藏工作区')
assert.equal(action.disabled, false)
assert.ok(iconKeys.includes(action.icon.key), 'hide icon registered')

action.run()

const stored = JSON.parse(localStorage.getItem('dsh-sidebar-tidy:v1'))
assert.deepEqual(stored.hiddenWorkspaces, ['项目 Alpha'])
assert.equal(rows[0].style.display, 'none', 'hidden workspace row disappears')
assert.equal(rows[1].style.display, 'none', 'sessions under hidden workspace disappear')
assert.equal(rows[2].style.display, '', 'sibling workspace stays visible')
const rules = styleTags.get('dsh-sidebar-tidy-rules').textContent
assert.ok(rules.includes('[data-row-key="workspace:alpha"]{display:none!important}'))
assert.ok(rules.includes('[data-row-key="session:s1"]{display:none!important}'))
assert.ok(!rules.includes('[data-row-key="workspace:beta"]{display:none!important}'))
const catalog = JSON.parse(localStorage.getItem('dsh-sidebar-tidy:catalog'))
assert.deepEqual(catalog.workspaces.map(item => item.label), ['项目 Alpha', '项目 Beta'],
  'hidden workspace remains listed in settings so it can be restored')

assert.equal(notices.length, 1)
assert.ok(notices[0].text.includes('项目 Alpha'))
assert.equal(notices[0].success, true)
assert.equal(notices[0].action.label, '撤销')
assert.equal(resolveAction()[0].disabled, true, 'already hidden workspace is disabled')

notices[0].action.run()
assert.deepEqual(JSON.parse(localStorage.getItem('dsh-sidebar-tidy:v1')).hiddenWorkspaces, [])
assert.equal(rows[0].style.display, '')
assert.equal(rows[1].style.display, '')
assert.equal(resolveAction()[0].disabled, false)

for (const dispose of cleanups.splice(0)) dispose()
assert.equal(menuRemoved, true, 'menu contribution is withdrawn when the feature disposes')

console.log('PASS workspace right-click hide, toast undo, settings sync and disposal')
