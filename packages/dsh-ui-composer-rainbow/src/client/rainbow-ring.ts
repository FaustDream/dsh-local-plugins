/**
 * 跑马灯的「旋转图层」接线：往宿主的输入框卡片里注入两层 DOM。
 *
 * 渐变只画一次，流动交给合成器——载体层 `.crb-ring` 用 mask 把渐变挖成卡片
 * 边缘的一圈色带（形状永远不动），色彩层 `.crb-conic` 是一张正方形锥形渐变
 * 绕卡片中心自转。柔光层 `.crb-glow > .crb-glow-band` 是静态光晕，不参与自转。
 *
 * 图层必须是正方形：扁矩形绕中心旋转只盖得住中心附近的一个窄扇区，
 * 卡片左右会露出底层渐变。正方形内切圆半径 = 边长/2 = 卡片宽度 ≥ 对角线一半。
 *
 * 所有类名带 crb 前缀，与原 dsh-ui-rainbowspeak 的 rs-* 图层互不识别、
 * 互不清理——两个插件可同时安装。
 *
 * @module dsh-ui-composer-rainbow/client/rainbow-ring
 */

/** 宿主的输入框卡片锚点（ui-conversation InputBar 的稳定标记）。 */
const CARD_SELECTOR = '[data-composer-card]'

/** 载体层类名：遮罩在这一层。 */
const RING_CLASS = 'crb-ring'

/** 色彩层类名：锥形渐变在这一层，自转。 */
const CONIC_CLASS = 'crb-conic'

/** 柔光层类名：blur 与挖洞 mask 在这一层，静态光晕。 */
const GLOW_CLASS = 'crb-glow'

/** 柔光带类名：环带遮罩与锥形渐变背景在这一层。 */
const GLOW_BAND_CLASS = 'crb-glow-band'

/** 挂在「已有旋转图层」的卡片上：让静态兜底的 ::before 退场。 */
const HAS_RING_CLASS = 'crb-has-ring'

/** 流光珠层：透明→白核→透明的彗星，随父层 mask 切成边带。 */
const BEAD_CLASS = 'crb-bead'
const BEAD_A_CLASS = 'crb-bead--a'
const BEAD_B_CLASS = 'crb-bead--b'

/** 宿主注入元素的归属标记。 */
const PLUGIN_ID = 'dsh-ui-composer-rainbow'

/**
 * 挂上旋转图层与柔光层。
 * 幂等：卡片已有图层就不重复注入；卡片被换掉则重挂到新卡片上。
 * @returns 卸载函数（移除注入的 DOM、断开观察）。
 */
export function mountRainbowRing(): () => void {
  const seen = new WeakSet<Element>()

  /** 给一张卡片装上旋转图层与柔光层。 */
  const attach = (card: Element): void => {
    if (seen.has(card)) return
    seen.add(card)
    if (card.querySelector(`:scope > .${RING_CLASS}`) !== null) return
    const glow = document.createElement('div')
    glow.className = GLOW_CLASS
    glow.dataset.plugin = PLUGIN_ID
    const band = document.createElement('div')
    band.className = GLOW_BAND_CLASS
    glow.appendChild(band)
    const ring = document.createElement('div')
    ring.className = RING_CLASS
    ring.dataset.plugin = PLUGIN_ID
    const conic = document.createElement('div')
    conic.className = CONIC_CLASS
    ring.appendChild(conic)
    // 两道流光珠：不同周期、相反方向，视觉位移立刻可辨。
    const beadA = document.createElement('div')
    beadA.className = `${BEAD_CLASS} ${BEAD_A_CLASS}`
    beadA.dataset.plugin = PLUGIN_ID
    const beadB = document.createElement('div')
    beadB.className = `${BEAD_CLASS} ${BEAD_B_CLASS}`
    beadB.dataset.plugin = PLUGIN_ID
    ring.appendChild(beadA)
    ring.appendChild(beadB)
    card.appendChild(glow)
    card.appendChild(ring)
    card.classList.add(HAS_RING_CLASS)
  }

  /** 扫一遍当前所有输入框卡片。 */
  const scan = (): void => {
    for (const card of document.querySelectorAll(CARD_SELECTOR)) attach(card)
  }

  let pending = 0
  const schedule = (): void => {
    if (pending !== 0) return
    pending = requestAnimationFrame(() => {
      pending = 0
      scan()
    })
  }
  const observer = new MutationObserver(schedule)
  observer.observe(document.documentElement, { childList: true, subtree: true })

  scan()

  return () => {
    observer.disconnect()
    if (pending !== 0) {
      cancelAnimationFrame(pending)
      pending = 0
    }
    for (const el of document.querySelectorAll(`.${RING_CLASS}, .${GLOW_CLASS}`)) el.remove()
    for (const el of document.querySelectorAll(`.${HAS_RING_CLASS}`)) el.classList.remove(HAS_RING_CLASS)
  }
}
