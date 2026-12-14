/**
 * Composer rainbow 装饰插件，浏览器半（独立版，仅彩虹边框）。
 *
 * 给聊天输入框卡片（宿主稳定锚点 `[data-composer-card]`）注入一条沿边界持续
 * 流动的彩虹跑马灯边框，并提供设置页「彩虹边框」section 与会话状态桥。
 *
 * 样式表（一个 `<style data-plugin>` 标签）只承载静态结构；用户偏好与会话状态
 * 经 `<html>` 的 `data-crb-*` 标记与 `--dsh-crb-*` 变量实时下发，变更即时生效。
 *
 * 所有标记、类名、变量、keyframes、localStorage 键都带 crb 前缀，与原
 * dsh-ui-rainbowspeak 完全隔离：两者可同时安装，卸载其一不影响另一个。
 * 本插件不含桌面宠物，也不需要任何宿主侧服务。
 * @module dsh-ui-composer-rainbow/client
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots'
import { RainbowStateBridge } from './state-bridge.tsx'
import { RainbowSettingsSection } from './settings.tsx'
import { NS, en, zh, type RainbowKey } from './locales.ts'
import { applyPrefs, loadPrefs } from './preferences.ts'
import { PALETTE_STOPS } from './palettes.ts'
import { mountRainbowRing } from './rainbow-ring.ts'

/** 词典键合并进宿主 LocaleNamespaceMap。 */
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    [NS]: RainbowKey
  }
}

/**
 * 生成注入的样式表全文（配色方案段由 PALETTE_STOPS 展开）。
 * 渐变只画一次，流动交给合成器：载体层遮罩成边缘环带，色彩层正方形锥形渐变自转。
 * @returns 样式表文本。
 */
export function rainbowCss(): string {
  // 流光珠色标：透明 → 白核 → 透明的彗星。亮暗反差才是"流动感"的来源，
  // 均匀色环旋转时肉眼无法定位位移，加这道高光后立刻能看出水一样的流动。
  const beadStops = `
    rgba(255,255,255,1) 0deg,
    rgba(255,255,255,0.55) 1.2deg,
    rgba(255,255,255,0.14) 7deg,
    rgba(255,255,255,0) 18deg,
    rgba(255,255,255,0) 334deg,
    rgba(255,255,255,0.05) 344deg,
    rgba(255,255,255,0.14) 352deg,
    rgba(255,255,255,0.45) 357deg,
    rgba(255,255,255,0.85) 359.2deg,
    rgba(255,255,255,1) 360deg`
  const paletteBlocks = Object.entries(PALETTE_STOPS)
    .map(([name, stops]) => `
/* 配色方案：${name}。 */
html[data-crb-palette="${name}"] [data-composer-card]::before {
  background: conic-gradient(from 0deg, ${stops});
}

html[data-crb-palette="${name}"] [data-composer-card] .crb-conic,
html[data-crb-palette="${name}"] [data-composer-card] .crb-glow-band {
  background: conic-gradient(from 0deg, ${stops});
}`)
    .join('\n')
  return `
/* 默认变量：偏好服务在 <html> 上以内联样式覆盖。 */
:root {
  --dsh-crb-width: 2px;
  --dsh-crb-period: 4s;
  --dsh-crb-direction: normal;
  --dsh-crb-glow-extent: 14px;
  --dsh-crb-glow-blur: 5px;
  --dsh-crb-glow-opacity: 0.6;
  /* 流光珠周期：主珠快、次珠慢，方向相反。 */
  --dsh-crb-bead-a-period: 1.6s;
  --dsh-crb-bead-b-period: 2.6s;
}

/* 宿主输入框卡片（ui-conversation InputBar 的稳定 data 锚点）。 */
[data-composer-card] {
  position: relative;
}

/* 静态兜底：旋转图层还没挂上时，至少有一圈彩虹描边（不流动）。 */
[data-composer-card]::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: var(--dsh-crb-width);
  background: conic-gradient(from 0deg, ${PALETTE_STOPS.rainbow});
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  pointer-events: none;
  transition: filter 0.3s ease;
}

/* 卡片上已有旋转图层：静态兜底退场，避免两层色带叠加。 */
[data-composer-card].crb-has-ring::before {
  display: none;
}

/* ——— 旋转图层 ——— 载体层只管遮罩，色彩层正方形锥形渐变绕中心自转。 */
[data-composer-card] .crb-ring {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: var(--dsh-crb-width);
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  overflow: hidden;
  pointer-events: none;
}

[data-composer-card] .crb-conic {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 200%;
  aspect-ratio: 1 / 1;
  translate: -50% -50%;
  background: conic-gradient(from 0deg, ${PALETTE_STOPS.rainbow});
  animation: dsh-crb-spin var(--dsh-crb-period) linear infinite;
  animation-direction: var(--dsh-crb-direction);
  will-change: transform;
}

@keyframes dsh-crb-spin {
  to { transform: rotate(360deg); }
}

/* ——— 流光珠 ——— 父层 .crb-ring 已用 mask 挖成边带，这里的 200% 正方形
   锥形渐变只负责提供"透明→白核→透明"的高光，随父层遮罩落到 2px 细线上。
   只动 transform（合成器搬运），渐变只光栅化一次，不逐帧重绘。 */
[data-composer-card] .crb-bead {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 200%;
  aspect-ratio: 1 / 1;
  translate: -50% -50%;
  background: conic-gradient(from 0deg, ${beadStops});
  will-change: transform;
  backface-visibility: hidden;
  pointer-events: none;
}

[data-composer-card] .crb-bead--a {
  animation: dsh-crb-spin var(--dsh-crb-bead-a-period) linear infinite;
  animation-direction: var(--dsh-crb-direction);
  animation-delay: -0.4s;
}

[data-composer-card] .crb-bead--b {
  animation: dsh-crb-spin var(--dsh-crb-bead-b-period) linear infinite reverse;
  animation-delay: -1.3s;
  opacity: 0.72;
}

/* 流光强度门控：0 全关，1 只留主珠，2 双珠（缺省）。 */
html[data-crb-flow="0"] [data-composer-card] .crb-bead { display: none; }
html[data-crb-flow="1"] [data-composer-card] .crb-bead--b { display: none; }
[data-composer-card]:focus-within .crb-bead { opacity: 1; }

/* ——— 柔光层（静态光晕，默认隐藏，<html data-crb-glow> 点亮）——— */
[data-composer-card] .crb-glow {
  display: none;
}

html[data-crb-glow] [data-composer-card] .crb-glow {
  display: block;
  position: absolute;
  inset: calc(-1 * var(--dsh-crb-glow-extent));
  padding: var(--dsh-crb-glow-extent);
  border-radius: inherit;
  filter: blur(var(--dsh-crb-glow-blur));
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  pointer-events: none;
}

[data-composer-card] .crb-glow-band {
  position: absolute;
  inset: var(--dsh-crb-glow-extent);
  border-radius: inherit;
  padding: calc(var(--dsh-crb-width) + 2px);
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  opacity: var(--dsh-crb-glow-opacity);
  background: conic-gradient(from 0deg, ${PALETTE_STOPS.rainbow});
  pointer-events: none;
}

${paletteBlocks}

/* 显示位置：仅顶边。 */
html[data-crb-side="top"] [data-composer-card]::before,
html[data-crb-side="top"] [data-composer-card] .crb-ring {
  -webkit-mask: linear-gradient(180deg, #fff 0 var(--dsh-crb-width), transparent var(--dsh-crb-width));
  mask: linear-gradient(180deg, #fff 0 var(--dsh-crb-width), transparent var(--dsh-crb-width));
}

html[data-crb-side="top"] [data-composer-card] .crb-glow-band {
  -webkit-mask: linear-gradient(180deg, #fff 0 calc(var(--dsh-crb-width) + 2px), transparent calc(var(--dsh-crb-width) + 2px));
  mask: linear-gradient(180deg, #fff 0 calc(var(--dsh-crb-width) + 2px), transparent calc(var(--dsh-crb-width) + 2px));
}

/* 显示位置：仅底边。 */
html[data-crb-side="bottom"] [data-composer-card]::before,
html[data-crb-side="bottom"] [data-composer-card] .crb-ring {
  -webkit-mask: linear-gradient(180deg, transparent calc(100% - var(--dsh-crb-width)), #fff calc(100% - var(--dsh-crb-width)));
  mask: linear-gradient(180deg, transparent calc(100% - var(--dsh-crb-width)), #fff calc(100% - var(--dsh-crb-width)));
}

html[data-crb-side="bottom"] [data-composer-card] .crb-glow-band {
  -webkit-mask: linear-gradient(180deg, transparent calc(100% - var(--dsh-crb-width) - 2px), #fff calc(100% - var(--dsh-crb-width) - 2px));
  mask: linear-gradient(180deg, transparent calc(100% - var(--dsh-crb-width) - 2px), #fff calc(100% - var(--dsh-crb-width) - 2px));
}

/* 呼吸明暗。 */
@keyframes dsh-crb-breathe {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.55; }
}

html[data-crb-breathe] [data-composer-card]::before,
html[data-crb-breathe] [data-composer-card] .crb-ring,
html[data-crb-breathe] [data-composer-card] .crb-glow {
  animation: dsh-crb-breathe calc(var(--dsh-crb-period) * 2) ease-in-out infinite;
}

/* 会话运行中：流动加速。 */
html[data-crb-state="running"] [data-composer-card] {
  --dsh-crb-period: 1.2s;
  --dsh-crb-bead-a-period: 0.9s;
  --dsh-crb-bead-b-period: 1.4s;
}

html[data-crb-state="error"] [data-composer-card] {
  --dsh-crb-bead-a-period: 0.7s;
  --dsh-crb-bead-b-period: 1.1s;
}
html[data-crb-state="attention"] [data-composer-card] {
  --dsh-crb-bead-a-period: 2.8s;
  --dsh-crb-bead-b-period: 3.6s;
}
html[data-crb-state="attention"] [data-composer-card]::before,
html[data-crb-state="attention"] [data-composer-card] .crb-conic,
html[data-crb-state="attention"] [data-composer-card] .crb-glow-band {
  background: conic-gradient(from 0deg, #f59e0b, #fbbf24, #fcd34d, #f59e0b, #d97706, #f59e0b);
}

html[data-crb-state="attention"] [data-composer-card] .crb-conic {
  animation-duration: 3s;
}

/* 会话出错：红色警示配色 + 快速脉冲。 */
html[data-crb-state="error"] [data-composer-card]::before,
html[data-crb-state="error"] [data-composer-card] .crb-conic,
html[data-crb-state="error"] [data-composer-card] .crb-glow-band {
  background: conic-gradient(from 0deg, #ef4444, #f87171, #fca5a5, #ef4444, #dc2626, #ef4444);
}

html[data-crb-state="error"] [data-composer-card] .crb-conic {
  animation-duration: 1s;
}

@keyframes dsh-crb-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}

html[data-crb-state="attention"] [data-composer-card] .crb-ring,
html[data-crb-state="attention"] [data-composer-card] .crb-glow {
  animation: dsh-crb-pulse 2s ease-in-out infinite;
}

html[data-crb-state="error"] [data-composer-card] .crb-ring,
html[data-crb-state="error"] [data-composer-card] .crb-glow {
  animation: dsh-crb-pulse 1.2s ease-in-out infinite;
}

/* 回合完成庆祝：快转一圈并提亮回落。 */
@keyframes dsh-crb-celebrate {
  0% { opacity: 1; }
  40% { opacity: 1; }
  60% { opacity: 0.4; }
  100% { opacity: 1; }
}

html[data-crb-celebrate] [data-composer-card]::before,
html[data-crb-celebrate] [data-composer-card] .crb-ring,
html[data-crb-celebrate] [data-composer-card] .crb-glow {
  animation: dsh-crb-celebrate 0.9s ease-out 1;
}

html[data-crb-celebrate] [data-composer-card] .crb-conic {
  animation: dsh-crb-spin 0.9s linear 1;
}

/* 输入框聚焦时环更亮更饱和。 */
[data-composer-card]:focus-within::before,
[data-composer-card]:focus-within .crb-ring,
[data-composer-card]:focus-within .crb-glow-band {
  filter: brightness(1.25) saturate(1.15);
}

/* 总开关关闭：隐藏伪元素、旋转图层与柔光层。 */
html[data-crb-off] [data-composer-card]::before,
html[data-crb-off] [data-composer-card] .crb-ring,
html[data-crb-off] [data-composer-card] .crb-glow,
html[data-crb-off] [data-composer-card] .crb-bead {
  display: none;
}

/* 用户显式选用本插件就是为了"流动"，因此"减少动态效果"不再关掉核心流动，
   否则只剩一圈左右固定的死色。此模式下仅放慢光点、去掉呼吸/脉冲等附加动效。 */
@media (prefers-reduced-motion: reduce) {
  [data-composer-card] {
    --dsh-crb-period: 7s;
    --dsh-crb-bead-a-period: 3.4s;
    --dsh-crb-bead-b-period: 5s;
  }

  [data-composer-card] .crb-bead--b {
    opacity: 0.4;
  }

  /* 只停附加动效；.crb-conic 与 .crb-bead 保持流动。 */
  [data-composer-card] .crb-ring,
  [data-composer-card] .crb-glow {
    animation: none !important;
  }
}
`
}

/** style 标签的 data-plugin 标识。 */
const PLUGIN_ID = 'dsh-ui-composer-rainbow'

/** 构建标识。 */
const CLIENT_BUILD = '1.1.0 (flowing beads)'

/** 必需服务：slots 渲染接线 + locale 词典注册。 */
export const inject = ['slots', 'locale']

/**
 * Client plugin body：挂载样式表、下发初始偏好，注册 locale 词典、
 * 设置页 section 与会话状态桥。
 */
export function apply(ctx: Context): void {
  try {
    applyInner(ctx)
  } catch (error) {
    console.error('[dsh-ui-composer-rainbow] client apply failed', error)
    throw error
  }
}

function applyInner(ctx: Context): void {
  console.info(`[dsh-ui-composer-rainbow] client build ${CLIENT_BUILD}`)
  // 旋转图层：往输入框卡片注入载体层与色彩层。
  ctx.effect(() => {
    const dispose = mountRainbowRing()
    return () => { dispose() }
  }, 'ui-composer-rainbow: ring layer')
  // 样式表。
  ctx.effect(() => {
    const tag = document.createElement('style')
    tag.dataset.plugin = PLUGIN_ID
    tag.textContent = rainbowCss()
    document.head.appendChild(tag)
    return () => {
      tag.remove()
    }
  }, 'ui-composer-rainbow: stylesheet')
  // 初始偏好下发 + 卸载清理（只清自己的 crb 标记）。
  ctx.effect(() => {
    applyPrefs(loadPrefs())
    return () => {
      const root = document.documentElement
      delete root.dataset.crbOff
      delete root.dataset.crbPalette
      delete root.dataset.crbSide
      delete root.dataset.crbBreathe
      delete root.dataset.crbGlow
      delete root.dataset.crbFlow
      root.style.removeProperty('--dsh-crb-period')
      root.style.removeProperty('--dsh-crb-width')
      root.style.removeProperty('--dsh-crb-direction')
    }
  }, 'ui-composer-rainbow: initial preferences')
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ui-composer-rainbow: dictionaries')
  const t = ctx.locale.bind(NS)
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'composer-rainbow',
    order: 90,
    label: () => t('nav'),
    locale: NS,
  }, RainbowSettingsSection))
  ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
    name: 'conversation.composer.dock',
    id: 'composer-rainbow-state',
    order: 90,
  }, RainbowStateBridge))
}
