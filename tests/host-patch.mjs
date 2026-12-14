import { readFileSync } from 'node:fs'
import { patchMainJs, patchPreload, MAIN_VIEW_PATCH_VERSION } from '../host/mainview-patch.mjs'

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

const fixture = text => text.replace(/\r\n/g, '\n')

const main = fixture(`
const DESKTOP_IPC = {
\tbrowserOpenRequested: "dsh-desktop:browser-open-requested",
\tdirectoryPick: "dsh-desktop:directory-pick",
};
class BrowserGuests {}
};
//#endregion
//#region ../../packages/util/values/lib/index.js
const values = 1;
\tconst browserGuests = new DesktopBrowserGuests(() => hostUrl);
\tlet injections = [];
const browserSession = session.fromPartition('x');
\tipcMain.handle(DESKTOP_IPC.browserRelease, (event, lease) => {
\t\tassertProductSender(event);
\t\treturn browserGuests.release(event.sender, lease);
\t});
\tsession.defaultSession.webRequest.onBeforeSendHeaders({ urls: [] }, () => {});
`)

const preload = fixture(`
const DESKTOP_IPC = {
\tbrowserOpenRequested: "dsh-desktop:browser-open-requested",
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
`)

const patchedMain = patchMainJs(main)
const patchedPreload = patchPreload(preload)

check('patch version', MAIN_VIEW_PATCH_VERSION === '1.1.0')
check('main adds IPC constants', patchedMain.includes('mainViewAcquire: "dsh-desktop:main-view-acquire"'))
check('main adds view class', patchedMain.includes('var DesktopMainBrowserViews = class'))
check('main instantiates views', patchedMain.includes('new DesktopMainBrowserViews'))
check('main adds handlers', patchedMain.includes('ipcMain.handle(DESKTOP_IPC.mainViewBounds'))
check('main is idempotent', patchMainJs(patchedMain) === patchedMain)
check('main injects Chrome UA before navigation', (() => {
  const ua = patchedMain.indexOf('setUserAgent("Mozilla/5.0')
  const nav = patchedMain.indexOf('loadURL(')
  return ua > -1 && nav > -1 && ua < nav
})())
check('preload adds IPC constants', patchedPreload.includes('mainViewAcquire: "dsh-desktop:main-view-acquire"'))
check('preload adds bridge helper', patchedPreload.includes('function createDesktopMainViewsBridge()'))
check('preload exposes mainViews', patchedPreload.includes('mainViews: createDesktopMainViewsBridge()'))
check('preload is idempotent', patchPreload(patchedPreload) === patchedPreload)

const actual = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
check('client probes host API', actual.includes('dshDesktop?.browser?.mainViews'))
check('client sends bounds', actual.includes('bridge.setBounds(lease, bounds)'))
check('client releases on unmount', actual.includes('void bridge.release(held).catch(() => {})'))

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
