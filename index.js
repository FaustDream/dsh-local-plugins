/**
 * dsh-browser-hub — host half.
 *
 * Owns durable state (profiles + bookmarks) under DSH_HOME, starts isolated
 * Chrome/Edge instances with persistent user-data-dirs, and exposes routes and
 * a tool for the Client panel. Nothing is written into DSH itself.
 */
import { homedir } from 'node:os'
import { spawn } from 'node:child_process'
import {
  mkdir,
  readFile,
  rename,
  writeFile,
} from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'

export const name = 'dsh-browser-hub'
export const inject = ['tools']

const NS = 'browser-hub'
const STATE_FILE = 'state.json'
const PROFILE_ROOT = 'profiles'
const STATE_VERSION = 1
const DEFAULT_PORT = 9400
const MAX_BODY_BYTES = 64 * 1024

function dshHome() {
  // DSH passes DSH_HOME to profile-launched shells. The Host process itself may
  // not carry it, so fall back to the standard ~/.dsh location, not ~ itself.
  return process.env.DSH_HOME || path.join(homedir(), '.dsh')
}

function rootDir() {
  return path.join(dshHome(), NS)
}

function statePath() {
  return path.join(rootDir(), STATE_FILE)
}

function profilesDir() {
  return path.join(rootDir(), PROFILE_ROOT)
}

function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function defaultState() {
  return {
    version: STATE_VERSION,
    profiles: [
      { id: 'main', name: '主账号', port: DEFAULT_PORT, createdAt: Date.now() },
      { id: 'alt', name: '第二账号', port: DEFAULT_PORT + 1, createdAt: Date.now() },
    ],
    bookmarks: [
      { id: 'bm-zhihu', title: '知乎', url: 'https://www.zhihu.com', profileId: 'main', createdAt: Date.now() },
      { id: 'bm-heihei', title: '小黑盒', url: 'https://www.xiaoheihe.cn', profileId: 'main', createdAt: Date.now() },
      { id: 'bm-x', title: 'X', url: 'https://x.com', profileId: 'alt', createdAt: Date.now() },
    ],
    activeProfileId: 'main',
  }
}

function normalizeState(raw) {
  const base = defaultState()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base
  const profiles = Array.isArray(raw.profiles)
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
  const active = typeof raw.activeProfileId === 'string' && profiles.some(p => p.id === raw.activeProfileId)
    ? raw.activeProfileId
    : (profiles[0]?.id ?? 'main')
  return { version: STATE_VERSION, profiles, bookmarks, activeProfileId: active }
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
      const text = await readFile(statePath(), 'utf8')
      raw = JSON.parse(text)
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        // Keep a usable plugin even with a damaged state file; do not overwrite the old bytes.
        console.error('[browser-hub] could not read state:', error)
      }
    }
    this.cache = normalizeState(raw)
    return this.cache
  }

  async update(mutator) {
    const current = await this.load()
    const next = normalizeState(mutator(structuredClone(current)))
    const run = this.writing.then(async () => {
      await mkdir(rootDir(), { recursive: true })
      const target = statePath()
      const temporary = `${target}.${process.pid}.tmp`
      await writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
      await rename(temporary, target)
    })
    this.writing = run.catch(() => {})
    await run
    this.cache = next
    return next
  }
}

/** Chrome/Edge candidates. No plugin may write into the user's real profile. */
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

function detectBrowser(executablePath) {
  if (typeof executablePath === 'string' && executablePath !== '' && existsSync(executablePath)) {
    return executablePath
  }
  for (const candidate of BROWSER_CANDIDATES[process.platform] ?? []) {
    if (existsSync(candidate)) return candidate
  }
  return null
}

/** Live browser processes this plugin started, keyed by profile id. */
class ProcessRegistry {
  constructor() {
    this.children = new Map()
  }

  running(profileId) {
    const child = this.children.get(profileId)
    if (child === undefined || child.exitCode !== null || child.signalCode !== null) return false
    return true
  }

  start(profileId, executable, userDataDir, port, url) {
    if (this.running(profileId)) return { started: false, reason: 'already-running' }
    const args = [
      `--user-data-dir=${userDataDir}`,
      `--remote-debugging-port=${port}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-blink-features=AutomationControlled',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ]
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) args.push(url)
    const child = spawn(executable, args, { detached: true, stdio: 'ignore' })
    child.on('error', () => { this.children.delete(profileId) })
    child.on('exit', () => { this.children.delete(profileId) })
    child.unref()
    this.children.set(profileId, child)
    return { started: true, pid: child.pid ?? null }
  }

  stop(profileId) {
    const child = this.children.get(profileId)
    if (child === undefined) return { stopped: false, reason: 'not-managed' }
    try {
      if (process.platform === 'win32') {
        // A detached Chrome owns child processes; taskkill /T is the reliable close.
        const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
        killer.unref()
      } else {
        child.kill('SIGTERM')
      }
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
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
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

function isSafeUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url)
}

function profileView(profile, registry) {
  return {
    id: profile.id,
    name: profile.name,
    port: profile.port,
    executablePath: profile.executablePath ?? null,
    userDataDir: path.join(profilesDir(), profile.id),
    running: registry.running(profile.id),
    createdAt: profile.createdAt,
  }
}

function stateView(state, registry) {
  return {
    profiles: state.profiles.map(p => profileView(p, registry)),
    bookmarks: state.bookmarks,
    activeProfileId: state.activeProfileId,
  }
}

async function handleRequest(request, response, store, registry) {
  const method = request.method ?? 'GET'
  const url = new URL(request.url ?? '/', 'http://localhost')
  const route = url.pathname

  if (method === 'GET' && route === '/dsh-browser-hub/state') {
    json(response, 200, { ok: true, state: stateView(await store.load(), registry) })
    return
  }

  if (method === 'GET' && route === '/dsh-browser-hub/diagnostic') {
    const state = await store.load()
    json(response, 200, {
      ok: true,
      diagnostic: {
        home: dshHome(),
        stateFile: statePath(),
        profilesDir: profilesDir(),
        detectedBrowser: detectBrowser(undefined),
        running: state.profiles.filter(p => registry.running(p.id)).map(p => p.id),
      },
    })
    return
  }

  if (method !== 'POST') {
    json(response, 405, { ok: false, error: 'method-not-allowed' })
    return
  }

  let body
  try {
    body = await readBody(request)
  } catch (error) {
    json(response, 400, { ok: false, error: String(error?.message ?? error) })
    return
  }

  const action = typeof body.action === 'string' ? body.action : ''

  if (action === 'open') {
    if (!isSafeUrl(body.url)) {
      json(response, 400, { ok: false, error: 'only http(s) URLs are allowed' })
      return
    }
    const state = await store.load()
    const profileId = typeof body.profileId === 'string' && state.profiles.some(p => p.id === body.profileId)
      ? body.profileId
      : state.activeProfileId
    const profile = state.profiles.find(p => p.id === profileId)
    if (profile === undefined) {
      json(response, 404, { ok: false, error: 'profile-not-found' })
      return
    }
    const executable = detectBrowser(profile.executablePath)
    if (executable === null) {
      json(response, 503, { ok: false, error: 'browser-not-found', hint: 'Set executablePath for the profile in state.json' })
      return
    }
    const userDataDir = path.join(profilesDir(), profile.id)
    await mkdir(userDataDir, { recursive: true })
    const result = registry.start(profile.id, executable, userDataDir, profile.port, body.url)
    json(response, 200, {
      ok: result.started || result.reason === 'already-running',
      profileId,
      url: body.url,
      userDataDir,
      ...result,
    })
    return
  }

  if (action === 'close') {
    const profileId = typeof body.profileId === 'string' ? body.profileId : ''
    const result = registry.stop(profileId)
    json(response, 200, { ok: true, ...result })
    return
  }

  if (action === 'activate') {
    const state = await store.update(current => {
      if (!current.profiles.some(p => p.id === body.profileId)) return current
      return { ...current, activeProfileId: body.profileId }
    })
    json(response, 200, { ok: true, state: stateView(state, registry) })
    return
  }

  if (action === 'add-profile') {
    const name = typeof body.name === 'string' && body.name.trim() !== ''
      ? body.name.trim()
      : `账号 ${Date.now().toString(36)}`
    const state = await store.update(current => {
      const id = newId('profile')
      const usedPorts = current.profiles.map(p => p.port)
      let port = DEFAULT_PORT
      while (usedPorts.includes(port)) port += 1
      return {
        ...current,
        profiles: [...current.profiles, { id, name, port, createdAt: Date.now() }],
      }
    })
    json(response, 200, { ok: true, state: stateView(state, registry) })
    return
  }

  if (action === 'rename-profile') {
    if (typeof body.profileId !== 'string' || typeof body.name !== 'string' || body.name.trim() === '') {
      json(response, 400, { ok: false, error: 'profileId and name are required' })
      return
    }
    const state = await store.update(current => ({
      ...current,
      profiles: current.profiles.map(p => p.id === body.profileId ? { ...p, name: body.name.trim() } : p),
    }))
    json(response, 200, { ok: true, state: stateView(state, registry) })
    return
  }

  if (action === 'remove-profile') {
    const state = await store.update(current => {
      const profiles = current.profiles.filter(p => p.id !== body.profileId)
      if (profiles.length === 0) return current
      return {
        ...current,
        profiles,
        bookmarks: current.bookmarks.filter(b => b.profileId !== body.profileId),
        activeProfileId: profiles.some(p => p.id === current.activeProfileId)
          ? current.activeProfileId
          : profiles[0].id,
      }
    })
    registry.stop(String(body.profileId ?? ''))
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
      bookmarks: [
        ...current.bookmarks,
        {
          id: newId('bm'),
          title: body.title.trim(),
          url: body.url,
          profileId: current.profiles.some(p => p.id === body.profileId) ? body.profileId : current.activeProfileId,
          createdAt: Date.now(),
        },
      ],
    }))
    json(response, 200, { ok: true, state: stateView(state, registry) })
    return
  }

  if (action === 'remove-bookmark') {
    const state = await store.update(current => ({
      ...current,
      bookmarks: current.bookmarks.filter(b => b.id !== body.id),
    }))
    json(response, 200, { ok: true, state: stateView(state, registry) })
    return
  }

  json(response, 400, { ok: false, error: `unknown action: ${action}` })
}

export function apply(ctx) {
  const store = new StateStore()
  const registry = new ProcessRegistry()

  // The state file is created on demand so the plugin stays inert until used.
  ctx.effect(() => () => registry.dispose(), 'browser-hub: processes')

  const registerRoutes = ctx.inject
  if (typeof registerRoutes === 'function') {
    try {
      registerRoutes(['webServer'], (host) => {
        const webServer = host?.webServer
        if (typeof webServer?.register !== 'function') return
        host.effect(() => webServer.register({
          kind: 'exact',
          path: '/dsh-browser-hub/state',
          auth: 'required',
          handler: (request, response) => handleRequest(request, response, store, registry),
        }, 'browser-hub: state'))
        host.effect(() => webServer.register({
          kind: 'exact',
          path: '/dsh-browser-hub/action',
          auth: 'required',
          handler: (request, response) => handleRequest(request, response, store, registry),
        }, 'browser-hub: action'))
        host.effect(() => webServer.register({
          kind: 'exact',
          path: '/dsh-browser-hub/diagnostic',
          auth: 'required',
          handler: (request, response) => handleRequest(request, response, store, registry),
        }, 'browser-hub: diagnostic'))
      })
    } catch (error) {
      console.error('[browser-hub] webServer unavailable:', error)
    }
  }

  const disposeTool = ctx.tools.register({
    name: 'browser_hub',
    description: '管理定制浏览器中心：列出账号与书签、在新账号环境打开网址、关闭环境。',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'open', 'close', 'add-bookmark', 'add-profile', 'diagnostic'],
          description: 'list=列出状态；open=打开网址；close=关闭账号环境；add-bookmark=添加书签；add-profile=新建账号环境；diagnostic=诊断信息。',
        },
        url: { type: 'string', description: 'open 时的 http(s) 网址。' },
        profileId: { type: 'string', description: '目标账号 id；省略则用当前账号。' },
        title: { type: 'string', description: 'add-bookmark 时的标题。' },
        name: { type: 'string', description: 'add-profile 时的账号名。' },
      },
      required: ['action'],
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    execute: async (args) => {
      if (args.action === 'list') return stateView(await store.load(), registry)
      if (args.action === 'diagnostic') {
        return {
          home: dshHome(),
          stateFile: statePath(),
          profilesDir: profilesDir(),
          detectedBrowser: detectBrowser(undefined),
        }
      }
      if (args.action === 'open') {
        if (!isSafeUrl(args.url)) throw new Error('只支持 http(s) 网址')
        const state = await store.load()
        const profileId = typeof args.profileId === 'string' && state.profiles.some(p => p.id === args.profileId)
          ? args.profileId
          : state.activeProfileId
        const profile = state.profiles.find(p => p.id === profileId)
        if (profile === undefined) throw new Error('账号不存在')
        const executable = detectBrowser(profile.executablePath)
        if (executable === null) throw new Error('未找到 Chrome/Edge，请为账号设置 executablePath')
        const userDataDir = path.join(profilesDir(), profile.id)
        await mkdir(userDataDir, { recursive: true })
        const result = registry.start(profile.id, executable, userDataDir, profile.port, args.url)
        return { ok: result.started || result.reason === 'already-running', profileId, url: args.url, userDataDir, ...result }
      }
      if (args.action === 'close') {
        return { ok: true, ...registry.stop(String(args.profileId ?? '')) }
      }
      if (args.action === 'add-bookmark') {
        if (typeof args.title !== 'string' || !isSafeUrl(args.url)) throw new Error('需要标题和 http(s) 网址')
        const state = await store.update(current => ({
          ...current,
          bookmarks: [...current.bookmarks, {
            id: newId('bm'),
            title: args.title.trim(),
            url: args.url,
            profileId: current.profiles.some(p => p.id === args.profileId) ? args.profileId : current.activeProfileId,
            createdAt: Date.now(),
          }],
        }))
        return { ok: true, bookmarks: state.bookmarks }
      }
      if (args.action === 'add-profile') {
        const state = await store.update(current => {
          const id = newId('profile')
          const usedPorts = current.profiles.map(p => p.port)
          let port = DEFAULT_PORT
          while (usedPorts.includes(port)) port += 1
          return {
            ...current,
            profiles: [...current.profiles, {
              id,
              name: typeof args.name === 'string' && args.name.trim() !== '' ? args.name.trim() : `账号 ${id.slice(-4)}`,
              port,
              createdAt: Date.now(),
            }],
          }
        })
        return { ok: true, profiles: state.profiles }
      }
      throw new Error(`未知操作：${args.action}`)
    },
  })

  ctx.effect(() => () => disposeTool(), 'browser-hub: tool')

  ctx.provide('browserHub')
  ctx.set('browserHub', {
    async state() { return stateView(await store.load(), registry) },
    async open(url, profileId) {
      if (!isSafeUrl(url)) throw new Error('only http(s) URLs are allowed')
      const state = await store.load()
      const id = typeof profileId === 'string' && state.profiles.some(p => p.id === profileId)
        ? profileId
        : state.activeProfileId
      const profile = state.profiles.find(p => p.id === id)
      if (profile === undefined) throw new Error('profile-not-found')
      const executable = detectBrowser(profile.executablePath)
      if (executable === null) throw new Error('browser-not-found')
      const userDataDir = path.join(profilesDir(), profile.id)
      await mkdir(userDataDir, { recursive: true })
      return registry.start(profile.id, executable, userDataDir, profile.port, url)
    },
    close(profileId) { return registry.stop(profileId) },
  })
}
