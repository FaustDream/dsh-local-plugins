/**
 * Behavioural + infinite-loop safety tests for the @-candidate collapse feature.
 * Uses a minimal fake DOM with microtask-batched MutationObserver delivery and a
 * simulated DSH `aria-activedescendant` same-value rewrite echo.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = readFileSync(path.join(root, 'client.js'), 'utf8')

function makeNode(tag, attrs = {}, text = '', onWrite = null) {
  const values = new Map(Object.entries(attrs))
  const write = (kind) => { if (onWrite) onWrite(kind) }
  return {
    tagName: tag,
    dataset: {},
    textContent: text,
    parentNode: null,
    nextSibling: null,
    children: [],
    getAttribute(key) { return values.has(key) ? values.get(key) : null },
    setAttribute(key, value) { write('setAttribute'); values.set(key, String(value)) },
    removeAttribute(key) { if (values.has(key)) write('removeAttribute'); values.delete(key) },
    hasAttribute(key) { return values.has(key) },
    remove() {
      if (this.parentNode === null) return
      write('remove')
      const parent = this.parentNode
      const list = parent.children
      const at = list.indexOf(this)
      if (at >= 0) list.splice(at, 1)
      for (let i = 0; i < list.length; i++) list[i].nextSibling = list[i + 1] ?? null
      this.parentNode = null
      if (parent.notifyChildList) parent.notifyChildList([], [this])
    },
    closest(selector) {
      if (selector.includes('data-ls-ref-collapse-toggle')) {
        return this.hasAttribute('data-ls-ref-collapse-toggle') ? this : null
      }
      if (selector.includes('data-trigger-menu')) return this.menuRef ?? null
      return null
    },
  }
}

function makeEnvironment(storedLimit = undefined, { dshEcho = false, hostile = false } = {}) {
  const recordQueue = []
  let deliveryScheduled = false
  let observerCb = null
  let observeOptions = null
  let observerConnected = false
  let deliveries = 0
  let domWrites = 0
  const errors = []

  const notifyChildList = (target, added, removed) => {
    if (!observerConnected) return
    recordQueue.push({ type: 'childList', target, addedNodes: added, removedNodes: removed })
    queueDelivery()
  }
  const notifyAttribute = (target, name) => {
    if (!observerConnected || observeOptions?.attributes !== true) return
    const filter = observeOptions?.attributeFilter
    if (Array.isArray(filter) && !filter.includes(name)) return
    recordQueue.push({ type: 'attributes', target, attributeName: name })
    queueDelivery()
  }

  const queueDelivery = () => {
    if (deliveryScheduled) return
    deliveryScheduled = true
    queueMicrotask(() => {
      deliveryScheduled = false
      const batch = recordQueue.splice(0)
      if (observerConnected && batch.length > 0 && observerCb) {
        deliveries++
        try { observerCb(batch) } catch (e) { errors.push(String(e?.stack || e)) }
        if (dshEcho && batch.some(r => r.type === 'childList' && r.addedNodes.some(n => n.hasAttribute?.('data-ls-ref-collapse-toggle')))) {
          // Simulate DSH rewriting aria-activedescendant with the SAME value on
          // every list change; browsers emit a MutationRecord for same-value writes.
          queueMicrotask(() => {
            const v = viewport.getAttribute('aria-activedescendant') ?? ''
            viewport.setAttribute('aria-activedescendant', v)
            notifyAttribute(viewport, 'aria-activedescendant')
          })
        }
        if (hostile && observerConnected) {
          // Adversarial external mutation inserting non-owned nodes on every pass.
          const span = makeNode('span', {}, 'external', () => { domWrites++ })
          viewport.insertBefore(span, viewport.children[0] ?? null)
        }
      }
    })
  }

  const { menu, viewport, options } = makeMenu([
    ['文件与文件夹', 7], ['子智能体', 2], ['对话', 12],
  ], notifyChildList, () => { domWrites++ })

  // Patch attribute notifications onto viewport (used for aria-activedescendant).
  const origSetAttr = viewport.setAttribute.bind(viewport)
  viewport.setAttribute = (key, value) => {
    origSetAttr(key, value)
    if (key === 'aria-activedescendant') notifyAttribute(viewport, key)
  }

  const styleTags = []
  const listeners = {}
  let menuOpen = true
  const document = {
    body: { setAttribute() {}, removeAttribute() {} },
    documentElement: makeNode('html'),
    head: { appendChild(tag) { styleTags.push(tag); tag.parentNode = null } },
    createElement(tag) { return makeNode(tag, {}, '', () => { domWrites++ }) },
    querySelector() { return null },
    getElementById(id) {
      for (const list of Object.values(options)) {
        const found = list.find(item => item.getAttribute('id') === id)
        if (found) return found
      }
      return null
    },
    querySelectorAll(selector) {
      if (selector === '[data-trigger-menu]') return menuOpen ? [menu] : []
      if (selector === '[data-ls-ref-collapse-toggle]') {
        return viewport.children.filter(node => node.hasAttribute('data-ls-ref-collapse-toggle'))
      }
      if (selector === '[data-ls-ref-hidden]') {
        return Object.values(options).flat().filter(node => node.hasAttribute('data-ls-ref-hidden'))
      }
      return []
    },
    addEventListener(type, handler) { listeners[type] = handler },
    removeEventListener(type) { delete listeners[type] },
  }
  const storage = new Map()
  if (storedLimit !== undefined) storage.set('dsh-local-suite:reference-collapse:v1', JSON.stringify({ limit: storedLimit }))
  const localStorage = {
    getItem: key => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => { storage.set(key, String(value)) },
  }
  globalThis.document = document
  globalThis.localStorage = localStorage
  globalThis.MutationObserver = class {
    constructor(cb) { observerCb = cb }
    observe(_target, opts) { observeOptions = opts; observerConnected = true }
    disconnect() { observerConnected = false }
  }
  const win = {
    __ModuleLoader__: { load(module) { win.loaded = module } },
    localStorage,
    addEventListener() {}, removeEventListener() {},
  }
  globalThis.window = win
  new Function('window', source)(win)

  const tolerant = new Proxy(function () {}, {
    get(_target, prop) {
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
    && plugin.apply.toString().includes("id: 'reference-collapse'"))
  const cleanups = []
  const ctx = { effect(fn) { cleanups.push(fn()) } }
  feature.apply(ctx)

  return {
    menu, viewport, options, listeners, errors,
    get observeOptions() { return observeOptions },
    get observerConnected() { return observerConnected },
    get deliveries() { return deliveries },
    get domWrites() { return domWrites },
    resetWrites() { domWrites = 0 },
    // Deterministic microtask drain with a hard cap: if a microtask self-loop ever
    // regrows after the breaker is disconnected, this fails instead of hanging CI.
    async drain(maxTurns = 400) {
      for (let i = 0; i < maxTurns; i++) {
        await Promise.resolve()
        if (recordQueue.length === 0 && !deliveryScheduled) {
          // Flush trailing plain microtasks (schedule() queueMicrotask callbacks).
          for (let j = 0; j < 5; j++) await Promise.resolve()
          if (recordQueue.length === 0 && !deliveryScheduled) return true
        }
      }
      return false
    },
    fireExternalChildList() {
      const span = makeNode('span')
      notifyChildList(viewport, [span], [])
    },
    press(button) {
      assert.ok(listeners.mousedown, 'mousedown delegation installed')
      let prevented = false
      listeners.mousedown({ target: button, preventDefault() { prevented = true }, stopPropagation() {} })
      assert.equal(prevented, true, 'toggle keeps composer focus')
    },
    key(key) {
      assert.ok(listeners.keydown, 'keydown listener installed')
      listeners.keydown({ key })
    },
    dispose() {
      for (const dispose of cleanups) if (typeof dispose === 'function') dispose()
      for (const style of styleTags) style.parentNode = null
    },
    visibleCount(section) { return options[section].filter(node => !node.hasAttribute('data-ls-ref-hidden')).length },
    toggles(section) {
      const name = section + ' '
      return viewport.children.filter(node => node.hasAttribute('data-ls-ref-collapse-toggle') && node.textContent.includes(name)
        || node.hasAttribute('data-ls-ref-collapse-toggle') && node.getAttribute('data-ls-ref-section') === section)
        .filter(node => node.getAttribute('data-ls-ref-section') === section)
    },
    styleCount: () => styleTags.length,
  }
}

function makeMenu(specs, notifyChildList, onWrite) {
  const menu = makeNode('div', { 'data-trigger-menu': '' }, '', onWrite)
  const viewport = makeNode('div', { role: 'listbox' }, '', onWrite)
  viewport.parentNode = menu
  menu.children = [viewport]
  menu.querySelector = selector => (selector === '[role="listbox"]' ? viewport : null)
  viewport.querySelectorAll = selector => {
    const attr = selector.replace(/^\[|\]$/g, '')
    return viewport.children.filter(node => node.hasAttribute(attr))
  }
  viewport.notifyChildList = (added, removed) => notifyChildList(viewport, added, removed)
  const options = {}
  for (const [section, count] of specs) {
    const heading = makeNode('div', { role: 'presentation' }, section, onWrite)
    heading.parentNode = viewport
    viewport.children.push(heading)
    options[section] = []
    for (let i = 0; i < count; i++) {
      const id = `dsh-ref-${section}-${i}`
      const option = makeNode('button', { id, role: 'option' }, `${section} ${i}`, onWrite)
      option.parentNode = viewport
      option.menuRef = menu
      viewport.children.push(option)
      options[section].push(option)
    }
  }
  for (let i = 0; i < viewport.children.length; i++) {
    viewport.children[i].nextSibling = viewport.children[i + 1] ?? null
  }
  viewport.insertBefore = (node, ref) => {
    const wasInserted = node.parentNode !== null
    node.remove()
    const at = ref === null || ref === undefined ? viewport.children.length : viewport.children.indexOf(ref)
    viewport.children.splice(at < 0 ? viewport.children.length : at, 0, node)
    node.parentNode = viewport
    node.menuRef = menu
    for (let i = 0; i < viewport.children.length; i++) {
      viewport.children[i].nextSibling = viewport.children[i + 1] ?? null
    }
    if (onWrite) onWrite('insertBefore')
    notifyChildList(viewport, [node], wasInserted ? [] : [])
    return node
  }
  return { menu, viewport, options }
}

const tick = async () => { await Promise.resolve(); await Promise.resolve() }

// 1. Core loop-prevention invariants + same-value aria-activedescendant echo stress.
{
  const env = makeEnvironment(undefined, { dshEcho: true })
  assert.ok(env.observeOptions, 'observer attached')
  assert.ok(!env.observeOptions.attributes, 'observer must NOT observe attributes (aria-activedescendant echo channel)')
  assert.ok(await env.drain(), 'microtask queue settles under DSH aria-activedescendant same-value echo')
  assert.deepEqual(env.errors, [], 'no errors during apply')
  assert.equal(env.visibleCount('文件与文件夹'), 5, 'files collapsed to 5')
  assert.equal(env.visibleCount('对话'), 5, 'sessions collapsed to 5')
  assert.equal(env.visibleCount('子智能体'), 2, 'small group untouched')
  assert.equal(env.toggles('文件与文件夹').length, 1, 'one toggle per section')
  assert.equal(env.toggles('文件与文件夹')[0]?.textContent, '展开剩余 2 项')
  assert.equal(env.toggles('对话')[0]?.textContent, '展开剩余 7 项')

  // Steady-state idempotence: external childList notification triggers applyMenus,
  // and it performs ZERO DOM writes because state already matches.
  await tick()
  env.resetWrites()
  env.fireExternalChildList()
  assert.ok(await env.drain(), 'settles after external childList')
  assert.equal(env.domWrites, 0, 'idempotent apply performs zero DOM writes in steady state')
  env.dispose()
}

// 2. Circuit breaker: adversarial non-owned DOM churn cannot pin the main thread.
{
  const env = makeEnvironment(undefined, { hostile: true })
  assert.ok(await env.drain(2000), 'breaker disconnects observer so hostile churn stops reaching plugin')
  assert.equal(env.observerConnected, false, 'observer disconnected by circuit breaker')
  assert.ok(env.deliveries <= 40, `breaker stops passes early (deliveries=${env.deliveries})`)
  assert.equal(env.viewport.children.filter(n => n.hasAttribute('data-ls-ref-collapse-toggle')).length, 0, 'injected buttons removed on breaker')
  assert.equal(Object.values(env.options).flat().filter(o => o.hasAttribute('data-ls-ref-hidden')).length, 0, 'native options unhidden on breaker')
  env.dispose()
}

// 3. Expand/collapse, hover vs keyboard highlight, and limits.
{
  const env = makeEnvironment()
  assert.ok(await env.drain())
  env.press(env.toggles('对话')[0])
  assert.equal(env.visibleCount('对话'), 12)
  assert.equal(env.visibleCount('文件与文件夹'), 5)
  assert.equal(env.toggles('对话')[0]?.textContent, '收起')
  env.viewport.setAttribute('aria-activedescendant', 'dsh-ref-对话-9')
  env.press(env.toggles('对话')[0])
  assert.equal(env.visibleCount('对话'), 5)
  assert.equal(env.toggles('对话')[0]?.textContent, '展开剩余 7 项')

  // Hover highlight on hidden rows must not un-collapse a manually collapsed group.
  env.viewport.setAttribute('aria-activedescendant', 'dsh-ref-对话-7')
  env.key('Tab') // non-navigation key: does not arm keyboard auto-expand
  env.fireExternalChildList()
  await env.drain()
  assert.equal(env.visibleCount('对话'), 5, 'hover highlight on hidden row does not re-expand')

  // Keyboard arrow navigation auto-expands.
  env.viewport.setAttribute('aria-activedescendant', 'dsh-ref-对话-6')
  env.key('ArrowDown')
  await env.drain()
  assert.equal(env.visibleCount('对话'), 12, 'keyboard highlight auto-expands the section')
  assert.equal(env.visibleCount('文件与文件夹'), 5)
  assert.equal(env.toggles('对话')[0]?.textContent, '收起')

  env.viewport.setAttribute('aria-activedescendant', 'dsh-ref-对话-6')
  env.press(env.toggles('对话')[0])
  assert.equal(env.visibleCount('对话'), 5)

  env.dispose()
  assert.equal(env.listeners.mousedown, undefined, 'delegation removed on dispose')
  assert.equal(env.listeners.keydown, undefined, 'keydown listener removed on dispose')
}

// 4. Stored limit 3 and 0 (no collapse), and disposal cleanup.
{
  const env = makeEnvironment(3)
  await env.drain()
  assert.equal(env.visibleCount('对话'), 3)
  assert.equal(env.toggles('对话')[0]?.textContent, '展开剩余 9 项')
  assert.equal(env.visibleCount('子智能体'), 2)
  env.dispose()
}
{
  const env = makeEnvironment(0)
  await env.drain()
  assert.equal(env.visibleCount('文件与文件夹'), 7)
  assert.equal(env.visibleCount('对话'), 12)
  assert.equal(env.toggles('对话').length, 0)
  env.dispose()
}

console.log('PASS @ candidate per-section collapse, idempotent zero-write apply, same-value echo termination, circuit breaker, keyboard/hover rules and disposal')
