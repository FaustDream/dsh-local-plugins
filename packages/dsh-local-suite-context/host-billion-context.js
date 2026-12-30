/**
 * dsh-local-suite — billion-context 0.1.219 host adapter & personal settings API.
 *
 * Mounts the upstream `bili-native` host plugin (./billion-context/dist/agent/
 * dsh-native.js) unchanged, and adds one suite-owned route
 * `/api/local-suite/billion-context` backing the「上下文压缩」settings tab.
 *
 * Personal threshold model (400K default, future-proof for 1M):
 *   - The UI threshold is a PERCENT of the model's native window (87.5% →
 *     350K on 400K, 875K on 1M). `compress.maxContextLimit` is a percent of
 *     the EFFECTIVE window (native minus output headroom), so the host converts
 *     `nativePct / (1 - outputHeadroomMaxPct)` before writing config.
 *   - `compress.outputHeadroomMaxPct` is lowered from 0.25 to 0.10 so a 400K
 *     window reserves at most 40K for output, leaving 360K effective; 97.22%
 *     of 360K = 350K. No hardcoded `modelContextLimit` — native window stays
 *     auto-detected, so the same setting scales to 1M automatically.
 * Host routes use json(status, body) from host-common.js.
 *   - `compress.nudgeGrowthTokens` is raised from the upstream 50k to 150k
 *     (300k for 1M), so ordinary growth folds are ~3x less frequent.
 *   - `compress.minPressureBenefitTokens` is raised to 40k to stop the
 *     "fold a few thousand tokens every time the line is touched" loop.
 *   - `dsh.contextTabLabel` defaults to「压缩账本」so the context ledger tab
 *     never collides with the installed `dsh-context` plugin's「上下文」tab.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { errorOf, isSameOriginPost, json, readJsonObject } from './host-common.js'
import { apply as upstreamApply } from './billion-context/dist/agent/dsh-native.js'

export const inject = ['tools', 'commands', 'agents', 'connection']
export const ROUTE_PATH = '/api/local-suite/billion-context'
export const REQUIRED_HEADER = 'x-local-suite-billion-settings'

export const PRESETS = Object.freeze({
  '400k': Object.freeze({
    label: '我的 400K（350K 触发）',
    thresholdPct: 87.5,
    nudgeGrowthTokens: 150000,
    minPressureBenefitTokens: 40000,
    emergencyPct: 99,
    contextTabLabel: '压缩账本',
  }),
  '1m': Object.freeze({
    label: '百万上下文（875K 触发）',
    thresholdPct: 87.5,
    nudgeGrowthTokens: 300000,
    minPressureBenefitTokens: 60000,
    emergencyPct: 99,
    contextTabLabel: '压缩账本',
  }),
  balanced: Object.freeze({
    label: '均衡（75% 触发）',
    thresholdPct: 75,
    nudgeGrowthTokens: 100000,
    minPressureBenefitTokens: 30000,
    emergencyPct: 95,
    contextTabLabel: '压缩账本',
  }),
})

export const OUTPUT_HEADROOM_PCT = 0.1

const DEFAULT_COMPRESS = Object.freeze({
  maxContextLimit: '97.22%',
  outputHeadroomMaxPct: OUTPUT_HEADROOM_PCT,
  nudgeGrowthTokens: 150000,
  minPressureBenefitTokens: 40000,
  emergencyThresholdPercent: '99%',
})

export function configPathOf(env = process.env) {
  if (env.BILI_CONFIG_FILE && env.BILI_CONFIG_FILE.includes(path.sep)) return env.BILI_CONFIG_FILE
  const base = env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config')
  return path.join(base, 'billion-context', 'billion-context.json')
}

export function stateDirOf(env = process.env) {
  const base = env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state')
  return path.join(base, 'billion-context')
}

export function proxyPortOf(env = process.env, stateDir = stateDirOf(env)) {
  if (Number(env.BILI_ZONE_PORT) > 0) return Number(env.BILI_ZONE_PORT)
  try {
    const zone = JSON.parse(fs.readFileSync(path.join(stateDir, 'port-zone.json'), 'utf8'))
    if (Number(zone?.lanes?.dsh) > 0) return Number(zone.lanes.dsh)
  } catch {}
  return 8787
}

export function readConfigFile(configPath = configPathOf()) {
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

export function writeConfigFile(configPath, data) {
  fs.mkdirSync(path.dirname(configPath), { recursive: true })
  const tmp = `${configPath}.local-suite-${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8')
  fs.renameSync(tmp, configPath)
}

export function parsePct(value, fallback) {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.endsWith('%') ? Number(value.slice(0, -1)) : Number.NaN
  return Number.isFinite(n) && n >= 45 && n <= 99 ? n : fallback
}

function nativePctOf(compress) {
  const effective = parsePct(compress?.maxContextLimit, 0)
  const headroom = Number(compress?.outputHeadroomMaxPct)
  const cap = Number.isFinite(headroom) && headroom >= 0 && headroom < 0.5 ? headroom : OUTPUT_HEADROOM_PCT
  return Math.round(effective * (1 - cap) * 100) / 100
}

function detectPreset(compress) {
  const pct = nativePctOf(compress)
  const growth = Number(compress?.nudgeGrowthTokens)
  if (pct === 87.5 && growth === 150000) return '400k'
  if (pct === 87.5 && growth === 300000) return '1m'
  if (pct === 75 && growth === 100000) return 'balanced'
  return 'custom'
}

function profileDirOf(env = process.env) {
  if (env.DSH_HOME) return path.join(env.DSH_HOME, 'profiles', 'desktop')
  return path.join(os.homedir(), '.dsh', 'profiles', 'desktop')
}

/** Read-only conflict scan — answers the user's "will this clash with my other plugins?" question. */
export function detectConflicts(env = process.env) {
  const dir = profileDirOf(env)
  let deps = {}
  try {
    deps = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))?.dependencies || {}
  } catch {}
  let patch = ''
  try {
    patch = fs.readFileSync(path.join(dir, 'cordis.patch.yml'), 'utf8')
  } catch {}
  const conflicts = []
  const known = [
    { id: 'dsh-live-compact', level: 'warn', detail: '竞争压缩引擎，与 bili 双压缩会破坏消息引用；如已安装请只保留一个。' },
    { id: 'dsh-mneme', level: 'warn', detail: '记忆整合插件会声明 purpose=compaction 重放对话，遮蔽 bili 的压缩历史。' },
  ]
  for (const item of known) {
    if (deps[item.id] || patch.includes(item.id)) conflicts.push({ id: item.id, ...item })
  }
  if (deps['dsh-context'] || patch.includes('dsh-context')) {
    conflicts.push({
      id: 'dsh-context-tab', level: 'ok',
      detail: '已安装 dsh-context（「上下文」标签页）；bili 的账本标签已自动改名为「压缩账本」，避免重名。',
    })
  }
  const nativeCompactionDisabled = patch.includes('id: compaction-basic') && /disabled:\s*true/.test(patch)
  conflicts.push({
    id: 'dsh-native-compaction', level: 'ok',
    detail: nativeCompactionDisabled
      ? 'DSH 官网原生压缩已由 bili-compaction-gate 在加载期接管（自动压缩关闭），无双压缩。'
      : 'DSH 官网原生自动压缩由 bili-compaction-gate 在加载期接管（preset 注入门），无双压缩。',
  })
  if (deps['dsh-rewind-plugin'] || deps['dsh-prompt-rewriter']) {
    conflicts.push({
      id: 'suite-siblings', level: 'ok',
      detail: '会话回溯与提示词增强已同批合入本地套件，共用 local-suite 配置命名空间，无压缩冲突。',
    })
  }
  return conflicts
}

async function reloadProxy(port, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(`http://127.0.0.1:${port}/__bili/config/reload`, {
      method: 'POST', signal: AbortSignal.timeout(2500),
    })
    return res.ok
  } catch {
    return false
  }
}

export function createBillionContextSettings({ configPath = configPathOf(), stateDir = stateDirOf(), fetchImpl = fetch } = {}) {
  function snapshot() {
    const raw = readConfigFile(configPath)
    const compress = raw.compress && typeof raw.compress === 'object' ? raw.compress : {}
    const dsh = raw.dsh && typeof raw.dsh === 'object' ? raw.dsh : {}
    const merged = { ...DEFAULT_COMPRESS, ...compress }
    const port = proxyPortOf(process.env, stateDir)
    const migrated = Object.keys(compress).length === 0
    return {
      configPath,
      compress: merged,
      dsh: { authoredCompaction: true, contextTab: true, contextTabLabel: '压缩账本', ...dsh },
      preset: detectPreset(merged),
      presets: PRESETS,
      proxyPort: port,
      migrated,
      conflicts: detectConflicts(),
      thresholdPct: nativePctOf(merged),
      outputHeadroomMaxPct: Number(merged.outputHeadroomMaxPct) || OUTPUT_HEADROOM_PCT,
    }
  }

  async function save(payload) {
    if (!payload || typeof payload !== 'object') throw new Error('invalid payload')
    const raw = readConfigFile(configPath)
    const compress = { ...DEFAULT_COMPRESS, ...(raw.compress && typeof raw.compress === 'object' ? raw.compress : {}) }
    const dsh = { ...(raw.dsh && typeof raw.dsh === 'object' ? raw.dsh : {}) }
    const headroom = Number.isFinite(Number(payload.outputHeadroomMaxPct)) && Number(payload.outputHeadroomMaxPct) >= 0 && Number(payload.outputHeadroomMaxPct) < 0.5
      ? Number(payload.outputHeadroomMaxPct) : OUTPUT_HEADROOM_PCT
    compress.outputHeadroomMaxPct = headroom
    let preset = payload.preset
    if (preset && preset !== 'custom' && PRESETS[preset]) {
      const effectivePct = Math.round(PRESETS[preset].thresholdPct / (1 - headroom) * 100) / 100
      Object.assign(compress, {
        maxContextLimit: `${effectivePct}%`,
        nudgeGrowthTokens: PRESETS[preset].nudgeGrowthTokens,
        minPressureBenefitTokens: PRESETS[preset].minPressureBenefitTokens,
        emergencyThresholdPercent: `${PRESETS[preset].emergencyPct}%`,
      })
      dsh.contextTabLabel = PRESETS[preset].contextTabLabel
    } else {
      preset = 'custom'
      const pct = Number(payload.thresholdPct)
      if (!Number.isFinite(pct) || pct < 50 || pct > 90) throw new Error('压缩阈值需在 50%–90% 之间')
      const effectivePct = Math.min(98, Math.round(pct / (1 - headroom) * 100) / 100)
      compress.maxContextLimit = `${effectivePct}%`
      const growth = Number(payload.nudgeGrowthTokens)
      if (!Number.isFinite(growth) || growth < 20000 || growth > 600000) throw new Error('增长步长需在 20000–600000 token 之间')
      compress.nudgeGrowthTokens = Math.round(growth)
      if (payload.minPressureBenefitTokens !== undefined) {
        const min = Number(payload.minPressureBenefitTokens)
        if (!Number.isFinite(min) || min < 0 || min > 200000) throw new Error('压力带最小收益需在 0–200000 token 之间')
        compress.minPressureBenefitTokens = Math.round(min)
      }
      const emergency = Number(payload.emergencyPct ?? 99)
      compress.emergencyThresholdPercent = `${Math.min(99, Math.max(Math.min(emergency, 99), Math.ceil(effectivePct + 1.8)))}%`
    }
    if (payload.contextTab !== undefined) dsh.contextTab = payload.contextTab !== false
    if (typeof payload.contextTabLabel === 'string' && payload.contextTabLabel.trim()) {
      dsh.contextTabLabel = payload.contextTabLabel.trim().slice(0, 40)
    }
    // Never hardcode `modelContextLimit`: leave the native window auto-detected,
    // so 400K today and 1M tomorrow scale from the same percentage threshold.
    delete compress.modelContextLimit
    writeConfigFile(configPath, { ...raw, compress, dsh })
    const reloaded = await reloadProxy(proxyPortOf(process.env, stateDir), fetchImpl)
    return { ...snapshot(), saved: true, reloaded, preset }
  }

  return { snapshot, save }
}

export function apply(ctx) {
  try {
    upstreamApply(ctx)
  } catch (error) {
    ctx.logger?.warn?.(`[dsh-local-suite] bili-native host apply failed: ${errorOf(error)}`)
    throw error
  }
  const api = createBillionContextSettings()
  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE_PATH, methods: ['GET', 'POST'], requestBody: 'buffered',
    async fetch(request) {
      if (request.method === 'POST') {
        if (!isSameOriginPost(request, REQUIRED_HEADER)) return json(403, { error: 'Forbidden' })
        try {
          const payload = await readJsonObject(request)
          return json(200, await api.save(payload))
        } catch (error) {
          return json(400, { error: errorOf(error) })
        }
      }
      return json(200, api.snapshot())
    },
  }), 'billion-context: settings route')
}
