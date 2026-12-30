import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebCrawler } from '../lib/crawler.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const c = new WebCrawler({ dataDir: path.join(root, 'data'), outputDir: path.join(root, 'output'), debugPort: 9377 })
try {
  const r1 = await c.crawl({ mode: 'incremental' })
  console.log('X CRAWL:', JSON.stringify({ ok: r1.ok, visited: r1.visitedInRun, added: r1.added, total: r1.totalInStore, downloadedImages: r1.downloadedImages, failedImages: r1.failedImages, seconds: r1.durationSeconds }))
} finally {
  await c.closeBrowser()
  c.browser.cdp?.close()
}
process.exit(0)
