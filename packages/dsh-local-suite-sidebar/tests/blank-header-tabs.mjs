/**
 * Behavioural test for keeping top view tabs visible on a blank/new conversation.
 * 拆分后由 test-kit 两阶段加载主包核心与 sidebar 子包，使用最小假 DOM / Cordis 上下文验证行为。
 */
import assert from 'node:assert/strict'
import { loadCore, loadFeatureMounted } from '../../dsh-local-suite/tests/test-kit.mjs'

class El {
  constructor(tag, attrs = {}) {
    this.tagName = tag.toUpperCase()
    this.attrs = new Map(Object.entries(attrs))
    this.children = []
    this.parentNode = null
    this.textContent = ''
    this.dataset = {}
    this.listeners = {}
    this.style = {}
  }
  getAttribute(key) { return this.attrs.has(key) ? this.attrs.get(key) : null }
  setAttribute(key, value) { this.attrs.set(key, String(value)) }
  removeAttribute(key) { this.attrs.delete(key) }
  hasAttribute(key) { return this.attrs.has(key) }
  getBoundingClientRect() {
    if (this.hasAttribute('data-ls-blank-tabs')) {
      return { top: 80, bottom: 120, left: 0, right: 1283, width: 1283, height: 40 }
    }
    const rect = this.attrs.get('data-rect')
    if (rect) {
      const [top, bottom, left, right] = rect.split(',').map(Number)
      return { top, bottom, left, right, width: right - left, height: bottom - top }
    }
    return { top: 0, bottom: 823, left: 0, right: 1283, width: 1283, height: 823 }
  }
  appendChild(child) {
    child.parentNode = this
    this.children.push(child)
    return child
  }
  get nextSibling() {
    if (this.parentNode === null) return null
    return this.parentNode.children[this.parentNode.children.indexOf(this) + 1] ?? null
  }
  get parentElement() { return this.parentNode }
  get firstElementChild() { return this.children[0] ?? null }
  insertBefore(child, ref) {
    child.remove()
    child.parentNode = this
    const at = ref === null ? -1 : this.children.indexOf(ref)
    if (at < 0) this.children.push(child)
    else this.children.splice(at, 0, child)
    return child
  }
  remove() {
    if (this.parentNode === null) return
    const list = this.parentNode.children
    const at = list.indexOf(this)
    if (at >= 0) list.splice(at, 1)
    this.parentNode = null
  }
  matches(selector) {
    if (selector.includes(',')) return selector.split(',').some(part => this.matches(part.trim()))
    if (selector.startsWith('header[')) selector = selector.slice('header'.length)
    const inner = selector.replace(/^\[|\]$/g, '')
    const eq = inner.indexOf('=')
    const attr = eq >= 0 ? inner.slice(0, eq) : inner
    const value = eq >= 0 ? inner.slice(eq + 1).replace(/^"|"$/g, '') : null
    if (attr === 'data-window-drag' && this.tagName !== 'HEADER') return false
    if (value !== null) return this.getAttribute(attr) === value
    return this.hasAttribute(attr)
  }
  querySelectorAll(selector) {
    const out = []
    const walk = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child)
        walk(child)
      }
    }
    walk(this)
    return out
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null }
  addEventListener(type, handler) { (this.listeners[type] ??= []).push(handler) }
  click() { for (const handler of this.listeners.click ?? []) handler() }
}

const body = new El('body')
const head = new El('head')
// Mirrors live blank Hero DOM: the conversation column root (flex column with
// data-phase="hero") contains an empty `conversation.header` slot anchor, plus
// a scroll body holding the hero views block and the composer seat.
const rootEl = new El('div', { class: 'an3WzG_root', 'data-phase': 'hero', 'data-rect': '0,823,0,1283' })
const header = new El('div', { 'data-slot': 'conversation.header' })
rootEl.appendChild(header)
const scrollEl = new El('div', { 'data-conversation-scroll': '' })
const heroBlock = new El('div', { 'data-rect': '620,823,0,1283' })
const composerSeat = new El('div', { 'data-composer-seat': '', 'data-rect': '640,823,0,1283' })
scrollEl.appendChild(heroBlock)
scrollEl.appendChild(composerSeat)
rootEl.appendChild(scrollEl)
body.appendChild(rootEl)

const document = {
  body,
  head,
  documentElement: new El('html'),
  createElement(tag) { return new El(tag) },
  querySelectorAll(selector) {
    const out = []
    const walk = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child)
        walk(child)
      }
    }
    walk(body)
    return out
  },
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null },
}

const viewEntries = [
  { options: { id: 'chat', label: '对话', order: 0 }, component: () => null },
  { options: { id: 'cloudpivot-workbench', label: '云枢', order: 10 }, component: () => null },
  { options: { id: 'smart-router', label: '智能路由', order: 20 }, component: () => null },
  { options: { id: 'usage', label: '用量', order: 30 }, component: () => null },
]
const activated = []
const cleanups = []
let observerCallback = null
const storage = new Map([['dsh-sidebar-tidy:v1', JSON.stringify({ hiddenTabs: ['用量'] })]])
const localStorage = {
  getItem: key => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => { storage.set(key, String(value)) },
}
globalThis.document = document
globalThis.localStorage = localStorage
globalThis.MutationObserver = class {
  constructor(cb) { observerCallback = cb }
  observe() {}
  disconnect() {}
}

const fakeReact = {
  Component: class {},
  useEffect: fn => { const dispose = fn(); if (typeof dispose === 'function') cleanups.push(dispose) },
  useLayoutEffect: fn => { const dispose = fn(); if (typeof dispose === 'function') cleanups.push(dispose) },
  useState: value => [value, () => {}],
  useRef: value => ({ current: value }),
  useSyncExternalStore: () => ({}),
  createElement: (...args) => ({ args }),
}

const { hub } = loadCore()
globalThis.window.localStorage = localStorage
const { loaded, source, mounted } = loadFeatureMounted('dsh-local-suite-sidebar', hub)
assert.equal(loaded.id, 'dsh-local-suite-sidebar', 'feature bundle keeps its own module id')
assert.ok(source.includes('local-suite.conversation-tabs.blank-tabs'), 'blank tabs live in the sidebar bundle')
const isBlankTabs = plugin => typeof plugin?.apply === 'function'
  && plugin.apply.toString().includes('local-suite.conversation-tabs.blank-tabs')
assert.ok(mounted.some(isBlankTabs), 'conversation-tabs feature mounted')
globalThis.window.localStorage = localStorage
// 带渲染能力的 React 桩用于驱动空会话标签条的生命周期组件。
const api = loaded.factory(id => (id === 'dsh-local-suite-hub' ? hub : (id === 'react' ? fakeReact : undefined)))
const mountedWithReact = []
api.apply({
  plugin(plugin) { mountedWithReact.push(plugin); return { then(resolve) { return resolve() } } },
  effect(fn) { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
})
const feature = mountedWithReact.find(isBlankTabs)
assert.ok(feature, 'conversation-tabs feature mounted with blank header tabs')

const ctx = {
  effect(fn) { const dispose = fn(); if (typeof dispose === 'function') cleanups.push(dispose) },
  slots: {
    inject(_name, cb) { cb?.(); return () => {} },
    register(options, component) { registered.push({ options, component }); return () => {} },
    subscribe() { return () => {} },
    entries(slot) { return slot === 'conversation.view' ? viewEntries : [] },
  },
  locale: { register: () => () => {}, bind: () => key => key, subscribe: () => () => {} },
  sessions: { list: { getSnapshot: () => ({ byId: { 'session-1': { retainedBy: { mainView: 1 } } } }) } },
  uiConversation: { binding: id => ({ activate: view => activated.push([id, view]) }) },
}
const registered = []
feature.apply(ctx)
const lifecycleEntry = registered.find(item => item.options.id === 'local-suite.conversation-tabs.blank-tabs')
assert.ok(lifecycleEntry, 'blank tabs lifecycle slot registered')
lifecycleEntry.component()
const ownStyle = () => head.children.find(el => el.dataset.plugin === 'dsh-local-suite-blank-tabs')
assert.ok(ownStyle(), 'blank tabs stylesheet injected')

const row = () => rootEl.querySelector('[data-ls-blank-tabs]')
const buttons = () => (row()?.children ?? []).filter(el => el.hasAttribute('data-ls-blank-tab'))
assert.ok(row(), 'blank header gets a tab strip')
assert.equal(rootEl.children[1], row(), 'strip sits right after the conversation.header slot anchor')
assert.deepEqual(buttons().map(el => el.textContent), ['对话', '云枢', '智能路由'], 'hidden tab omitted')
assert.equal(buttons()[0].getAttribute('aria-selected'), 'true', 'chat selected by default')

const viewPanel = () => rootEl.querySelector('[data-ls-blank-view]')
buttons()[1].click()
assert.deepEqual(activated, [], 'blank click does not call a non-existent session binding')
assert.equal(buttons()[1].getAttribute('aria-selected'), 'true')
assert.equal(buttons()[0].getAttribute('aria-selected'), 'false')
assert.equal(viewPanel()?.getAttribute('data-ls-blank-view'), 'cloudpivot-workbench', 'clicking 云枢 renders its registered view component')
assert.equal(scrollEl.getAttribute('data-ls-blank-dock'), 'true', 'composer seat docks to the column floor')
assert.equal(viewPanel().style.top, '120px', 'overlay starts at the tab strip bottom')
assert.equal(viewPanel().style.bottom, '183px', 'overlay ends at the docked composer seat top')
composerSeat.setAttribute('data-rect', '40,100,0,1283')
buttons()[2].click()
assert.equal(viewPanel().style.bottom, '583px', 'overlay keeps at least 120px height even if composer rect is abnormal')
composerSeat.setAttribute('data-rect', '640,823,0,1283')
buttons()[1].click()
assert.equal(viewPanel()?.getAttribute('data-ls-blank-view'), 'cloudpivot-workbench')

buttons()[2].click()
assert.equal(viewPanel()?.getAttribute('data-ls-blank-view'), 'smart-router', 'clicking 智能路由 renders its registered view component too')
buttons()[0].click()
assert.equal(viewPanel(), null, 'chat closes the blank view overlay')
assert.equal(scrollEl.getAttribute('data-ls-blank-dock'), null, 'chat restores the centered hero layout')

// Whole-strip hide from sidebar-tidy still wins.
body.setAttribute('data-dst-conv-tabs', 'hidden')
observerCallback([{ type: 'attributes', target: body }])
await Promise.resolve()
assert.equal(row(), null, 'hidden conversation tabs hide blank strip too')
body.removeAttribute('data-dst-conv-tabs')
observerCallback([{ type: 'attributes', target: body }])
await Promise.resolve()
assert.ok(row(), 'strip comes back when tabs are shown again')

// Once the conversation turns active, our strip and view overlay withdraw
// even before the native tab strip is mounted, so the composer is never covered.
buttons()[1].click()
assert.equal(viewPanel()?.getAttribute('data-ls-blank-view'), 'cloudpivot-workbench')
rootEl.setAttribute('data-phase', 'active')
observerCallback([{ type: 'attributes', target: rootEl }])
await Promise.resolve()
assert.equal(row(), null, 'active phase withdraws blank strip')
assert.equal(viewPanel(), null, 'active phase withdraws blank view overlay')
assert.equal(scrollEl.getAttribute('data-ls-blank-dock'), null, 'active phase restores the hero layout')
rootEl.setAttribute('data-phase', 'hero')
observerCallback([{ type: 'attributes', target: rootEl }])
await Promise.resolve()
assert.ok(row(), 'strip returns in hero phase')

// Once the native tab strip appears (conversation starts), our strip withdraws
// and the chosen blank tab is forwarded to the native button, so DSH's own
// selectView updates both the visible view and the persisted store.
buttons()[1].click()
assert.equal(viewPanel()?.getAttribute('data-ls-blank-view'), 'cloudpivot-workbench')
const nativeStrip = new El('div', { 'data-conversation-tabs': '' })
const nativeActivated = []
for (const entry of viewEntries) {
  const button = new El('button', { role: 'tab' })
  button.textContent = entry.options.label
  button.addEventListener('click', () => nativeActivated.push(entry.options.id))
  nativeStrip.appendChild(button)
}
rootEl.appendChild(nativeStrip)
observerCallback([{ type: 'childList', addedNodes: [nativeStrip], removedNodes: [] }])
await Promise.resolve()
assert.equal(row(), null, 'native tabs take over')
assert.equal(viewPanel(), null, 'overlay withdrawn when native tabs take over')
await Promise.resolve()
assert.deepEqual(nativeActivated, ['cloudpivot-workbench'], 'chosen blank tab is applied through the native tab button')

for (const dispose of cleanups.splice(0)) dispose()
assert.equal(ownStyle(), undefined, 'injected stylesheet removed on dispose')

console.log('PASS blank new conversation keeps top view tabs, respects hidden tabs and hands over to native tabs')
