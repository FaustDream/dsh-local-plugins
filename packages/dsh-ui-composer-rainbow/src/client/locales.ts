/**
 * 「彩虹边框」client 词典：zh/en 键并集必须完全一致（类型化注册的编译约束）。
 * @module dsh-ui-composer-rainbow/client/locales
 */

/** 词典命名空间（同时用作 LocaleNamespaceMap 的声明合并键）。 */
export const NS = 'ui-composer-rainbow'

/** 「彩虹边框」设置页全部文案键。 */
export type RainbowKey =
  | 'nav'
  | 'enable'
  | 'enableDesc'
  | 'period'
  | 'width'
  | 'unitPerLoop'
  | 'unitPx'
  | 'palette'
  | 'paletteRainbow'
  | 'paletteAurora'
  | 'paletteSunset'
  | 'palettePeach'
  | 'paletteOcean'
  | 'paletteCyberpunk'
  | 'paletteTheme'
  | 'side'
  | 'sideAll'
  | 'sideTop'
  | 'sideBottom'
  | 'reverse'
  | 'breathe'
  | 'glow'
  | 'glowDesc'
  | 'stateNote'
  | 'flow'
  | 'flowDesc'
  | 'flowOff'
  | 'flowSingle'
  | 'flowDual'
  | 'reset'

/** 中文文案。 */
export const zh: Record<RainbowKey, string> = {
  nav: '彩虹边框',
  enable: '启用效果',
  enableDesc: '沿聊天输入框边界流动的彩虹描边',
  period: '流动速度',
  width: '环带宽度',
  unitPerLoop: '秒/圈',
  unitPx: 'px',
  palette: '配色方案',
  paletteRainbow: '经典彩虹',
  paletteAurora: '极光青绿',
  paletteSunset: '日落橙紫',
  palettePeach: '蜜桃粉金',
  paletteOcean: '海洋蓝紫',
  paletteCyberpunk: '赛博霓虹',
  paletteTheme: '跟随主题',
  side: '显示位置',
  sideAll: '四边',
  sideTop: '仅顶边',
  sideBottom: '仅底边',
  reverse: '反向流动',
  breathe: '呼吸明暗',
  glow: '柔光外溢',
  glowDesc: '细线外再漾开一圈静态软光晕，暗色主题下过渡更柔和',
  stateNote: '会话运行时自动加速，等待审批时琥珀提醒，出错时红色警示',
  flow: '流动光点',
  flowDesc: '沿边框跑动的高光，让流动更容易看出来',
  flowOff: '关闭',
  flowSingle: '单光点',
  flowDual: '双光点',
  reset: '恢复默认',
}

/** 英文文案。 */
export const en: Record<RainbowKey, string> = {
  nav: 'Rainbow border',
  enable: 'Enable effect',
  enableDesc: 'A rainbow ring flowing along the composer border',
  period: 'Flow speed',
  width: 'Ring width',
  unitPerLoop: 's/loop',
  unitPx: 'px',
  palette: 'Color scheme',
  paletteRainbow: 'Rainbow',
  paletteAurora: 'Aurora',
  paletteSunset: 'Sunset',
  palettePeach: 'Peach',
  paletteOcean: 'Ocean',
  paletteCyberpunk: 'Cyberpunk',
  paletteTheme: 'Follow theme',
  side: 'Placement',
  sideAll: 'All sides',
  sideTop: 'Top only',
  sideBottom: 'Bottom only',
  reverse: 'Reverse flow',
  breathe: 'Breathing',
  glow: 'Soft glow',
  glowDesc: 'A static halo spilling past the ring — softer transitions in dark themes',
  stateNote: 'Speeds up while running, amber while awaiting approval, red on errors',
  flow: 'Flow highlight',
  flowDesc: 'A moving specular bead that makes the flow visible',
  flowOff: 'Off',
  flowSingle: 'Single bead',
  flowDual: 'Two beads',
  reset: 'Reset to defaults',
}
