/** Structural checks for the domain consolidation of client and Host halves. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = fileURLToPath(new URL('..', import.meta.url))
const source = fs.readFileSync(path.join(dir, 'client.js'), 'utf8')

// Every feature is declared in the domain catalog and mounted in catalog order.
assert.ok(source.includes('const FEATURE_CATALOG = Object.freeze(['), 'client declares FEATURE_CATALOG')
assert.ok(source.includes('FEATURE_CATALOG.map(item => item.id)'), 'apply mounts by catalog order')
const ids = [...source.matchAll(/features\.push\(\['([^']+)', make_/g)].map(m => m[1])
assert.equal(ids.length, 17, 'seventeen features mounted')
for (const id of ids) {
  assert.ok(source.includes(`{ id: '${id}', domain:`), `catalog declares ${id}`)
}
const catalogOrder = [...source.matchAll(/\{ id: '([^']+)', domain:/g)].map(m => m[1])
assert.deepEqual(catalogOrder, ids, 'feature blocks follow catalog domain order')

// Settings classification: visibility toggles are grouped in the sidebar tab.
assert.ok(source.includes("label: () => '侧边栏与显隐'"), 'sidebar tab renamed to visibility')
assert.ok(source.includes("id: 'entry-menu',\n            tab: 'sidebar'"), 'entry-menu lives in sidebar tab')
assert.ok(!source.includes("id: 'entry-menu',\n            tab: 'general'"), 'entry-menu removed from general tab')

// Host half: shared helpers live in host-common.js, no duplicate json() definitions.
const common = fs.readFileSync(path.join(dir, 'host-common.js'), 'utf8')
for (const fn of ['json', 'errorOf', 'httpError']) {
  assert.ok(common.includes(`export function ${fn}(`), `host-common exports ${fn}`)
}
assert.ok(common.includes('export async function readJsonObject('), 'host-common exports readJsonObject')
assert.ok(common.includes('export function isSameOriginPost('), 'host-common exports isSameOriginPost')
const hostFiles = fs.readdirSync(dir).filter(name => /^host-.*\.js$/.test(name) && name !== 'host-common.js')
assert.equal(hostFiles.length, 17, 'sixteen host modules plus the archive tools toggle helper')
const indexSource = fs.readFileSync(path.join(dir, 'index.js'), 'utf8')
assert.equal((indexSource.match(/^  \['[a-z-]+', [a-zA-Z0-9]+\],$/gm) || []).length, 16, 'index still mounts sixteen host modules')
for (const name of hostFiles) {
  const content = fs.readFileSync(path.join(dir, name), 'utf8')
  assert.ok(content.includes("from './host-common.js'"), `${name} imports shared helpers`)
  assert.ok(!content.includes('function json(status, body)'), `${name} has no duplicate json()`)
}

console.log('PASS domain catalog, settings classification and host-common consolidation')
