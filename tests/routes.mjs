/**
 * Route and concurrency tests for dsh-browser-hub.
 *
 *   node tests/routes.mjs [base]
 *
 * Defaults to the local Web host. Requires the plugin to be enabled.
 */
const probe = async port => {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/dsh-browser-hub/state`, { signal: AbortSignal.timeout(800) })
    return r.ok
  } catch { return false }
}
let origin = process.argv[2] ?? process.env.DSH_BASE
if (!origin) {
  for (const port of [8017, 5074, 14676, 6336, 1444]) { if (await probe(port)) { origin = `http://127.0.0.1:${port}`; break } }
}
if (origin === undefined) {
  console.log('SKIP route tests — no local DSH host responded')
  process.exit(0)
}
const base = origin + '/dsh-browser-hub'

const post = async payload => {
  const response = await fetch(`${base}/action`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  })
  return [response.status, await response.json().catch(() => ({}))]
}
const getState = () => fetch(`${base}/state`).then(r => r.json())

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

let status, body

;[status] = await post({ action: 'add-bookmark', title: 'x', url: 'javascript:alert(1)' })
check('reject javascript: URL', status === 400, String(status))
;[status] = await post({ action: 'add-bookmark', title: 'x', url: 'file:///C:/Windows/win.ini' })
check('reject file: URL', status === 400, String(status))
;[status] = await post({ action: 'add-bookmark', title: '', url: 'https://x.com' })
check('reject empty title', status === 400, String(status))
;[status] = await post({ action: 'add-bookmark', title: 't', url: 'ftp://x' })
check('reject non-http scheme', status === 400, String(status))
;[status] = await post({ action: 'activate' })
check('activate without profileId', status === 400, String(status))
;[status, body] = await post({ action: 'activate', profileId: 'no-such-profile' })
check('unknown profile leaves active unchanged', status === 200 && body.state.activeProfileId !== 'no-such-profile')
;[status] = await post({ action: 'bogus' })
check('reject unknown action', status === 400, String(status))

const badJson = await fetch(`${base}/action`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad json',
})
check('reject malformed JSON', badJson.status === 400, String(badJson.status))

const oversized = await fetch(`${base}/action`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ action: 'x'.repeat(70000) }),
})
check('reject oversized body', oversized.status === 400, String(oversized.status))

// Concurrent writers must not lose each other's records.
const urls = Array.from({ length: 20 }, (_, i) => `https://example.com/concurrency/${i}`)
const started = performance.now()
await Promise.all(urls.map(url => post({ action: 'add-bookmark', title: `c${url.slice(-1)}`, url })))
const writeMs = performance.now() - started
const afterWrites = await getState()
const landed = urls.filter(url => afterWrites.state.bookmarks.some(b => b.url === url)).length
check('20 parallel writes all persisted', landed === 20, `${landed}/20 in ${writeMs.toFixed(0)}ms`)

for (const bookmark of afterWrites.state.bookmarks.filter(b => b.url.includes('/concurrency/'))) {
  await post({ action: 'remove-bookmark', id: bookmark.id })
}
const afterCleanup = await getState()
check('cleanup removed test bookmarks', !afterCleanup.state.bookmarks.some(b => b.url.includes('/concurrency/')))

// Homepage setting
const [badHomeStatus] = await post({ action: 'set-homepage', url: 'javascript:alert(1)' })
check('reject non-http homepage — 400', badHomeStatus === 400, String(badHomeStatus))
const [homeStatus, homeBody] = await post({ action: 'set-homepage', url: 'https://example.com/' })
check('set homepage', homeStatus === 200 && homeBody?.state?.homepage === 'https://example.com/', JSON.stringify(homeBody?.state?.homepage))
const [resetStatus, resetBody] = await post({ action: 'reset-homepage' })
check('reset homepage to Google', resetStatus === 200 && resetBody?.state?.homepage === 'https://www.google.com/', JSON.stringify(resetBody?.state?.homepage))

// Latency
const reads = []
for (let i = 0; i < 30; i += 1) {
  const t0 = performance.now()
  await fetch(`${base}/state`)
  reads.push(performance.now() - t0)
}
reads.sort((a, b) => a - b)
results.push(`PERF state x30  p50=${reads[15].toFixed(2)}ms  p95=${reads[28].toFixed(2)}ms  max=${reads[29].toFixed(2)}ms`)

const writes = []
for (let i = 0; i < 10; i += 1) {
  const t0 = performance.now()
  await post({ action: 'activate', profileId: 'main' })
  writes.push(performance.now() - t0)
}
writes.sort((a, b) => a - b)
results.push(`PERF write x10  p50=${writes[5].toFixed(2)}ms  max=${writes[9].toFixed(2)}ms`)

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
