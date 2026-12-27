import { errorOf, isSameOriginPost } from './host-common.js'

export const inject = ['connection']
export const ROUTE_PATH = '/api/local-suite/upstream-updates'
export const REQUIRED_HEADER = 'x-local-suite-monitor'

export const UPSTREAM_SOURCES = Object.freeze([
  {
    id: 'dsh-market-expand', label: '插件市场补丁层（批量更新）', kind: 'merged',
    npm: null, repo: 'Jackbessaliuz/dsh-market-expand',
    baselineVersion: '1.4.4', mergedInto: '插件市场 → 批量更新与 DSH 本体',
  },
  {
    id: 'dsh-archive-manager', label: 'DSH Archive Manager（归档管理）', kind: 'merged',
    npm: '@michengai/dsh-archive-manager', repo: 'MichengAI/dsh-archive-manager',
    baselineVersion: '1.12.0', mergedInto: '设置 → 归档会话（含归档对话工具）',
  },
  {
    id: 'dsh-brief-sidebar', label: '会话简报侧栏（dsh-brief-sidebar）', kind: 'merged',
    npm: 'dsh-brief-sidebar', repo: 'drscrewdriver/dsh-brief-sidebar',
    baselineVersion: '0.9.90', mergedInto: '会话简报 → 右侧栏「概要」tab',
  },
  {
    id: 'billion-context', label: '上下文压缩（billion-context）', kind: 'merged',
    npm: 'billion-context', repo: 'ranxianglei/billion-context',
    baselineVersion: '0.1.219', mergedInto: '上下文压缩 → 集成设置「上下文压缩」标签',
  },
  {
    id: 'dsh-prompt-rewriter', label: '提示词增强（dsh-prompt-rewriter）', kind: 'merged',
    npm: 'dsh-prompt-rewriter', repo: 'huaguoxingkong/dsh-prompt-rewriter',
    baselineVersion: '1.14.0', mergedInto: '提示词增强 → 集成设置「提示词增强」标签',
  },
  {
    id: 'dsh-rewind-plugin', label: '会话回溯（dsh-rewind-plugin）', kind: 'merged',
    npm: 'dsh-rewind-plugin', repo: 'SiriLee/dsh-rewind',
    baselineVersion: '0.29.0', mergedInto: '会话回溯 → 集成设置「会话回溯」标签',
  },
  {
    id: 'dsh-codex-effort-slider', label: '推理等级滑条（dsh-codex-effort-slider）', kind: 'merged',
    npm: 'dsh-codex-effort-slider', repo: 'Microqian2th/dsh-codex-effort-slider',
    baselineVersion: '2.0.6', mergedInto: '输入与模型 → 推理等级滑条',
  },
  {
    id: 'dsh-classic-coding', label: 'dsh-classic-coding', kind: 'reference',
    npm: 'dsh-classic-coding', repo: 'better-er/dsh-classic-coding',
    baselineVersion: null, mergedInto: '机制参考：文件预览「保持原生预览、显式保存」',
  },
  {
    id: 'dock-editor', label: 'dock-editor', kind: 'reference',
    npm: null, repo: 'AKS1st/dock-editor',
    baselineVersion: null, mergedInto: '机制参考：文件扩展名识别',
  },
])

function parseSemver(value) {
  const m = String(value || '').trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/)
  if (!m) return null
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] ? m[4].split('.') : [] }
}

export function compareSemver(a, b) {
  const x = parseSemver(a), y = parseSemver(b)
  if (!x || !y) return String(a || '') === String(b || '') ? 0 : String(a || '').localeCompare(String(b || ''))
  for (const key of ['major', 'minor', 'patch']) {
    if (x[key] !== y[key]) return x[key] > y[key] ? 1 : -1
  }
  if (x.pre.length === 0 && y.pre.length === 0) return 0
  if (x.pre.length === 0) return 1
  if (y.pre.length === 0) return -1
  const len = Math.max(x.pre.length, y.pre.length)
  for (let i = 0; i < len; i++) {
    const p = x.pre[i], q = y.pre[i]
    if (p === undefined) return -1
    if (q === undefined) return 1
    if (p === q) continue
    const pn = /^\d+$/.test(p), qn = /^\d+$/.test(q)
    if (pn && qn) return Number(p) > Number(q) ? 1 : -1
    if (pn !== qn) return pn ? -1 : 1
    return p > q ? 1 : -1
  }
  return 0
}

async function fetchJsonWithTimeout(url, fetchImpl, timeoutMs = 20000) {
  const res = await fetchImpl(url, {
    headers: { 'user-agent': 'dsh-local-suite-upstream-monitor', accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

const isReleaseVersion = (value) => /^\d+\.\d+\.\d+/.test(String(value || ''))

export async function checkSource(source, fetchImpl = fetch) {
  const errors = []
  const repoUrl = `https://github.com/${source.repo}`
  let npmLatest = null

  if (source.npm) {
    try {
      const name = source.npm.startsWith('@') ? '@' + encodeURIComponent(source.npm.slice(1)) : encodeURIComponent(source.npm)
      const data = await fetchJsonWithTimeout(`https://registry.npmjs.org/${name}`, fetchImpl, 20000)
      npmLatest = data?.['dist-tags']?.latest || null
    } catch (e) {
      errors.push(`npm: ${e.message || e}`)
    }
  }

  let tags = []
  try {
    const raw = await fetchJsonWithTimeout(`https://api.github.com/repos/${source.repo}/tags?per_page=30`, fetchImpl, 15000)
    if (Array.isArray(raw)) {
      tags = raw.map(t => String(t?.name || '').replace(/^v/i, '')).filter(isReleaseVersion)
    }
  } catch (e) {
    errors.push(`github tags: ${e.message || e}`)
  }

  const highestGithub = [...new Set(tags)].sort((a, b) => compareSemver(b, a))[0] || null
  const latestVersion = source.npm ? (npmLatest || highestGithub) : highestGithub

  let hasUpdate = null
  let status = 'error'
  if (source.baselineVersion && isReleaseVersion(latestVersion)) {
    hasUpdate = compareSemver(latestVersion, source.baselineVersion) > 0
    status = hasUpdate ? 'update' : 'current'
  } else if (source.kind === 'reference' && isReleaseVersion(latestVersion)) {
    status = 'reference'
  }

  return {
    id: source.id, label: source.label, kind: source.kind,
    npm: source.npm, repo: source.repo, repoUrl,
    baselineVersion: source.baselineVersion, mergedInto: source.mergedInto,
    latestVersion, hasUpdate, status,
    error: status === 'error' ? (errors.join('; ') || '未取到可比较的版本信息') : null,
    checkedAt: new Date().toISOString(),
  }
}

export function createUpstreamMonitor({ fetchImpl = fetch, sources = UPSTREAM_SOURCES } = {}) {
  let state = { phase: 'idle', checking: false, checkedAt: null, durationMs: null, items: [] }
  let active = null
  let disposed = false

  function snapshot() {
    const merged = state.items.filter(i => i.kind === 'merged')
    return { ...state, updateCount: merged.filter(i => i.hasUpdate === true).length, mergedCount: merged.length }
  }

  async function runCheck() {
    const started = Date.now()
    state = { ...state, checking: true }
    const settled = await Promise.all(sources.map(async (s) => {
      try { return await checkSource(s, fetchImpl) } catch (e) {
        return { id: s.id, label: s.label, kind: s.kind, status: 'error', error: errorOf(e), checkedAt: new Date().toISOString() }
      }
    }))
    if (disposed) return snapshot()
    state = {
      phase: settled.every(i => i.status === 'error') ? 'error' : settled.some(i => i.status === 'error') ? 'partial' : 'succeeded',
      checking: false,
      checkedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      items: settled,
    }
    return snapshot()
  }

  return {
    status() { return snapshot() },
    check() {
      if (disposed) return Promise.reject(new Error('Upstream monitor disposed'))
      if (active) return active
      active = runCheck().finally(() => { active = undefined })
      return active
    },
    dispose() { disposed = true },
  }
}

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })
}

export function apply(ctx) {
  const monitor = createUpstreamMonitor()
  ctx.effect(() => () => monitor.dispose(), 'upstream-monitor: dispose')
  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE_PATH, methods: ['GET', 'POST'], requestBody: 'buffered',
    async fetch(request) {
      if (request.method === 'POST') {
        if (!isSameOriginPost(request, REQUIRED_HEADER)) return jsonResponse({ error: 'Forbidden' }, 403)
        return jsonResponse(await monitor.check())
      }
      return jsonResponse(monitor.status())
    },
  }), 'upstream-monitor: route')

  ctx.effect(() => {
    const initial = setTimeout(() => { monitor.check().catch(() => {}) }, 15000)
    const timer = setInterval(() => { monitor.check().catch(() => {}) }, 30 * 60 * 1000)
    if (typeof initial.unref === 'function') initial.unref()
    if (typeof timer.unref === 'function') timer.unref()
    return () => { clearTimeout(initial); clearInterval(timer) }
  }, 'upstream-monitor: schedule')
}
