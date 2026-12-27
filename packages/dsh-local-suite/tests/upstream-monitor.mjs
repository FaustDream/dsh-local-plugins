/** Tests for the upstream update monitor host module (关于和更新 tab data source). */
import assert from 'node:assert/strict'
import {
  UPSTREAM_SOURCES, ROUTE_PATH, REQUIRED_HEADER, compareSemver, checkSource, createUpstreamMonitor, apply,
} from '../host-upstream-monitor.js'

// ---- manifest ----
assert.equal(UPSTREAM_SOURCES.filter(s => s.kind === 'merged').length, 7, 'seven merged upstream plugins tracked')
assert.equal(UPSTREAM_SOURCES.filter(s => s.kind === 'reference').length, 2, 'two reference-only plugins tracked separately')
const am = UPSTREAM_SOURCES.find(s => s.id === 'dsh-archive-manager')
assert.equal(am.npm, '@michengai/dsh-archive-manager')
assert.equal(am.repo, 'MichengAI/dsh-archive-manager')
assert.equal(am.baselineVersion, '1.12.0', 'baseline follows the merged upstream version')
assert.equal(UPSTREAM_SOURCES.find(s => s.id === 'dsh-market-expand').npm, null, 'expand is GitHub-only')
assert.equal(UPSTREAM_SOURCES.find(s => s.id === 'dsh-market-expand').baselineVersion, '1.4.4')

// ---- semver ----
assert.equal(compareSemver('1.12.0', '1.10.3'), 1)
assert.equal(compareSemver('1.12.0', '1.12.0'), 0)
assert.equal(compareSemver('v1.10.3', '1.10.3'), 0)
assert.equal(compareSemver('2.0.6', '2.0.7'), -1)
assert.equal(compareSemver('10.0.0', '2.0.0'), 1)
assert.equal(compareSemver('1.0.0', '1.0.0-rc.1'), 1, 'release outranks prerelease')
assert.equal(compareSemver('1.0.0-rc.2', '1.0.0-rc.1'), 1)
assert.equal(compareSemver('1.0.0-rc.1', '1.0.0-beta.9'), 1)

const json = (obj, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => obj })
const AM_NPM = {
  'dist-tags': { latest: '1.12.0' },
}
const AM_TAGS = [{ name: 'v1.12.0' }, { name: 'v1.10.3' }, { name: 'not-a-version' }]
function fakeFetch(routes) {
  const calls = []
  const impl = async (url, init) => {
    calls.push(String(url))
    const key = Object.keys(routes).find(k => String(url).includes(k))
    if (!key) throw new Error('unexpected URL ' + url)
    const r = routes[key]
    if (r instanceof Error) throw r
    return typeof r === 'function' ? r(url, init) : r
  }
  impl.calls = calls
  return impl
}
const NOTE_FIELDS = ['updates', 'npmVersionsSince', 'recentReleases', 'compareUrl', 'latestPublishedAt']

// ---- checkSource: up to date at baseline, only version facts returned (tags only, no releases API) ----
{
  const f = fakeFetch({ 'registry.npmjs.org': json(AM_NPM), '/tags': json(AM_TAGS) })
  const r = await checkSource(am, f)
  assert.equal(r.hasUpdate, false)
  assert.equal(r.status, 'current')
  assert.equal(r.latestVersion, '1.12.0')
  assert.equal(r.repoUrl, 'https://github.com/MichengAI/dsh-archive-manager')
  assert.equal(r.error, null)
  for (const field of NOTE_FIELDS) assert.equal(field in r, false, `release details not carried: ${field}`)
  assert.equal(f.calls.some(u => u.includes('/releases')), false, 'GitHub releases (which carry release notes) are never requested')
  assert.equal(f.calls.some(u => u.includes('/tags?per_page=30')), true, 'versions come from tags only')
}

// ---- checkSource: newer upstream version is flagged ----
{
  const behind = { ...am, baselineVersion: '1.10.3' }
  const r = await checkSource(behind, fakeFetch({ 'registry.npmjs.org': json(AM_NPM), '/tags': json(AM_TAGS) }))
  assert.equal(r.hasUpdate, true)
  assert.equal(r.status, 'update')
  assert.equal(r.baselineVersion, '1.10.3')
  assert.equal(r.latestVersion, '1.12.0')
  for (const field of NOTE_FIELDS) assert.equal(field in r, false)
}

// ---- checkSource: npm newer, GitHub tags unavailable -> npm verdict still stands ----
{
  const behind = { ...am, baselineVersion: '1.10.3' }
  const r = await checkSource(behind, fakeFetch({
    'registry.npmjs.org': json(AM_NPM),
    'api.github.com': json({ message: 'API rate limit exceeded' }, 403),
  }))
  assert.equal(r.hasUpdate, true)
  assert.equal(r.status, 'update')
  assert.equal(r.latestVersion, '1.12.0')
  assert.equal(r.error, null, 'partial GitHub failure does not downgrade an npm verdict')
}

// ---- checkSource: GitHub-only source (no npm) uses highest valid tag ----
{
  const src = UPSTREAM_SOURCES.find(s => s.id === 'dsh-market-expand')
  const same = await checkSource(src, fakeFetch({ '/tags': json([{ name: 'v1.4.4' }, { name: 'latest' }]) }))
  assert.equal(same.latestVersion, '1.4.4')
  assert.equal(same.hasUpdate, false)
  assert.equal(same.status, 'current')
  const newer = await checkSource(src, fakeFetch({ '/tags': json([{ name: 'v1.5.0' }, { name: 'v1.4.4' }]) }))
  assert.equal(newer.latestVersion, '1.5.0')
  assert.equal(newer.hasUpdate, true)
  const none = await checkSource(src, fakeFetch({ '/tags': json([{ name: 'latest' }, { name: 'nightly' }]) }))
  assert.equal(none.status, 'error', 'non-version tags do not produce a verdict')
}

// ---- checkSource: all sources fail -> error item ----
{
  const src = UPSTREAM_SOURCES.find(s => s.id === 'dsh-archive-manager')
  const f = fakeFetch({ 'registry.npmjs.org': new Error('ENOTFOUND registry'), 'api.github.com': new Error('ECONNRESET github') })
  const r = await checkSource(src, f)
  assert.equal(r.status, 'error')
  assert.equal(r.hasUpdate, null)
  assert.ok(r.error.includes('npm') && r.error.includes('github tags'))
}

// ---- checkSource: reference source reports upstream latest without a baseline verdict ----
{
  const src = UPSTREAM_SOURCES.find(s => s.id === 'dsh-classic-coding')
  const f = fakeFetch({
    'registry.npmjs.org': json({ 'dist-tags': { latest: '3.1.0' } }),
    '/tags': json([{ name: 'v3.1.0' }]),
  })
  const r = await checkSource(src, f)
  assert.equal(r.status, 'reference')
  assert.equal(r.hasUpdate, null)
  assert.equal(r.latestVersion, '3.1.0')
}

const allUpToDateFetch = () => fakeFetch({
  'registry.npmjs.org': (url) => {
    if (url.includes('dsh-archive-manager')) return json(AM_NPM)
    if (url.includes('dsh-brief-sidebar')) return json({ 'dist-tags': { latest: '0.9.90' } })
    if (url.includes('billion-context')) return json({ 'dist-tags': { latest: '0.1.219' } })
    if (url.includes('dsh-prompt-rewriter')) return json({ 'dist-tags': { latest: '1.14.0' } })
    if (url.includes('dsh-rewind-plugin')) return json({ 'dist-tags': { latest: '0.29.0' } })
    if (url.includes('dsh-classic-coding')) return json({ 'dist-tags': { latest: '3.1.0' } })
    if (url.includes('dsh-codex-effort-slider')) return json({ 'dist-tags': { latest: '2.0.6' } })
    throw new Error('unexpected npm ' + url)
  },
  'api.github.com': (url) => {
    if (url.includes('MichengAI')) return json(AM_TAGS)
    if (url.includes('dsh-brief-sidebar')) return json([{ name: 'v0.9.90' }])
    if (url.includes('dsh-prompt-rewriter')) return json([{ name: 'v1.14.0' }])
    if (url.includes('SiriLee/dsh-rewind')) return json([{ name: 'v0.29.0' }])
    if (url.includes('ranxianglei/billion-context')) return json([{ name: 'v0.1.219' }])
    if (url.includes('dsh-market-expand')) return json([{ name: 'v1.4.4' }])
    if (url.includes('dock-editor')) return json([{ name: 'v2.0.0' }])
    if (url.includes('dsh-codex-effort-slider')) return json([{ name: 'v2.0.6' }])
    return json([{ name: 'v' + (url.includes('classic') ? '3.1.0' : '1.1.0') }])
  },
})

// ---- createUpstreamMonitor: aggregation, dedupe and dispose ----
{
  const f = allUpToDateFetch()
  const m = createUpstreamMonitor({ fetchImpl: f })
  assert.equal(m.status().phase, 'idle')
  const p1 = m.check()
  const p2 = m.check()
  assert.equal(p1, p2, 'concurrent check() calls share one in-flight pass')
  const s = await p1
  assert.equal(s.phase, 'succeeded')
  assert.equal(s.checking, false)
  assert.equal(s.items.length, 9)
  assert.equal(s.mergedCount, 7)
  assert.equal(s.updateCount, 0, 'all seven merged sources are at their merged baseline')
  assert.equal(s.items.find(i => i.id === 'dsh-archive-manager').status, 'current')
  assert.equal(s.items.find(i => i.id === 'dsh-market-expand').status, 'current')
  assert.equal(f.calls.length, 7 + 9, '7 npm lookups + 9 GitHub tag lookups = 16 requests')
  assert.equal(f.calls.some(u => u.includes('/releases')), false, 'no release-notes request in a full pass')
  m.dispose()
  await assert.rejects(() => m.check(), /disposed/)
}

// ---- createUpstreamMonitor: one source publishes a newer version -> updateCount 1 ----
{
  const f = allUpToDateFetch()
  const m = createUpstreamMonitor({ fetchImpl: async (url, init) => url.includes('dsh-archive-manager') && url.includes('registry.npmjs.org') ? json({ 'dist-tags': { latest: '1.13.0' } }) : f(url, init) })
  const s = await m.check()
  assert.equal(s.updateCount, 1)
  const item = s.items.find(i => i.id === 'dsh-archive-manager')
  assert.equal(item.hasUpdate, true)
  assert.equal(item.latestVersion, '1.13.0')
  assert.equal(item.status, 'update')
  m.dispose()
}

// ---- apply(): connection.fetch route, CSRF guard, background schedule cleanup ----
{
  const realFetch = globalThis.fetch
  globalThis.fetch = allUpToDateFetch()
  try {
    const cleanups = []
    const routes = []
    const ctx = {
      effect(fn, label) { const d = fn(); cleanups.push({ label, dispose: typeof d === 'function' ? d : () => {} }) },
      connection: { fetch: { register(def) { routes.push(def); return () => { def.__unregistered = true } } } },
    }
    apply(ctx)
    assert.equal(routes.length, 1)
    assert.equal(routes[0].path, ROUTE_PATH)
    assert.deepEqual(routes[0].methods, ['GET', 'POST'])
    assert.equal(routes[0].requestBody, 'buffered')
    const handler = routes[0].fetch

    const g = await handler(new Request('http://127.0.0.1:4547' + ROUTE_PATH, { method: 'GET' }))
    assert.equal(g.status, 200)
    const gBody = await g.json()
    assert.equal(gBody.phase, 'idle')
    assert.deepEqual(gBody.items, [])

    const noHeader = await handler(new Request('http://127.0.0.1:4547' + ROUTE_PATH, { method: 'POST', headers: { origin: 'http://127.0.0.1:4547', host: '127.0.0.1:4547' }, body: '{}' }))
    assert.equal(noHeader.status, 403, 'POST without custom header rejected')

    const crossSite = await handler(new Request('http://127.0.0.1:4547' + ROUTE_PATH, { method: 'POST', headers: { [REQUIRED_HEADER]: '1', origin: 'https://evil.example', host: '127.0.0.1:4547' }, body: '{}' }))
    assert.equal(crossSite.status, 403, 'cross-origin POST rejected')

    const ok = await handler(new Request('http://127.0.0.1:4547' + ROUTE_PATH, { method: 'POST', headers: { [REQUIRED_HEADER]: '1', origin: 'http://127.0.0.1:4547', host: '127.0.0.1:4547', 'content-type': 'application/json' }, body: '{}' }))
    assert.equal(ok.status, 200)
    const body = await ok.json()
    assert.equal(body.items.length, 9)
    assert.equal(body.updateCount, 0)
    assert.equal('updates' in body.items.find(i => i.id === 'dsh-archive-manager'), false, 'no release notes in route payload')

    const after = await (await handler(new Request('http://127.0.0.1:4547' + ROUTE_PATH, { method: 'GET' }))).json()
    assert.ok(after.checkedAt, 'GET returns cached check result after a check')

    const labels = cleanups.map(c => c.label)
    assert.ok(labels.includes('upstream-monitor: schedule') && labels.includes('upstream-monitor: route') && labels.includes('upstream-monitor: dispose'))
    for (const c of cleanups) c.dispose()
    assert.equal(routes[0].__unregistered, true, 'route unregistered on dispose')
  } finally {
    globalThis.fetch = realFetch
  }
}

console.log('PASS upstream monitor: version-only checks (npm dist-tags + GitHub tags), update flag, error paths, route guard and schedule cleanup')
