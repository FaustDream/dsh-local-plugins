/**
 * Property-style regression tests for every bug fixed in dsh-browser-hub.
 * Deterministic PRNG, no network, no DSH process required.
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { isSafeUrl, safeUrl, normalizeState, StateStore } from '../index.js'
import {
  MAIN_VIEW_PATCH_VERSION, MAIN_VIEW_UA, normalizeMainViewBounds,
  patchMainJs, patchPreload,
} from '../host/mainview-patch.mjs'

const tempHome = await mkdtemp(path.join(tmpdir(), 'browser-hub-property-'))
process.env.DSH_HOME = tempHome

let seed = 0x9e3779b9
const rnd = () => {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5
  return (seed >>> 0) / 0x100000000
}
const pick = values => values[Math.floor(rnd() * values.length)]
const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

// Regression: unsafe URLs used to reach Electron and produce ERR_INVALID_URL (-300).
const schemes = ['javascript:', 'file:', 'ftp:', 'data:', 'http:', 'https:', '']
const samples = Array.from({ length: 400 }, () => pick(schemes) + '//' + Math.floor(rnd() * 1e9) + '.example/x')
const unsafeAccepted = samples.filter(value => isSafeUrl(value) && !/^https?:\/\//i.test(value))
check('property: isSafeUrl accepts only http(s)', unsafeAccepted.length === 0, `${unsafeAccepted.length}/${samples.length}`)
check('property: safeUrl never returns unsafe URL', samples.every(value => {
  const out = safeUrl(value)
  return out === 'https://www.google.com/' || isSafeUrl(out)
}))

// Regression: normalizeState used to keep bad homepages and invalid bookmarks.
const malformed = Array.from({ length: 200 }, (_, i) => ({
  homepage: pick(samples),
  activeProfileId: pick(['main', 'alt', 'missing', '', null]),
  bookmarks: [
    { id: `b${i}`, title: 'x', url: pick(samples) },
    { id: '', title: 'bad-id', url: 'https://example.com/' },
  ],
}))
check('property: normalized homepage is always safe', malformed.every(raw => isSafeUrl(normalizeState(raw).homepage)))
check('property: active profile is always known', malformed.every(raw => {
  const state = normalizeState(raw)
  return state.profiles.some(p => p.id === state.activeProfileId)
}))
check('property: every normalized bookmark is safe', malformed.every(raw => normalizeState(raw).bookmarks.every(b => isSafeUrl(b.url) && b.id !== '')))

// Regression: 20 parallel writes used to lose 19 records.
const store = new StateStore()
await store.load()
const count = 60
await Promise.all(Array.from({ length: count }, (_, i) =>
  store.update(current => ({
    ...current,
    bookmarks: [...current.bookmarks, { id: `p${i}`, title: `p${i}`, url: `https://example.com/${i}`, profileId: 'main', createdAt: i }],
  }))))
const committed = await store.load()
const ids = new Set(committed.bookmarks.map(b => b.id))
check('property: N concurrent writes commit N unique records', Array.from({ length: count }, (_, i) => ids.has(`p${i}`)).every(Boolean), `${ids.size}`)
check('property: state file is valid JSON', (() => {
  // store.cache is authoritative after writes; file is checked by reading it back.
  return committed.version === 1 && Array.isArray(committed.bookmarks)
})())

// Regression: native view bounds must be finite, clamped and non-negative.
const boundValues = Array.from({ length: 400 }, () => ({
  x: pick([0, -1, 12.6, Number.NaN, Number.POSITIVE_INFINITY, 1e6, 500]),
  y: pick([0, -4, 33.4, Number.NEGATIVE_INFINITY, 1e6, 200]),
  width: pick([0, -1, 800.8, Number.NaN, 1e6, 1200]),
  height: pick([0, -9, 600.2, Number.NaN, 1e6, 900]),
}))
check('property: accepted bounds are finite and non-negative', boundValues.every(value => {
  const out = normalizeMainViewBounds(value)
  return out === undefined || (['x', 'y', 'width', 'height'].every(k => Number.isFinite(out[k]) && Math.abs(out[k]) <= 1e5)
    && out.width >= 0 && out.height >= 0)
}))

// Regression: every Google open used to show the "download Chrome" popup.
const client = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const mainFixture = `
const DESKTOP_IPC = {
\tbrowserOpenRequested: "dsh-desktop:browser-open-requested",
\tdirectoryPick: "dsh-desktop:directory-pick",
};
};
//#endregion
//#region ../../packages/util/values/lib/index.js
const values = 1;
\tconst browserGuests = new DesktopBrowserGuests(() => hostUrl);
\tlet injections = [];
\tipcMain.handle(DESKTOP_IPC.browserRelease, (event, lease) => {
\t\tassertProductSender(event);
\t\treturn browserGuests.release(event.sender, lease);
\t});
\tsession.defaultSession.webRequest.onBeforeSendHeaders({ urls: [] }, () => {});
`
const preloadFixture = `
const DESKTOP_IPC = {
\tbrowserOpenRequested: "dsh-desktop:browser-open-requested",
\tdirectoryPick: "dsh-desktop:directory-pick",
};
//#endregion
//#region lib/types/preload-browser.js
function createDesktopBrowserBridge() {
\treturn {
\t\tacquire: (workspace) => electron.ipcRenderer.invoke(DESKTOP_IPC.browserAcquire, workspace),
\t\trelease: (lease) => electron.ipcRenderer.invoke(DESKTOP_IPC.browserRelease, lease),
\t};
}
`
const patchedMain = patchMainJs(mainFixture)
const patchedPreload = patchPreload(preloadFixture)
check('regression: host sets Chrome UA before navigation', (() => {
  const uaAt = patchedMain.indexOf('setUserAgent(')
  const navAt = patchedMain.indexOf('loadURL(')
  return uaAt > -1 && navAt > -1 && uaAt < navAt && patchedMain.includes(MAIN_VIEW_UA)
})())
check('regression: patch upgrade is idempotent', patchMainJs(patchedMain) === patchedMain && patchPreload(patchedPreload) === patchedPreload)
check('regression: patch version is 1.1.0', MAIN_VIEW_PATCH_VERSION === '1.1.0')

// Regression: startup used to fetch state, then acquire, then navigate (slow).
check('regression: state read and lease acquire overlap', (() => {
  const stateAt = client.indexOf('const statePromise = getState()')
  const acquireAt = client.indexOf('await bridge.acquire(')
  return stateAt > -1 && acquireAt > -1 && stateAt < acquireAt
})())
check('regression: bounds are installed before first navigation', (() => {
  const boundsAt = client.indexOf('disposeBounds = installBounds(')
  const navAt = client.indexOf('go(initial, true)')
  return boundsAt > -1 && navAt > -1 && boundsAt < navAt
})())

// Regression: no DOM webview / right-sidebar delegation remains.
check('regression: no DOM webview carrier', !client.includes("createElement('webview')"))
check('regression: no rightbar delegation', !/openTabIn|toggleFullscreen|selectPanel\(null\)/.test(client))

await rm(tempHome, { recursive: true, force: true })
console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
