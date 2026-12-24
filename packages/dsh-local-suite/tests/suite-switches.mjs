/** Functional test for the 通用 tab master switches (default on, immediate gating). */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const dir = fileURLToPath(new URL('..', import.meta.url))
const source = fs.readFileSync(path.join(dir, 'client.js'), 'utf8')

const createElement = (type, props, ...children) => ({
  type,
  props: { ...(props ?? {}), children: children.flat() },
  children: children.flat(),
})
const hooks = new Map()
let index = 0
const reset = () => { hooks.clear(); index = 0 }
const useState = (initial) => {
  const i = index++
  if (!(i in hooks)) hooks.set(i, typeof initial === 'function' ? initial() : initial)
  return [hooks.get(i), (v) => hooks.set(i, typeof v === 'function' ? v(hooks.get(i)) : v)]
}
const useRef = (v) => {
  const i = index++
  if (!(i in hooks)) hooks.set(i, { current: v })
  return hooks.get(i)
}
const useEffect = () => {}
const useLayoutEffect = () => {}
const useSyncExternalStore = (subscribe, get) => {
  const i = index++
  if (!hooks.has(i)) {
    const box = { value: get(), unsub: subscribe(() => { box.value = get() }) }
    hooks.set(i, box)
  }
  return hooks.get(i).value
}
const React = {
  createElement, useState, useRef, useEffect, useLayoutEffect, useSyncExternalStore,
  Component: class { constructor(props) { this.props = props } },
}
const storage = new Map()
const localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) }
const sandbox = {
  localStorage,
  window: { localStorage, __ModuleLoader__: { load: (m) => { sandbox.loaded = m } } },
  console,
}
vm.createContext(sandbox)
vm.runInContext(source, sandbox, { filename: 'client.js' })

const collect = (node, out = []) => {
  if (Array.isArray(node)) { for (const item of node) collect(item, out); return out }
  if (!node || typeof node !== 'object') return out
  if (typeof node.type === 'function') {
    if (node.type.name === 'SuiteSwitch') { out.push(node); return out }
    if (node.type.prototype && typeof node.type.prototype.render === 'function') {
      const inst = new node.type(node.props)
      inst.setState = () => {}
      return collect(inst.render(), out)
    }
    return collect(node.type(node.props), out)
  }
  out.push(node)
  for (const child of node.children ?? []) collect(child, out)
  return out
}

const disposed = []
const mounted = []
let renderer = null
const api = sandbox.loaded.factory(() => React)
api.apply({
  effect() {},
  plugin(plugin) {
    const entry = { plugin, dispose() { disposed.push(plugin) } }
    mounted.push(entry)
    if (plugin.apply.toString().includes('integrated-settings: general tab')) {
      plugin.apply({
        effect(fn) { fn() },
        slots: {
          inject(name, cb) { cb() },
          register(opts, render) { if (opts.key === 'dsh-local-suite') renderer = render; return () => {} },
        },
      })
    }
    return entry
  },
})
assert.equal(mounted.length, 9, 'nine child plugins mounted by default')
assert.ok(renderer, 'integrated settings slot registered')

reset()
const checkboxes = collect(renderer()).filter(n => n.type?.name === 'SuiteSwitch' && n.props?.switchKey)
assert.equal(checkboxes.length, 6, 'six small features have switches')
assert.ok(checkboxes.every(c => c.props.checked === true), 'all switches default on')
assert.deepEqual(checkboxes.map(c => c.props.switchKey), [
  'visibility', 'conversationTabs', 'folderChat', 'workspaceArchives', 'fileEditor', 'skills',
])

// Turning off visibility disposes both visibility child plugins immediately.
const visibility = checkboxes.find(c => c.props.switchKey === 'visibility')
visibility.props.onChange(false)
await Promise.resolve()
assert.ok(disposed.some(p => p.apply.toString().includes('sidebar-tidy')), 'sidebar-tidy disposed')
assert.ok(disposed.some(p => p.apply.toString().includes('entry-menu')), 'entry-menu disposed')
assert.equal(JSON.parse(storage.get('dsh-local-suite:features:v1')).visibility, false, 'switch persisted')
console.log('PASS 通用 master switches default on and gate child plugins')
