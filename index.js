/**
 * dsh-browser-hub — host half.
 *
 * Durable state (profiles + bookmarks) under DSH_HOME, plus an escape hatch that
 * opens a URL in an isolated, persistent Chrome/Edge profile. The embedded
 * web view itself is created by the desktop host; this half never touches DSH.
 */
import { homedir } from 'node:os'
import { spawn } from 'node:child_process'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'

export const name = 'dsh-browser-hub'

const NS = 'browser-hub'
const STATE_VERSION = 1
const DEFAULT_PORT = 9400
const DEFAULT_HOMEPAGE = 'https://www.google.com/'
const MAX_BODY_BYTES = 64 * 1024

const dshHome = () => process.env.DSH_HOME || path.join(homedir(), '.dsh')
const rootDir = () => path.join(dshHome(), NS)
const statePath = () => path.join(rootDir(), 'state.json')
const profilesDir = () => path.join(rootDir(), 'profiles')

const newId = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
const isSafeUrl = url => typeof url === 'string' && /^https?:\/\//i.test(url)

function defaultState() {
  const now = Date.now()
  return {
    version: STATE_VERSION,
    profiles: [
      { id: 'main', name: '主账号', port: DEFAULT_PORT, createdAt: now },
      { id: 'alt', name: '第二账号', port: DEFAULT_PORT + 1, createdAt: now },
    ],
    bookmarks: [
      { id: 'bm-zhihu', title: '知乎', url: 'https://www.zhihu.com', profileId: 'main', createdAt: now },
      { id: 'bm-heihei', title: '小黑盒', url: 'https://www.xiaoheihe.cn', profileId: 'main', createdAt: now },
      { id: 'bm-x', title: 'X', url: 'https://x.com', profileId: 'alt', createdAt: now },
    ],
    activeProfileId: 'main',
    homepage: DEFAULT_HOMEPAGE,
  }
}

function normalizeState(raw) {
  const base = defaultState()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base
  const profiles = Array.isArray(raw.profiles) && raw.profiles.length > 0
    ? raw.profiles
        .filter(p => p && typeof p.id === 'string' && p.id !== '')
        .map(p => ({
          id: p.id,
          name: typeof p.name === 'string' && p.name.trim() !== '' ? p.name : p.id,
          port: Number.isInteger(p.port) && p.port > 0 ? p.port : DEFAULT_PORT,
          executablePath: typeof p.executablePath === 'string' && p.executablePath !== '' ? p.executablePath : undefined,
          createdAt: Number.isFinite(p.createdAt) ? p.createdAt : Date.now(),
        }))
    : base.profiles
  const bookmarks = Array.isArray(raw.bookmarks)
    ? raw.bookmarks
        .filter(b => b && typeof b.id === 'string' && typeof b.url === 'string')
        .map(b => ({
          id: b.id,
          title: typeof b.title === 'string' && b.title.trim() !== '' ? b.title : b.url,
          url: b.url,
          profileId: typeof b.profileId === 'string' ? b.profileId : 'main',
          createdAt: Number.isFinite(b.createdAt) ? b.createdAt : Date.now(),
        }))
    : base.bookmarks
  const active = profiles.some(p => p.id === raw.activeProfileId) ? raw.activeProfileId : profiles[0].id
  const homepage = isSafeUrl(raw.homepage) ? new URL(raw.homepage).href : DEFAULT_HOMEPAGE
  return { version: STATE_VERSION, profiles, bookmarks, activeProfileId: active, homepage }
}

class StateStore {
  constructor() {
    this.cache = null
    this.writing = Promise.resolve()
  }

  async load() {
    if (this.cache !== null) return this.cache
    let raw = null
    try {
      raw = JSON.parse(await readFile(statePath(), 'utf8'))
    } catch (error) {
      if (error?.code !== 'ENOENT') console.error('[browser-hub] unreadable state:', error?.message ?? error)
    }
    this.cache = normalizeState(raw)
    return this.cache
  }

  async update(mutator) {
    // Read, mutate and commit inside the queue: concurrent writers must each see
    // the previous writer's result instead of overwriting it with a stale base.
    const run = this.writing.then(async () => {
      const next = normalizeState(mutator(structuredClone(await this.load())))
      await mkdir(rootDir(), { recursive: true })
      const target = statePath()
      const temporary = `${target}.${process.pid}.tmp`
      await writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
      await rename(temporary, target)
      this.cache = next
      return next
    })
    this.writing = run.then(() => {}, () => {})
    return run
  }
}

const BROWSER_CANDIDATES = {
  win32: [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ],
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ],
  linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge'],
}

function detectBrowser(explicit) {
  if (typeof explicit === 'string' && explicit !== '' && existsSync(explicit)) return explicit
  for (const candidate of BROWSER_CANDIDATES[process.platform] ?? []) if (existsSync(candidate)) return candidate
  return null
}

/** Live browser processes this plugin started, keyed by profile id. */
class ProcessRegistry {
  constructor() {
    this.children = new Map()
  }

  running(profileId) {
    const child = this.children.get(profileId)
    return child !== undefined && child.exitCode === null && child.signalCode === null
  }

  start(profileId, executable, userDataDir, port, url) {
    if (this.running(profileId)) return { started: false, reason: 'already-running' }
    const args = [
      `--user-data-dir=${userDataDir}`,
      `--remote-debugging-port=${port}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-blink-features=AutomationControlled',
    ]
    if (isSafeUrl(url)) args.push(url)
    const child = spawn(executable, args, { detached: true, stdio: 'ignore' })
    child.on('error', () => this.children.delete(profileId))
    child.on('exit', () => this.children.delete(profileId))
    child.unref()
    this.children.set(profileId, child)
    return { started: true, pid: child.pid ?? null }
  }

  stop(profileId) {
    const child = this.children.get(profileId)
    if (child === undefined) return { stopped: false, reason: 'not-managed' }
    try {
      if (process.platform === 'win32') spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }).unref()
      else child.kill('SIGTERM')
    } catch {
      return { stopped: false, reason: 'signal-failed' }
    }
    this.children.delete(profileId)
    return { stopped: true }
  }

  dispose() {
    for (const profileId of [...this.children.keys()]) this.stop(profileId)
  }
}

function json(response, status, body) {
  if (response.writableEnded) return
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  response.end(JSON.stringify(body))
}

async function readBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new Error('request too large')
    chunks.push(chunk)
  }
  if (size === 0) return {}
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid body')
  return parsed
}

function stateView(state, registry) {
  return {
    profiles: state.profiles.map(p => ({ id: p.id, name: p.name, running: registry.running(p.id) })),
    bookmarks: state.bookmarks,
    activeProfileId: state.activeProfileId,
    homepage: state.homepage,
    lastLayout,
  }
}

async function openExternal(store, registry, url, profileId) {
  if (!isSafeUrl(url)) throw new Error('only http(s) URLs are allowed')
  const state = await store.load()
  const id = state.profiles.some(p => p.id === profileId) ? profileId : state.activeProfileId
  const profile = state.profiles.find(p => p.id === id)
  if (profile === undefined) throw new Error('profile-not-found')
  const executable = detectBrowser(profile.executablePath)
  if (executable === null) throw new Error('browser-not-found')
  const userDataDir = path.join(profilesDir(), profile.id)
  await mkdir(userDataDir, { recursive: true })
  return { profileId: id, userDataDir, ...registry.start(profile.id, executable, userDataDir, profile.port, url) }
}

async function handle(request, response, store, registry) {
  const route = new URL(request.url ?? '/', 'http://localhost').pathname

  if (request.method === 'GET' && route === '/dsh-browser-hub/state') {
    json(response, 200, { ok: true, state: stateView(await store.load(), registry) })
    return
  }

  if (request.method === 'GET' && route === '/dsh-browser-hub/diagnostic') {
    const state = await store.load()
    json(response, 200, {
      ok: true,
      diagnostic: {
        home: dshHome(),
        stateFile: statePath(),
        profilesDir: profilesDir(),
        detectedBrowser: detectBrowser(undefined),
        running: state.profiles.filter(p => registry.running(p.id)).map(p => p.id),
        lastLayout,
      },
    })
    return
  }

  if (request.method !== 'POST') { json(response, 405, { ok: false, error: 'method-not-allowed' }); return }

  let body
  try { body = await readBody(request) } catch (error) {
    json(response, 400, { ok: false, error: String(error?.message ?? error) })
    return
  }

  const action = typeof body.action === 'string' ? body.action : ''

  if (action === 'layout-report') {
    const pick = (key) => typeof body[key] === 'number' && Number.isFinite(body[key]) ? Math.round(body[key] * 10) / 10 : null
    lastLayout = {
      at: Date.now(),
      innerWidth: pick('innerWidth'),
      innerHeight: pick('innerHeight'),
      panelTop: pick('panelTop'),
      panelHeight: pick('panelHeight'),
      hostTop: pick('hostTop'),
      hostHeight: pick('hostHeight'),
      shellHeight: pick('shellHeight'),
      webviewHeight: pick('webviewHeight'),
      webviewAttr: typeof body.webviewAttr === 'string' ? body.webviewAttr : null,
    }
    try {
      await mkdir(rootDir(), { recursive: true })
      await writeFile(path.join(rootDir(), 'layout.json'), `${JSON.stringify(lastLayout, null, 2)}\n`, 'utf8')
    } catch {}
    json(response, 200, { ok: true })
    return
  }

  if (action === 'activate') {
    if (typeof body.profileId !== 'string') { json(response, 400, { ok: false, error: 'profileId required' }); return }
    const state = await store.update(current => (
      current.profiles.some(p => p.id === body.profileId) ? { ...current, activeProfileId: body.profileId } : current
    ))
    json(response, 200, { ok: true, state: stateView(state, registry) })
    return
  }

  if (action === 'set-homepage') {
    const url = typeof body.url === 'string' ? body.url.trim() : ''
    if (!isSafeUrl(url)) { json(response, 400, { ok: false, error: 'http(s) homepage required' }); return }
    const state = await store.update(current => ({ ...current, homepage: new URL(url).href }))
    json(response, 200, { ok: true, state: stateView(state, registry) })
    return
  }

  if (action === 'reset-homepage') {
    const state = await store.update(current => ({ ...current, homepage: DEFAULT_HOMEPAGE }))
    json(response, 200, { ok: true, state: stateView(state, registry) })
    return
  }

  if (action === 'add-profile') {
    const name = typeof body.name === 'string' && body.name.trim() !== '' ? body.name.trim() : `账号 ${Date.now().toString(36).slice(-4)}`
    const state = await store.update(current => {
      const used = current.profiles.map(p => p.port)
      let port = DEFAULT_PORT
      while (used.includes(port)) port += 1
      return { ...current, profiles: [...current.profiles, { id: newId('profile'), name, port, createdAt: Date.now() }] }
    })
    json(response, 200, { ok: true, state: stateView(state, registry) })
    return
  }

  if (action === 'add-bookmark') {
    if (typeof body.title !== 'string' || body.title.trim() === '' || !isSafeUrl(body.url)) {
      json(response, 400, { ok: false, error: 'title and http(s) url are required' })
      return
    }
    const state = await store.update(current => ({
      ...current,
      bookmarks: [...current.bookmarks, {
        id: newId('bm'),
        title: body.title.trim().slice(0, 200),
        url: body.url,
        profileId: current.profiles.some(p => p.id === body.profileId) ? body.profileId : current.activeProfileId,
        createdAt: Date.now(),
      }],
    }))
    json(response, 200, { ok: true, state: stateView(state, registry) })
    return
  }

  if (action === 'remove-bookmark') {
    const state = await store.update(current => ({ ...current, bookmarks: current.bookmarks.filter(b => b.id !== body.id) }))
    json(response, 200, { ok: true, state: stateView(state, registry) })
    return
  }

  if (action === 'open') {
    try {
      const result = await openExternal(store, registry, body.url, body.profileId)
      json(response, 200, { ok: true, url: body.url, ...result })
    } catch (error) {
      json(response, 400, { ok: false, error: String(error?.message ?? error) })
    }
    return
  }

  if (action === 'close') {
    json(response, 200, { ok: true, ...registry.stop(String(body.profileId ?? '')) })
    return
  }

  json(response, 400, { ok: false, error: `unknown action: ${action}` })
}

export function apply(ctx) {
  let lastLayout = null
const store = new StateStore()
  const registry = new ProcessRegistry()

  ctx.effect(() => () => registry.dispose(), 'browser-hub: processes')

  if (typeof ctx.inject === 'function') {
    try {
      ctx.inject(['webServer'], host => {
        const webServer = host?.webServer
        if (typeof webServer?.register !== 'function') return
        for (const route of ['state', 'action', 'diagnostic']) {
          host.effect(() => webServer.register({
            kind: 'exact',
            path: `/dsh-browser-hub/${route}`,
            auth: 'required',
            handler: (request, response) => handle(request, response, store, registry),
          }, `browser-hub: ${route}`))
        }
      })
    } catch (error) {
      console.error('[browser-hub] webServer unavailable:', error?.message ?? error)
    }
  }

  ctx.provide('browserHub')
  ctx.set('browserHub', {
    async state() { return stateView(await store.load(), registry) },
    open: (url, profileId) => openExternal(store, registry, url, profileId),
    close: profileId => registry.stop(profileId),
  })
}
