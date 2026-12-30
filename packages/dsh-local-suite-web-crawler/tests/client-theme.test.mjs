import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const client = fs.readFileSync(path.resolve(here, '../client.js'), 'utf8')
const cssSrc = client.slice(client.indexOf('const CSS = [') + 13, client.indexOf("].join('')"))
const css = eval('[' + cssSrc + ']').join('\n')

const rule = (selector) => {
  const lines = css.split('\n')
  const line = lines.find(l => l.startsWith(selector + '{'))
    || lines.find(l => l.startsWith(selector + ',') || l.includes(',' + selector + '{') || l.includes(',' + selector + ','))
  assert.ok(line, `missing CSS rule: ${selector}`)
  return line
}

// Glass themes set --dsw-alias-bg-base to transparent: root and head must use opaque surface tokens.
assert.ok(rule('.wc-root').includes('background:var(--wc-bg)'), 'root uses opaque surface background')
assert.ok(rule('.wc-head').includes('background:var(--wc-bg)'), 'sticky head must be opaque')
assert.ok(!rule('.wc-head').includes('linear-gradient'), 'head must not composite transparent gradients')
assert.ok(rule('body[data-ds-dark-theme] .wc-root').includes('--wc-bg:#'), 'dark theme uses explicit opaque hex surface')

// Primary button pairs an explicit background with an explicit high-contrast foreground in both themes.
assert.ok(rule('.wc-btnPrimary').includes('background:#1d4ed8') && rule('.wc-btnPrimary').includes('color:#ffffff'))
assert.ok(rule('body[data-ds-dark-theme] .wc-btnPrimary').includes('background:#e8eaef') && rule('body[data-ds-dark-theme] .wc-btnPrimary').includes('color:#1f2328'))
// Generic hover must not replace the primary button's light fill with a dark surface token.
assert.ok(rule('.wc-btn:not(.wc-btnPrimary):hover:not(:disabled)').includes('var(--wc-surface-hover)'))
assert.ok(rule('.wc-btnPrimary:hover:not(:disabled)').includes('background:#1d4ed8'))
assert.ok(rule('body[data-ds-dark-theme] .wc-btnPrimary:hover:not(:disabled)').includes('background:#f3f4f6') && rule('body[data-ds-dark-theme] .wc-btnPrimary:hover:not(:disabled)').includes('color:#1f2328'))
assert.ok(rule('.wc-avatar').includes('color:var(--dsw-alias-label-primary)'))
assert.ok(rule('body[data-ds-dark-theme] .wc-syncHint').includes('#f59e0b'))
assert.ok(rule('.wc-search::placeholder').includes('var(--dsw-alias-label-secondary)'))

// Sync hint must be a child element, never concatenated into a string ("[object Object]").
assert.ok(!/t\('counts'\)\s*\+/.test(client), 'syncHint element must not be string-concatenated')

console.log('client-theme.test.mjs: ALL PASSED')
