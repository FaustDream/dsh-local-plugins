/**
 * 会话标签页功能测试：槽位排序与互斥生效范围（当前会话 / 全局）。
 * 拆分后由 test-kit 两阶段加载主包核心与 sidebar 子包，使用轻量 React / 槽位桩驱动。
 *
 * 轻量 React 桩把组件树渲染成普通对象并同步触发事件回调，无需浏览器 DOM。
 */
import assert from 'node:assert/strict'
import { loadCore, loadFeatureMounted } from '../../dsh-local-suite/tests/test-kit.mjs'

// Minimal React stand-in: render trees to plain objects, invoke event handlers
// synchronously. Effects are skipped (overlay focus/keyboard plumbing only).
function createElement(type, props, ...children) {
  return { type, props: props ?? {}, children: children.flat() }
}
let hookSlot = 0
const hookStore = new Map()
function getHooks(key) {
  if (!hookStore.has(key)) hookStore.set(key, { values: [], index: 0 })
  return hookStore.get(key)
}
function resetHooks() { hookStore.clear() }
function useState(initial) {
  const store = getHooks('overlay')
  const index = store.index++
  if (!(index in store.values)) store.values[index] = typeof initial === 'function' ? initial() : initial
  const set = (next) => {
    store.values[index] = typeof next === 'function' ? next(store.values[index]) : next
  }
  return [store.values[index], set]
}
function useRef(value) {
  const store = getHooks('overlay')
  const index = store.index++
  if (!(index in store.values)) store.values[index] = { current: value }
  return store.values[index]
}
function useEffect() {}
function useLayoutEffect() {}
function useSyncExternalStore(subscribe, getSnapshot) {
  const store = getHooks('overlay')
  const index = store.index++
  if (!store.values[index]) {
    const box = { value: getSnapshot(), unsub: null }
    box.unsub = subscribe(() => { box.value = getSnapshot() })
    store.values[index] = box
  }
  return store.values[index].value
}
const React = { createElement, useState, useRef, useEffect, useLayoutEffect, useSyncExternalStore, Component: class {} }

// Slot registry mirroring DSH's list-slot sort by (priority, order).
const listeners = new Map()
const entries = []
const slots = {
  entries(name) {
    return entries.filter(e => e.options.name === name).sort((a, b) =>
      ((a.options.priority ?? 0) - (b.options.priority ?? 0))
      || ((a.options.order ?? 0) - (b.options.order ?? 0)))
  },
  subscribe(name, listener) {
    if (!listeners.has(name)) listeners.set(name, new Set())
    listeners.get(name).add(listener)
    return () => listeners.get(name)?.delete(listener)
  },
  inject(name, factory) { return factory() },
  register(options, component = () => null) {
    const entry = { options, component }
    entries.push(entry)
    for (const listener of listeners.get(options.name) ?? []) listener()
    return () => {
      const index = entries.indexOf(entry)
      if (index >= 0) entries.splice(index, 1)
      for (const listener of listeners.get(options.name) ?? []) listener()
    }
  },
}
function addView(id, label, order) {
  entries.push({ options: { name: 'conversation.view', id, label, order }, component: () => null })
}
addView('chat', '对话', 0)
addView('trajectory', '轨迹', 10)
addView('context', '上下文', 20)
addView('usage', '用量', 30)
addView('team', '编队', 40)

const storage = new Map()
const localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
}
const localeDictionaries = {}
const plugins = []
const disposers = []
const ctx = {
  slots,
  locale: {
    register(ns, dict) { localeDictionaries[ns] = { ...(dict.zh ?? dict) }; return () => { delete localeDictionaries[ns] } },
    bind(ns) {
      return (key, params) => {
        let text = localeDictionaries[ns]?.[key] ?? key
        if (params) for (const [k, v] of Object.entries(params)) text = text.replaceAll(`{${k}}`, String(v))
        return text
      }
    },
  },
  conversation: {},
  plugin(plugin) { plugins.push(plugin); return plugin },
  effect(callback) { const dispose = callback(); if (typeof dispose === 'function') disposers.push(dispose) },
  sessions: {
    list: {
      getSnapshot: () => ({
        byId: {
          'session-a': { retainedBy: { mainView: 1 } },
          'session-b': { retainedBy: {} },
        },
      }),
    },
  },
}
globalThis.localStorage = localStorage
globalThis.document = {
  querySelector: () => null,
  createElement: () => ({ dataset: {}, remove() {} }),
  head: { appendChild() {} },
}
const { hub } = loadCore()
globalThis.window.localStorage = localStorage
const { loaded, source, mounted } = loadFeatureMounted('dsh-local-suite-sidebar', hub)
assert.equal(loaded.id, 'dsh-local-suite-sidebar', 'feature bundle keeps its own module id')
assert.ok(source.includes('local-suite.conversation-tabs.manage'), 'conversation-tabs lives in the sidebar bundle')
const isChatFeature = plugin => typeof plugin?.apply === 'function'
  && JSON.stringify(plugin.inject ?? []) === JSON.stringify(['slots', 'locale', 'conversation', 'sessions', 'uiConversation'])
assert.ok(mounted.some(isChatFeature), 'conversation-tabs feature mounted')
globalThis.window.localStorage = localStorage
const api = loaded.factory(id => (id === 'dsh-local-suite-hub' ? hub : (id === 'react' ? React : undefined)))
const mountedWithReact = []
api.apply({
  plugin(plugin) { mountedWithReact.push(plugin); return plugin },
  effect(callback) { const dispose = callback(); if (typeof dispose === 'function') disposers.push(dispose) },
})
const chatFeature = mountedWithReact.find(isChatFeature)
assert.ok(chatFeature, 'conversation-tabs feature found with React stub')
chatFeature.apply(ctx)

const order = () => slots.entries('conversation.view').map(e => e.options.id)
const findNode = (tree, predicate) => {
  if (tree === null || typeof tree !== 'object') return null
  if (predicate(tree)) return tree
  for (const child of tree.children ?? []) {
    const found = findNode(child, predicate)
    if (found) return found
  }
  return null
}
const overlayRender = () => {
  resetHooks()
  const overlay = slots.entries('shell.overlay').find(e => e.options.id === 'local-suite.conversation-tabs.manager')
  let element = overlay.component()
  while (typeof element.type === 'function') element = element.type(element.props)
  return element
}
const overlayRerender = () => {
  getHooks('overlay').index = 0
  const overlay = slots.entries('shell.overlay').find(e => e.options.id === 'local-suite.conversation-tabs.manager')
  let element = overlay.component()
  while (typeof element.type === 'function') element = element.type(element.props)
  return element
}

assert.deepEqual(order(), ['chat', 'trajectory', 'context', 'usage', 'team'], 'initial native order')
const manageEntry = slots.entries('conversation.session.header.views.actions')
  .find(e => e.options.id === 'local-suite.conversation-tabs.manage')
const manageElement = manageEntry.component()
findNode(manageElement.type(manageElement.props), n => typeof n.props?.onClick === 'function').props.onClick({ stopPropagation() {} })
let tree = overlayRender()
assert.ok(findNode(tree, n => n.props?.['data-tabs-scope'] === 'global' && n.props?.['aria-pressed'] === true), 'global scope active by default')
assert.ok(findNode(tree, n => n.props?.['data-tabs-move'] === 'up' && n.props?.['data-tabs-id'] === 'trajectory'), 'move-up control exists')
assert.ok(findNode(tree, n => n.props?.['data-tabs-move'] === 'down' && n.props?.['data-tabs-id'] === 'trajectory'), 'move-down control exists')

// Global scope: move trajectory down one slot.
findNode(tree, n => n.props?.['data-tabs-move'] === 'down' && n.props?.['data-tabs-id'] === 'trajectory').props.onClick()
assert.deepEqual(order(), ['chat', 'context', 'trajectory', 'usage', 'team'], 'global order updated by slot order patch')
assert.equal(JSON.parse(storage.get('dsh-conversation-tabs:v1')).scope, 'global')

// Switch to current-session scope: global order is inactive, native order returns.
tree = overlayRender()
findNode(tree, n => n.props?.['data-tabs-scope'] === 'current').props.onClick()
assert.deepEqual(order(), ['chat', 'trajectory', 'context', 'usage', 'team'], 'current scope has its own order')
assert.equal(JSON.parse(storage.get('dsh-conversation-tabs:v1')).scope, 'current')
findNode(overlayRender(), n => n.props?.['data-tabs-move'] === 'up' && n.props?.['data-tabs-id'] === 'usage').props.onClick()
assert.deepEqual(order(), ['chat', 'trajectory', 'usage', 'context', 'team'], 'current-session order applied')

// Switch back to global: exactly one scope takes effect at a time.
findNode(overlayRender(), n => n.props?.['data-tabs-scope'] === 'global').props.onClick()
assert.deepEqual(order(), ['chat', 'context', 'trajectory', 'usage', 'team'], 'global order restored, current inactive')

// Reset active scope restores native order and labels.
findNode(overlayRender(), n => n.props?.title && n.props?.onClick && n.type === 'button' && n.props?.title.includes('清除')).props.onClick()
assert.deepEqual(order(), ['chat', 'trajectory', 'context', 'usage', 'team'], 'reset restored native order')

// Pointer drag reorder inside the manager overlay (HTML5 DnD is unreliable in
// Electron modal overlays, so the grip/row uses pointer events).
const dragTree = overlayRender()
const rowTree = (id) => findNode(dragTree, n => n.props?.['data-tabs-row'] === id)
const usageRow = rowTree('usage')
const teamRow = rowTree('team')
usageRow.style = {}
teamRow.style = {}
usageRow.getBoundingClientRect = () => ({ top: 0, height: 40 })
teamRow.getBoundingClientRect = () => ({ top: 200, height: 40 })
assert.ok(usageRow?.props?.onPointerDown, 'row starts a pointer drag')
const docListeners = new Map()
const rows = new Map([['usage', usageRow], ['team', teamRow]])
globalThis.document = {
  addEventListener(type, fn) { docListeners.set(type, fn) },
  removeEventListener(type) { docListeners.delete(type) },
  elementFromPoint() { return { closest: () => ({ getAttribute: () => 'team', getBoundingClientRect: () => ({ top: 200, height: 40 }), style: {} }) } },
  querySelectorAll() { return [...rows.values()] },
}
usageRow.props.onPointerDown({
  button: 0, clientY: 100,
  target: { closest: () => null },
  preventDefault() {},
})
assert.ok(docListeners.has('pointermove'), 'pointermove listener installed')
docListeners.get('pointermove')({ clientX: 10, clientY: 230 })
const liveTree = overlayRerender() // React would re-render here, refreshing dragRef.current
const draggedRow = findNode(liveTree, n => n.props?.['data-tabs-dragging'] === 'true')
assert.equal(draggedRow?.props?.style?.animation, undefined, 'no harsh pulse animation')
assert.equal(draggedRow.props.style.boxShadow, 'var(--dsw-elevation-prominent)', 'dragged row lifts with theme elevation')
docListeners.get('pointerup')({ clientX: 10, clientY: 230 })
assert.ok(!docListeners.has('pointermove'), 'pointer listeners cleaned up')
assert.equal(order()[order().length - 1], 'usage', 'drag moved the tab to the end')

// Disposing the feature restores native order and labels.
for (const dispose of disposers.splice(0)) dispose()
assert.deepEqual(order(), ['chat', 'trajectory', 'context', 'usage', 'team'], 'dispose restored native order')
assert.deepEqual(slots.entries('conversation.view').map(e => e.options.label), ['对话', '轨迹', '上下文', '用量', '编队'], 'dispose restored native labels')

console.log('PASS conversation-tabs ordering and mutually exclusive scopes')
