export const MAIN_VIEW_PATCH_VERSION = '1.1.0'

const MAIN_IPC_ANCHOR = '\tbrowserOpenRequested: "dsh-desktop:browser-open-requested",\n\tdirectoryPick: "dsh-desktop:directory-pick",'
const MAIN_IPC_INSERT = '\tbrowserOpenRequested: "dsh-desktop:browser-open-requested",\n\tmainViewAcquire: "dsh-desktop:main-view-acquire",\n\tmainViewNavigate: "dsh-desktop:main-view-navigate",\n\tmainViewBounds: "dsh-desktop:main-view-bounds",\n\tmainViewRelease: "dsh-desktop:main-view-release",\n\tmainViewOpenRequested: "dsh-desktop:main-view-open-requested",\n\tdirectoryPick: "dsh-desktop:directory-pick",'

const MAIN_UA_MARKER = 'dsh-main-view-ua-v1';
const MAIN_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';

export function normalizeMainViewBounds(value) {
  if (typeof value !== 'object' || value === null) return undefined
  const bounds = {}
  for (const key of ['x', 'y', 'width', 'height']) {
    const number = value[key]
    if (typeof number !== 'number' || !Number.isFinite(number) || Math.abs(number) > 1e5) return undefined
    bounds[key] = Math.round(number)
  }
  if (bounds.width < 0 || bounds.height < 0) return undefined
  return bounds
}

export const MAIN_VIEW_UA = MAIN_UA

const MAIN_CLASS_ANCHOR = '};\n//#endregion\n//#region ../../packages/util/values/lib/index.js'

const MAIN_CLASS = `
//#region lib/types/main-browser.js
/** Validate renderer-supplied view rectangles without exposing window objects. */
function desktopMainBrowserBounds(value) {
\tif (typeof value !== "object" || value === null) throw new Error("desktop browser: invalid view bounds");
\tconst bounds = {};
\tfor (const key of ["x", "y", "width", "height"]) {
\t\tconst number = value[key];
\t\tif (typeof number !== "number" || !Number.isFinite(number) || Math.abs(number) > 1e5) throw new Error("desktop browser: invalid view bounds");
\t\tbounds[key] = Math.round(number);
\t}
\tif (bounds.width < 0 || bounds.height < 0) throw new Error("desktop browser: invalid view bounds");
\treturn bounds;
}
/** Main-owned views leased to the authenticated primary DSH renderer. */
var DesktopMainBrowserViews = class {
\tleases = /* @__PURE__ */ new Map();
\tconfigured = /* @__PURE__ */ new Set();
\tconstructor(allowedNavigation, configureSession) {
\t\tthis.allowedNavigation = allowedNavigation;
\t\tthis.configureSession = configureSession;
\t}
\tacquire(owner, workspace) {
\t\tif (owner.isDestroyed()) throw new Error("desktop browser: owner is closed");
\t\tif (typeof workspace !== "string" || workspace.length === 0 || workspace.length > 4096) throw new Error("desktop browser: a workspace storage identity is required");
\t\tconst storage = createHash("sha256").update(JSON.stringify([app.getPath("userData"), workspace])).digest("hex");
\t\tconst partition = \`persist:dsh-main-browser-\${storage}\`;
\t\tconst browserSession = session.fromPartition(partition);
\t\tif (!this.configured.has(partition)) {
\t\t\tthis.configureSession(browserSession);
\t\t\tthis.configured.add(partition);
\t\t}
\t\tconst view = new WebContentsView({ webPreferences: {
\t\t\tsession: browserSession,
\t\t\tsandbox: true,
\t\t\tcontextIsolation: true,
\t\t\tnodeIntegration: false,
\t\t\tnodeIntegrationInWorker: false,
\t\t\tnodeIntegrationInSubFrames: false,
\t\t\twebSecurity: true,
\t\t\twebviewTag: false,
\t\t\tallowRunningInsecureContent: false,
\t\t\tplugins: false,
\t\t\tdisableDialogs: true,
\t\t\tdevTools: !app.isPackaged
\t\t} });
\t\tconst lease = randomUUID();
\t\tconst ownerContents = owner.webContents;
\t\tconst entry = { owner: ownerContents, window: owner, view, released: false, detach: () => {} };
\t\tview.setBackgroundColor("#00000000");
\t\t/* dsh-main-view-ua-v1: present a normal Chrome identity before first navigation. */
\t\tview.webContents.setUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36");
\t\tview.setBounds({ x: 0, y: 0, width: 0, height: 0 });
\t\towner.contentView.addChildView(view);
\t\tview.webContents.setWindowOpenHandler(({ url, postBody }) => {
\t\t\tconst current = this.leases.get(lease);
\t\t\tif (current === entry && !entry.released && postBody === void 0 && this.allowedNavigation(url)) {
\t\t\t\townerContents.send(DESKTOP_IPC.mainViewOpenRequested, { lease, url: new URL(url).href });
\t\t\t}
\t\t\treturn { action: "deny" };
\t\t});
\t\tview.webContents.on("will-frame-navigate", (event) => {
\t\t\tif (event.isMainFrame && !this.allowedNavigation(event.url)) event.preventDefault();
\t\t});
\t\tview.webContents.on("will-redirect", (event, url, _inPlace, mainFrame) => {
\t\t\tif (mainFrame && !this.allowedNavigation(url)) event.preventDefault();
\t\t});
\t\tview.webContents.on("will-attach-webview", (event) => {
\t\t\tevent.preventDefault();
\t\t});
\t\tview.webContents.on("login", (event, _details, _authInfo, callback) => {
\t\t\tevent.preventDefault();
\t\t\tcallback();
\t\t});
\t\tview.webContents.once("destroyed", () => {
\t\t\tvoid this.release(owner, lease);
\t\t});
\t\tconst releaseAll = () => {
\t\t\tfor (const [id, value] of [...this.leases]) if (value.owner === ownerContents) void this.release(owner, id);
\t\t};
\t\tconst navigateOwner = (_event, _url, inPlace, mainFrame) => {
\t\t\tif (mainFrame && !inPlace) releaseAll();
\t\t};
\t\townerContents.on("did-start-navigation", navigateOwner);
\t\townerContents.on("render-process-gone", releaseAll);
\t\townerContents.once("destroyed", releaseAll);
\t\tentry.detach = () => {
\t\t\townerContents.off("did-start-navigation", navigateOwner);
\t\t\townerContents.off("render-process-gone", releaseAll);
\t\t\townerContents.off("destroyed", releaseAll);
\t\t};
\t\tthis.leases.set(lease, entry);
\t\treturn { lease };
\t}
\tentry(owner, id) {
\t\tif (typeof id !== "string") throw new Error("desktop browser: invalid view lease");
\t\tconst value = this.leases.get(id);
\t\tif (value === void 0 || value.released) throw new Error("desktop browser: unknown view lease");
\t\tif (value.owner !== owner.webContents || owner.isDestroyed()) throw new Error("desktop browser: view belongs to another window");
\t\treturn value;
\t}
\tnavigate(owner, id, value) {
\t\tconst entry = this.entry(owner, id);
\t\tif (typeof value !== "string" || !this.allowedNavigation(value)) throw new Error("desktop browser: invalid navigation");
\t\tif (entry.view.webContents.isDestroyed()) throw new Error("desktop browser: view is closed");
\t\treturn entry.view.webContents.loadURL(new URL(value).href);
\t}
\tsetBounds(owner, id, value) {
\t\tconst entry = this.entry(owner, id);
\t\tif (entry.view.webContents.isDestroyed()) throw new Error("desktop browser: view is closed");
\t\tentry.view.setBounds(desktopMainBrowserBounds(value));
\t}
\trelease(owner, id) {
\t\tif (typeof id !== "string") throw new Error("desktop browser: invalid view lease");
\t\tconst value = this.leases.get(id);
\t\tif (value === void 0) return Promise.resolve();
\t\tif (value.owner !== owner.webContents) throw new Error("desktop browser: view belongs to another window");
\t\tif (value.released) return Promise.resolve();
\t\tvalue.released = true;
\t\tthis.leases.delete(id);
\t\tvalue.detach();
\t\tif (!value.window.isDestroyed()) value.window.contentView.removeChildView(value.view);
\t\tif (!value.view.webContents.isDestroyed()) value.view.webContents.close({ waitForBeforeUnload: false });
\t\treturn Promise.resolve();
\t}
};
//#endregion
`

const MAIN_INSTANCE_ANCHOR = '\tconst browserGuests = new DesktopBrowserGuests(() => hostUrl);\n\tlet injections = [];'
const MAIN_INSTANCE_INSERT = '\tconst browserGuests = new DesktopBrowserGuests(() => hostUrl);\n\tconst mainBrowserViews = new DesktopMainBrowserViews(\n\t\t(url) => browserGuests.allowedNavigation(url),\n\t\t(browserSession) => browserGuests.configureSession(browserSession)\n\t);\n\tlet injections = [];'

const MAIN_HANDLERS_ANCHOR = '\tipcMain.handle(DESKTOP_IPC.browserRelease, (event, lease) => {\n\t\tassertProductSender(event);\n\t\treturn browserGuests.release(event.sender, lease);\n\t});\n\tsession.defaultSession.webRequest.onBeforeSendHeaders'
const MAIN_HANDLERS_INSERT = '\tipcMain.handle(DESKTOP_IPC.browserRelease, (event, lease) => {\n\t\tassertProductSender(event);\n\t\treturn browserGuests.release(event.sender, lease);\n\t});\n\tipcMain.handle(DESKTOP_IPC.mainViewAcquire, (event, workspace) => {\n\t\tconst owner = assertProductSender(event);\n\t\treturn mainBrowserViews.acquire(owner, workspace);\n\t});\n\tipcMain.handle(DESKTOP_IPC.mainViewNavigate, (event, lease, url) => {\n\t\tconst owner = assertProductSender(event);\n\t\treturn mainBrowserViews.navigate(owner, lease, url);\n\t});\n\tipcMain.handle(DESKTOP_IPC.mainViewBounds, (event, lease, bounds) => {\n\t\tconst owner = assertProductSender(event);\n\t\tmainBrowserViews.setBounds(owner, lease, bounds);\n\t});\n\tipcMain.handle(DESKTOP_IPC.mainViewRelease, (event, lease) => {\n\t\tconst owner = assertProductSender(event);\n\t\treturn mainBrowserViews.release(owner, lease);\n\t});\n\tsession.defaultSession.webRequest.onBeforeSendHeaders'

const PRELOAD_IPC_ANCHOR = '\tbrowserOpenRequested: "dsh-desktop:browser-open-requested",\n\tdirectoryPick: "dsh-desktop:directory-pick",'
const PRELOAD_IPC_INSERT = '\tbrowserOpenRequested: "dsh-desktop:browser-open-requested",\n\tmainViewAcquire: "dsh-desktop:main-view-acquire",\n\tmainViewNavigate: "dsh-desktop:main-view-navigate",\n\tmainViewBounds: "dsh-desktop:main-view-bounds",\n\tmainViewRelease: "dsh-desktop:main-view-release",\n\tmainViewOpenRequested: "dsh-desktop:main-view-open-requested",\n\tdirectoryPick: "dsh-desktop:directory-pick",'

const PRELOAD_HELPER_ANCHOR = '//#endregion\n//#region lib/types/preload-browser.js'
const PRELOAD_HELPER = `//#endregion
//#region lib/types/preload-main-browser.js
/** Lease-scoped main-owned views; no Electron objects or raw IPC cross this boundary. */
function createDesktopMainViewsBridge() {
\tconst listeners = /* @__PURE__ */ new Map();
\telectron.ipcRenderer.on(DESKTOP_IPC.mainViewOpenRequested, (_event, request) => {
\t\tif (typeof request !== "object" || request === null || !("lease" in request) || !("url" in request) || typeof request.lease !== "string" || typeof request.url !== "string") return;
\t\tconst callbacks = listeners.get(request.lease);
\t\tif (callbacks === void 0) return;
\t\tfor (const callback of [...callbacks]) try {
\t\t\tcallback(request.url);
\t\t} catch (error) {
\t\t\tconsole.error("Desktop main view link handler failed", error);
\t\t}
\t});
\treturn {
\t\tprotocolVersion: 1,
\t\tpersistentSession: true,
\t\tacquire: (workspace) => electron.ipcRenderer.invoke(DESKTOP_IPC.mainViewAcquire, workspace),
\t\tnavigate: (lease, url) => electron.ipcRenderer.invoke(DESKTOP_IPC.mainViewNavigate, lease, url),
\t\tsetBounds: (lease, bounds) => electron.ipcRenderer.invoke(DESKTOP_IPC.mainViewBounds, lease, bounds),
\t\tonOpenRequested(lease, listener) {
\t\t\tlet callbacks = listeners.get(lease);
\t\t\tif (callbacks === void 0) {
\t\t\t\tcallbacks = /* @__PURE__ */ new Set();
\t\t\t\tlisteners.set(lease, callbacks);
\t\t\t}
\t\t\tcallbacks.add(listener);
\t\t\treturn () => {
\t\t\t\tcallbacks.delete(listener);
\t\t\t\tif (callbacks.size === 0 && listeners.get(lease) === callbacks) listeners.delete(lease);
\t\t\t};
\t\t},
\t\trelease: (lease) => electron.ipcRenderer.invoke(DESKTOP_IPC.mainViewRelease, lease).finally(() => {
\t\t\tlisteners.delete(lease);
\t\t})
\t};
}
//#endregion
//#region lib/types/preload-browser.js`

const PRELOAD_RETURN_ANCHOR = '\treturn {\n\t\tacquire: (workspace) => electron.ipcRenderer.invoke(DESKTOP_IPC.browserAcquire, workspace),\n\t\trelease: (lease) => electron.ipcRenderer.invoke(DESKTOP_IPC.browserRelease, lease),'
const PRELOAD_RETURN_INSERT = '\treturn {\n\t\tmainViews: createDesktopMainViewsBridge(),\n\t\tacquire: (workspace) => electron.ipcRenderer.invoke(DESKTOP_IPC.browserAcquire, workspace),\n\t\trelease: (lease) => electron.ipcRenderer.invoke(DESKTOP_IPC.browserRelease, lease),'

function replaceOnce(source, anchor, replacement, label) {
  const count = source.split(anchor).length - 1
  if (count !== 1) throw new Error(`${label}: expected one anchor, found ${count}`)
  return source.replace(anchor, replacement)
}

export function patchMainJs(source) {
  const uaAnchor = '\\t\\tview.setBackgroundColor("#00000000");'
  const uaInsert = '\\t\\tview.setBackgroundColor("#00000000");\\n\\t\\t/* dsh-main-view-ua-v1: present a normal Chrome identity before first navigation. */\\n\\t\\tview.webContents.setUserAgent("' + MAIN_UA + '");'
  if (source.includes(MAIN_UA_MARKER)) return source
  if (source.includes('dsh-desktop:main-view-acquire')) {
    if (source.includes(uaAnchor) === false) throw new Error('main ua: expected one anchor, found 0')
    return source.replace(uaAnchor, uaInsert)
  }
  let out = replaceOnce(source, MAIN_IPC_ANCHOR, MAIN_IPC_INSERT, 'main ipc')
  out = replaceOnce(out, MAIN_CLASS_ANCHOR, `};\n${MAIN_CLASS}//#endregion\n//#region ../../packages/util/values/lib/index.js`, 'main class')
  out = replaceOnce(out, MAIN_INSTANCE_ANCHOR, MAIN_INSTANCE_INSERT, 'main instance')
  out = replaceOnce(out, MAIN_HANDLERS_ANCHOR, MAIN_HANDLERS_INSERT, 'main handlers')
  return out
}

export function patchPreload(source) {
  if (source.includes('dsh-desktop:main-view-acquire')) return source
  let out = replaceOnce(source, PRELOAD_IPC_ANCHOR, PRELOAD_IPC_INSERT, 'preload ipc')
  out = replaceOnce(out, PRELOAD_HELPER_ANCHOR, PRELOAD_HELPER, 'preload helper')
  out = replaceOnce(out, PRELOAD_RETURN_ANCHOR, PRELOAD_RETURN_INSERT, 'preload return')
  return out
}
