import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { WebCrawler } from '../lib/crawler.mjs'
import { saveSiteItems } from '../lib/sites.mjs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wc-sync-test-'))
const c = new WebCrawler({ dataDir: tmp, outputDir: path.join(tmp, 'output'), debugPort: 9999 })
c.imageDownloader.download = async (url) => ({ localPath: path.join(tmp, 'img-' + Buffer.from(url).toString('hex').slice(0, 6) + '.jpg') })

const mk = (id, title, img = '') => ({
  id: 'github_' + id, url: 'https://github.com/' + id, fullName: id,
  handle: id, displayName: id.split('/')[0], datetime: '2026-01-01 10:00',
  text: title, metrics: '', images: [], imageCandidates: img ? [img] : [], imageFiles: [], imageDetails: [],
})

const r1 = await saveSiteItems(c, 'github', [mk('a/1', 'one', 'https://x.com/1.jpg'), mk('b/2', 'two')], 'test', { reconcile: true, remoteCount: 2 })
assert.equal(r1.totalInStore, 2)
assert.equal(r1.remoteCount, 2)
assert.equal(r1.downloadedImages, 1)

// Second run without image candidate for a/1 must keep its downloaded image and not re-download
const r2 = await saveSiteItems(c, 'github', [mk('b/2', 'two-updated'), mk('c/3', 'three')], 'test', { reconcile: true, remoteCount: 2 })
assert.equal(r2.reconciled, true)
assert.equal(r2.removed, 1) // a/1 unstarred remotely -> pruned
assert.equal(r2.added, 1) // c/3 newly starred -> added
assert.equal(r2.totalInStore, 2)

const s = c.getStore().tabs.github
assert.deepEqual(s.feedOrder, ['github_b/2', 'github_c/3'])
assert.ok(!s.items['github_a/1'])

// Non-reconcile merge keeps unvisited local items
const r3 = await saveSiteItems(c, 'github', [mk('d/4', 'four')], 'test', { reconcile: false })
assert.equal(r3.reconciled, false)
assert.equal(r3.removed, 0)
assert.equal(r3.totalInStore, 3)
assert.ok(c.getStore().tabs.github.items['github_b/2'])

// Empty reconcile when explicitly confirmed empties the mirror
const r4 = await saveSiteItems(c, 'github', [], 'test', { reconcile: true, remoteCount: 0 })
assert.equal(r4.totalInStore, 0)
assert.equal(r4.removed, 3)

fs.rmSync(tmp, { recursive: true, force: true })
console.log('sync.test.mjs: ALL PASSED')
