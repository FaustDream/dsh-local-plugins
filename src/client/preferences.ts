/**
 * 偏好模型与下发：localStorage 持久化 + `<html>` 属性与 CSS 变量实时下发。
 *
 * 设置面板是唯一写入者（savePrefs 内同步 applyPrefs）；注入的样式表消费
 * `data-crb-*` 标记与 `--dsh-crb-*` 变量，两端经此文件解耦。
 * 读取按 durable 数据边界处理：逐字段校验并夹紧到合法区间，任何畸形 JSON
 * 或越界值回落默认项，绝不让坏数据进入渲染。
 *
 * 所有键名/标记都带 crb 前缀，与原 dsh-ui-rainbowspeak 完全隔离——
 * 两个插件可同时安装、互不干扰，卸载其一不影响另一个。
 * @module dsh-ui-composer-rainbow/client/preferences
 */

/** 配色方案（CSS 里每种方案一段 conic-gradient 色标；theme 跟随宿主品牌色）。 */
export type RainbowPalette = 'rainbow' | 'aurora' | 'sunset' | 'peach' | 'ocean' | 'cyberpunk' | 'theme'

/** 显示位置（CSS 里 mask 保留对应条带）。 */
export type RainbowSide = 'all' | 'top' | 'bottom'

/** 流光强度：0=关，1=单光点，2=双光点（不同速度/方向，制造液态流动感）。 */
export type FlowIntensity = 0 | 1 | 2

/** 全部用户偏好。 */
export interface RainbowPrefs {
  /** 总开关；关闭时样式表隐藏伪元素（不移除插件）。 */
  enabled: boolean
  /** 流动周期（秒/圈），夹紧 1-10。 */
  periodSec: number
  /** 环带宽度（px），夹紧 1-6。 */
  widthPx: number
  /** 配色方案。 */
  palette: RainbowPalette
  /** 反向流动。 */
  reverse: boolean
  /** 显示位置。 */
  side: RainbowSide
  /** 呼吸明暗叠加动画。 */
  breathe: boolean
  /** 柔光外溢：细线外再叠一层静态软光晕（暗色主题下硬边过渡更自然）。 */
  glow: boolean
  /** 流光强度：0=关，1=单光点，2=双光点。 */
  flow: FlowIntensity
}

/** 默认偏好。 */
export const DEFAULT_PREFS: Readonly<RainbowPrefs> = Object.freeze({
  enabled: true,
  periodSec: 4,
  widthPx: 2,
  palette: 'rainbow',
  reverse: false,
  side: 'all',
  breathe: false,
  glow: false,
  flow: 2,
})

const PALETTES: readonly RainbowPalette[] = ['rainbow', 'aurora', 'sunset', 'peach', 'ocean', 'cyberpunk', 'theme']
const SIDES: readonly RainbowSide[] = ['all', 'top', 'bottom']
const STORAGE_KEY = 'dsh-ui-composer-rainbow.prefs'

/**
 * 把任意来源的流光强度夹紧成 0/1/2（含字符串别名兼容）。
 * @param raw - 原始值。
 * @returns 合法强度。
 */
function clampFlow(raw: unknown): FlowIntensity {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(2, Math.max(0, Math.round(raw))) as FlowIntensity
  }
  if (raw === 'off') return 0
  if (raw === 'subtle' || raw === 'single') return 1
  if (raw === 'vivid' || raw === 'dual') return 2
  return DEFAULT_PREFS.flow
}

/**
 * 把任意来源的原始值夹紧成合法偏好（localStorage 回读的校验边界）。
 * @param raw - 未校验的原始值（JSON.parse 产物或任何形状）。
 * @returns 逐字段校验后的偏好；畸形字段逐个回落默认。
 */
export function clampPrefs(raw: unknown): RainbowPrefs {
  const source = (raw ?? {}) as Partial<Record<keyof RainbowPrefs, unknown>>
  const period = typeof source.periodSec === 'number' && Number.isFinite(source.periodSec)
    ? Math.min(10, Math.max(1, Math.round(source.periodSec)))
    : DEFAULT_PREFS.periodSec
  const width = typeof source.widthPx === 'number' && Number.isFinite(source.widthPx)
    ? Math.min(6, Math.max(1, Math.round(source.widthPx)))
    : DEFAULT_PREFS.widthPx
  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : DEFAULT_PREFS.enabled,
    periodSec: period,
    widthPx: width,
    palette: PALETTES.includes(source.palette as RainbowPalette)
      ? source.palette as RainbowPalette
      : DEFAULT_PREFS.palette,
    reverse: typeof source.reverse === 'boolean' ? source.reverse : DEFAULT_PREFS.reverse,
    side: SIDES.includes(source.side as RainbowSide)
      ? source.side as RainbowSide
      : DEFAULT_PREFS.side,
    breathe: typeof source.breathe === 'boolean' ? source.breathe : DEFAULT_PREFS.breathe,
    glow: typeof source.glow === 'boolean' ? source.glow : DEFAULT_PREFS.glow,
    flow: clampFlow(source.flow),
  }
}

/**
 * 从 localStorage 读取偏好。
 * @returns 夹紧后的偏好；无存储或 JSON 畸形时返回默认。
 */
export function loadPrefs(): RainbowPrefs {
  let raw: unknown
  try {
    raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '')
  } catch {
    return { ...DEFAULT_PREFS }
  }
  return clampPrefs(raw)
}

/**
 * 持久化偏好并立即下发到 `<html>`（写即生效）。
 * @param prefs - 已合法的偏好。
 */
export function savePrefs(prefs: RainbowPrefs): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
  applyPrefs(prefs)
}

/**
 * 把偏好下发到 `<html>`：布尔/枚举走 data 属性，数值走内联 CSS 变量。
 * @param prefs - 已合法的偏好。
 */
export function applyPrefs(prefs: RainbowPrefs): void {
  const root = document.documentElement
  if (prefs.enabled) delete root.dataset.crbOff
  else root.dataset.crbOff = '1'
  root.dataset.crbPalette = prefs.palette
  root.dataset.crbSide = prefs.side
  if (prefs.breathe) root.dataset.crbBreathe = '1'
  else delete root.dataset.crbBreathe
  if (prefs.glow) root.dataset.crbGlow = '1'
  else delete root.dataset.crbGlow
  root.style.setProperty('--dsh-crb-period', `${prefs.periodSec}s`)
  root.style.setProperty('--dsh-crb-width', `${prefs.widthPx}px`)
  root.style.setProperty('--dsh-crb-direction', prefs.reverse ? 'reverse' : 'normal')
  root.dataset.crbFlow = String(prefs.flow)
}
