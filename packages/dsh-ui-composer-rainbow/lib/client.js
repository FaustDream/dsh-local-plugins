window.__ModuleLoader__.load({id:`dsh-ui-composer-rainbow`,factory:e=>{var t={exports:{}},n=t.exports;Object.defineProperty(n,Symbol.toStringTag,{value:`Module`});let r=e("react"),i=e("@deepseek-ai/dsh-client-ui-primitives"),a=e("react/jsx-runtime");function o(e){return e.promptError||e.lastAgentError?`error`:e.running?`running`:`idle`}function s(e,t){return t===`error`?`error`:e?`attention`:t}function c(e){let t=e.useSession(o),n=e.useSessionStatus(t=>t.get(e.sessionId)?.pendingInteraction!==void 0),i=(0,r.useRef)(null),a=(0,r.useRef)(null);return(0,r.useEffect)(()=>{let e=s(n,t);e===`idle`?delete document.documentElement.dataset.crbState:document.documentElement.dataset.crbState=e},[t,n]),(0,r.useEffect)(()=>{let e=i.current;i.current=t===`running`,e===!0&&t===`idle`&&(document.documentElement.dataset.crbCelebrate=`1`,a.current!==null&&window.clearTimeout(a.current),a.current=window.setTimeout(()=>{delete document.documentElement.dataset.crbCelebrate,a.current=null},900))},[t]),(0,r.useEffect)(()=>()=>{a.current!==null&&window.clearTimeout(a.current),delete document.documentElement.dataset.crbState,delete document.documentElement.dataset.crbCelebrate},[]),null}let l=`dsh-ui-composer-rainbow/settings.module.css`;if(typeof document<`u`&&document.querySelector(`style[data-plugin-css=`+JSON.stringify(l)+`]`)===null){let e=document.createElement(`style`);e.dataset.plugin=`dsh-ui-composer-rainbow`,e.dataset.pluginCss=l,e.textContent=`._3Wpiiq_section{gap:var(--dsw-specific-spacing-4,16px);flex-direction:column;display:flex}._3Wpiiq_groupCard{gap:var(--dsw-specific-spacing-4,16px);padding:var(--dsw-specific-spacing-4,16px);border:1px solid var(--dsw-alias-border-l1);border-radius:14px;flex-direction:column;display:flex}._3Wpiiq_row{justify-content:space-between;align-items:center;gap:var(--dsw-specific-spacing-4,16px);display:flex}._3Wpiiq_rowText{gap:var(--dsw-specific-spacing-1,4px);flex-direction:column;min-width:0;display:flex}._3Wpiiq_label{font-size:var(--dsw-typography-font-size-body,14px);color:var(--dsw-alias-label-primary)}._3Wpiiq_desc{font-size:var(--dsw-typography-font-size-caption,12px);color:var(--dsw-alias-label-secondary)}._3Wpiiq_rangeRow{align-items:center;gap:var(--dsw-specific-spacing-3,12px);flex:1;max-width:260px;display:flex}._3Wpiiq_range{accent-color:var(--dsw-alias-button-info-fill);flex:1;min-width:0}._3Wpiiq_value{font-size:var(--dsw-typography-font-size-caption,12px);color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}._3Wpiiq_chipRow{gap:var(--dsw-specific-spacing-2,8px);flex-wrap:wrap;justify-content:flex-end;display:flex}._3Wpiiq_stackRow{gap:var(--dsw-specific-spacing-2,8px);flex-direction:column;display:flex}._3Wpiiq_chipGrid{gap:var(--dsw-specific-spacing-2,8px);grid-template-columns:repeat(3,minmax(0,1fr));display:grid}._3Wpiiq_chip{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2,transparent);color:var(--dsw-alias-label-secondary);font-size:var(--dsw-typography-font-size-caption,12px);cursor:pointer;border-radius:10px;align-items:center;gap:8px;padding:8px 10px;transition:border-color .2s,background .2s;display:inline-flex}._3Wpiiq_chip:hover{border-color:var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary)}._3Wpiiq_chipLabel{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}._3Wpiiq_swatch{border:1px solid var(--dsw-alias-border-l1);border-radius:50%;flex:none;width:16px;height:16px}._3Wpiiq_chipActive{border-color:var(--dsw-alias-button-info-fill);background:color-mix(in srgb, var(--dsw-alias-button-info-fill) 12%, transparent);color:var(--dsw-alias-label-primary-bluish);cursor:default}._3Wpiiq_resetRow{justify-content:flex-end;display:flex}._3Wpiiq_groupTitle{letter-spacing:.02em;color:var(--dsw-alias-label-secondary);margin:-2px 0 -6px;font-size:13px;font-weight:600;display:block}`,document.head.appendChild(e)}var u={chip:`_3Wpiiq_chip`,chipActive:`_3Wpiiq_chipActive`,chipGrid:`_3Wpiiq_chipGrid`,chipLabel:`_3Wpiiq_chipLabel`,chipRow:`_3Wpiiq_chipRow`,desc:`_3Wpiiq_desc`,groupCard:`_3Wpiiq_groupCard`,groupTitle:`_3Wpiiq_groupTitle`,label:`_3Wpiiq_label`,range:`_3Wpiiq_range`,rangeRow:`_3Wpiiq_rangeRow`,resetRow:`_3Wpiiq_resetRow`,row:`_3Wpiiq_row`,rowText:`_3Wpiiq_rowText`,section:`_3Wpiiq_section`,stackRow:`_3Wpiiq_stackRow`,swatch:`_3Wpiiq_swatch`,value:`_3Wpiiq_value`};let d=Object.freeze({enabled:!0,periodSec:4,widthPx:2,palette:`rainbow`,reverse:!1,side:`all`,breathe:!1,glow:!1,flow:2}),f=[`rainbow`,`aurora`,`sunset`,`peach`,`ocean`,`cyberpunk`,`theme`],p=[`all`,`top`,`bottom`],m=`dsh-ui-composer-rainbow.prefs`;function h(e){return typeof e==`number`&&Number.isFinite(e)?Math.min(2,Math.max(0,Math.round(e))):e===`off`?0:e===`subtle`||e===`single`?1:e===`vivid`||e===`dual`?2:d.flow}function g(e){let t=e??{},n=typeof t.periodSec==`number`&&Number.isFinite(t.periodSec)?Math.min(10,Math.max(1,Math.round(t.periodSec))):d.periodSec,r=typeof t.widthPx==`number`&&Number.isFinite(t.widthPx)?Math.min(6,Math.max(1,Math.round(t.widthPx))):d.widthPx;return{enabled:typeof t.enabled==`boolean`?t.enabled:d.enabled,periodSec:n,widthPx:r,palette:f.includes(t.palette)?t.palette:d.palette,reverse:typeof t.reverse==`boolean`?t.reverse:d.reverse,side:p.includes(t.side)?t.side:d.side,breathe:typeof t.breathe==`boolean`?t.breathe:d.breathe,glow:typeof t.glow==`boolean`?t.glow:d.glow,flow:h(t.flow)}}function _(){let e;try{e=JSON.parse(localStorage.getItem(m)??``)}catch{return{...d}}return g(e)}function v(e){localStorage.setItem(m,JSON.stringify(e)),y(e)}function y(e){let t=document.documentElement;e.enabled?delete t.dataset.crbOff:t.dataset.crbOff=`1`,t.dataset.crbPalette=e.palette,t.dataset.crbSide=e.side,e.breathe?t.dataset.crbBreathe=`1`:delete t.dataset.crbBreathe,e.glow?t.dataset.crbGlow=`1`:delete t.dataset.crbGlow,t.style.setProperty(`--dsh-crb-period`,`${e.periodSec}s`),t.style.setProperty(`--dsh-crb-width`,`${e.widthPx}px`),t.style.setProperty(`--dsh-crb-direction`,e.reverse?`reverse`:`normal`),t.dataset.crbFlow=String(e.flow)}let b={rainbow:`#38bdf8, #818cf8, #c084fc, #f472b6, #fb7185, #fb923c, #fbbf24, #a3e635, #34d399, #22d3ee, #38bdf8`,aurora:`#22d3ee, #34d399, #4ade80, #a7f3d0, #2dd4bf, #38bdf8, #818cf8, #22d3ee`,sunset:`#fbbf24, #fb923c, #f87171, #e879f9, #a855f7, #6366f1, #f97316, #fbbf24`,peach:`#fecaca, #fda4af, #f472b6, #fbcfe8, #fcd34d, #fdba74, #f9a8d4, #fecaca`,ocean:`#0ea5e9, #38bdf8, #818cf8, #6366f1, #22d3ee, #0ea5e9`,cyberpunk:`#00f0ff, #7b2ff7 28%, #ff2a6d 48%, #c800a8 62%, #00f0ff 78%, #d8feff 86%, #00f0ff 100%`,theme:`var(--dsw-alias-button-info-fill), color-mix(in srgb, var(--dsw-alias-button-info-fill) 65%, white), color-mix(in srgb, var(--dsw-alias-button-info-fill) 72%, #0ea5e9), color-mix(in srgb, var(--dsw-alias-button-info-fill) 70%, black), var(--dsw-alias-button-info-fill)`},x=[{value:`rainbow`,key:`paletteRainbow`},{value:`aurora`,key:`paletteAurora`},{value:`sunset`,key:`paletteSunset`},{value:`peach`,key:`palettePeach`},{value:`ocean`,key:`paletteOcean`},{value:`cyberpunk`,key:`paletteCyberpunk`},{value:`theme`,key:`paletteTheme`}],S=[{value:`all`,key:`sideAll`},{value:`top`,key:`sideTop`},{value:`bottom`,key:`sideBottom`}],C=[{value:0,key:`flowOff`},{value:1,key:`flowSingle`},{value:2,key:`flowDual`}];function w(e,t,n){let r={...e,...t};n(r),v(r)}function T({t:e}){let[t,n]=(0,r.useState)(_),o=n;return/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.section,children:/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.groupCard,children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.groupTitle,children:e(`nav`)}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.rowText,children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`enable`)}),/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.desc,children:e(`enableDesc`)})]}),/* @__PURE__ */ (0,a.jsx)(i.Switch,{checked:t.enabled,label:e(`enable`),onChange:e=>{w(t,{enabled:e},o)}})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.rowText,children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`period`)}),/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.desc,children:e(`stateNote`)})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.rangeRow,children:[/* @__PURE__ */ (0,a.jsx)(`input`,{className:u.range,type:`range`,min:1,max:10,step:1,value:t.periodSec,"aria-label":e(`period`),onChange:e=>{w(t,{periodSec:Number(e.currentTarget.value)},o)}}),/* @__PURE__ */ (0,a.jsxs)(`span`,{className:u.value,children:[t.periodSec,` `,e(`unitPerLoop`)]})]})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.rowText,children:/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`width`)})}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.rangeRow,children:[/* @__PURE__ */ (0,a.jsx)(`input`,{className:u.range,type:`range`,min:1,max:6,step:1,value:t.widthPx,"aria-label":e(`width`),onChange:e=>{w(t,{widthPx:Number(e.currentTarget.value)},o)}}),/* @__PURE__ */ (0,a.jsxs)(`span`,{className:u.value,children:[t.widthPx,` `,e(`unitPx`)]})]})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.rowText,children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`glow`)}),/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.desc,children:e(`glowDesc`)})]}),/* @__PURE__ */ (0,a.jsx)(i.Switch,{checked:t.glow,label:e(`glow`),onChange:e=>{w(t,{glow:e},o)}})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.stackRow,children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`palette`)}),/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.chipGrid,children:x.map(n=>/* @__PURE__ */ (0,a.jsxs)(`button`,{type:`button`,className:t.palette===n.value?`${u.chip} ${u.chipActive}`:u.chip,onClick:()=>{w(t,{palette:n.value},o)},children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.swatch,style:{background:`conic-gradient(from 0deg, ${b[n.value]})`},"aria-hidden":`true`}),/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.chipLabel,children:e(n.key)})]},n.value))})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.rowText,children:/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`side`)})}),/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.chipRow,children:S.map(n=>/* @__PURE__ */ (0,a.jsx)(`button`,{type:`button`,className:t.side===n.value?`${u.chip} ${u.chipActive}`:u.chip,onClick:()=>{w(t,{side:n.value},o)},children:e(n.key)},n.value))})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.rowText,children:/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`reverse`)})}),/* @__PURE__ */ (0,a.jsx)(i.Switch,{checked:t.reverse,label:e(`reverse`),onChange:e=>{w(t,{reverse:e},o)}})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.row,children:[/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.rowText,children:/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`breathe`)})}),/* @__PURE__ */ (0,a.jsx)(i.Switch,{checked:t.breathe,label:e(`breathe`),onChange:e=>{w(t,{breathe:e},o)}})]}),/* @__PURE__ */ (0,a.jsxs)(`div`,{className:u.stackRow,children:[/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.label,children:e(`flow`)}),/* @__PURE__ */ (0,a.jsx)(`span`,{className:u.desc,children:e(`flowDesc`)}),/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.chipRow,children:C.map(n=>/* @__PURE__ */ (0,a.jsx)(`button`,{type:`button`,className:t.flow===n.value?`${u.chip} ${u.chipActive}`:u.chip,onClick:()=>{w(t,{flow:n.value},o)},children:e(n.key)},n.value))})]}),/* @__PURE__ */ (0,a.jsx)(`div`,{className:u.resetRow,children:/* @__PURE__ */ (0,a.jsx)(`button`,{type:`button`,className:u.chip,onClick:()=>{let e={...d};n(e),v(e)},children:e(`reset`)})})]})})}let E=`ui-composer-rainbow`,D={nav:`彩虹边框`,enable:`启用效果`,enableDesc:`沿聊天输入框边界流动的彩虹描边`,period:`流动速度`,width:`环带宽度`,unitPerLoop:`秒/圈`,unitPx:`px`,palette:`配色方案`,paletteRainbow:`经典彩虹`,paletteAurora:`极光青绿`,paletteSunset:`日落橙紫`,palettePeach:`蜜桃粉金`,paletteOcean:`海洋蓝紫`,paletteCyberpunk:`赛博霓虹`,paletteTheme:`跟随主题`,side:`显示位置`,sideAll:`四边`,sideTop:`仅顶边`,sideBottom:`仅底边`,reverse:`反向流动`,breathe:`呼吸明暗`,glow:`柔光外溢`,glowDesc:`细线外再漾开一圈静态软光晕，暗色主题下过渡更柔和`,stateNote:`会话运行时自动加速，等待审批时琥珀提醒，出错时红色警示`,flow:`流动光点`,flowDesc:`沿边框跑动的高光，让流动更容易看出来`,flowOff:`关闭`,flowSingle:`单光点`,flowDual:`双光点`,reset:`恢复默认`},O={nav:`Rainbow border`,enable:`Enable effect`,enableDesc:`A rainbow ring flowing along the composer border`,period:`Flow speed`,width:`Ring width`,unitPerLoop:`s/loop`,unitPx:`px`,palette:`Color scheme`,paletteRainbow:`Rainbow`,paletteAurora:`Aurora`,paletteSunset:`Sunset`,palettePeach:`Peach`,paletteOcean:`Ocean`,paletteCyberpunk:`Cyberpunk`,paletteTheme:`Follow theme`,side:`Placement`,sideAll:`All sides`,sideTop:`Top only`,sideBottom:`Bottom only`,reverse:`Reverse flow`,breathe:`Breathing`,glow:`Soft glow`,glowDesc:`A static halo spilling past the ring — softer transitions in dark themes`,stateNote:`Speeds up while running, amber while awaiting approval, red on errors`,flow:`Flow highlight`,flowDesc:`A moving specular bead that makes the flow visible`,flowOff:`Off`,flowSingle:`Single bead`,flowDual:`Two beads`,reset:`Reset to defaults`},k=`crb-ring`,A=`crb-glow`,j=`crb-has-ring`,M=`crb-bead`,N=`dsh-ui-composer-rainbow`;function P(){let e=/* @__PURE__ */ new WeakSet,t=t=>{if(e.has(t)||(e.add(t),t.querySelector(`:scope > .${k}`)!==null))return;let n=document.createElement(`div`);n.className=A,n.dataset.plugin=N;let r=document.createElement(`div`);r.className=`crb-glow-band`,n.appendChild(r);let i=document.createElement(`div`);i.className=k,i.dataset.plugin=N;let a=document.createElement(`div`);a.className=`crb-conic`,i.appendChild(a);let o=document.createElement(`div`);o.className=`${M} crb-bead--a`,o.dataset.plugin=N;let s=document.createElement(`div`);s.className=`${M} crb-bead--b`,s.dataset.plugin=N,i.appendChild(o),i.appendChild(s),t.appendChild(n),t.appendChild(i),t.classList.add(j)},n=()=>{for(let e of document.querySelectorAll(`[data-composer-card]`))t(e)},r=0,i=new MutationObserver(()=>{r===0&&(r=requestAnimationFrame(()=>{r=0,n()}))});return i.observe(document.documentElement,{childList:!0,subtree:!0}),n(),()=>{i.disconnect(),r!==0&&(cancelAnimationFrame(r),r=0);for(let e of document.querySelectorAll(`.${k}, .${A}`))e.remove();for(let e of document.querySelectorAll(`.${j}`))e.classList.remove(j)}}function F(){let e=Object.entries(b).map(([e,t])=>`
/* 配色方案：${e}。 */
html[data-crb-palette="${e}"] [data-composer-card]::before {
  background: conic-gradient(from 0deg, ${t});
}

html[data-crb-palette="${e}"] [data-composer-card] .crb-conic,
html[data-crb-palette="${e}"] [data-composer-card] .crb-glow-band {
  background: conic-gradient(from 0deg, ${t});
}`).join(`
`);return`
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
  background: conic-gradient(from 0deg, ${b.rainbow});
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
  background: conic-gradient(from 0deg, ${b.rainbow});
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
  background: conic-gradient(from 0deg, 
    rgba(255,255,255,1) 0deg,
    rgba(255,255,255,0.55) 1.2deg,
    rgba(255,255,255,0.14) 7deg,
    rgba(255,255,255,0) 18deg,
    rgba(255,255,255,0) 334deg,
    rgba(255,255,255,0.05) 344deg,
    rgba(255,255,255,0.14) 352deg,
    rgba(255,255,255,0.45) 357deg,
    rgba(255,255,255,0.85) 359.2deg,
    rgba(255,255,255,1) 360deg);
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
  background: conic-gradient(from 0deg, ${b.rainbow});
  pointer-events: none;
}

${e}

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
`}let I=[`slots`,`locale`];function L(e){try{R(e)}catch(e){throw console.error(`[dsh-ui-composer-rainbow] client apply failed`,e),e}}function R(e){console.info(`[dsh-ui-composer-rainbow] client build 1.1.0 (flowing beads)`),e.effect(()=>{let e=P();return()=>{e()}},`ui-composer-rainbow: ring layer`),e.effect(()=>{let e=document.createElement(`style`);return e.dataset.plugin=`dsh-ui-composer-rainbow`,e.textContent=F(),document.head.appendChild(e),()=>{e.remove()}},`ui-composer-rainbow: stylesheet`),e.effect(()=>(y(_()),()=>{let e=document.documentElement;delete e.dataset.crbOff,delete e.dataset.crbPalette,delete e.dataset.crbSide,delete e.dataset.crbBreathe,delete e.dataset.crbGlow,delete e.dataset.crbFlow,e.style.removeProperty(`--dsh-crb-period`),e.style.removeProperty(`--dsh-crb-width`),e.style.removeProperty(`--dsh-crb-direction`)}),`ui-composer-rainbow: initial preferences`),e.effect(()=>e.locale.register(E,{zh:D,en:O}),`ui-composer-rainbow: dictionaries`);let t=e.locale.bind(E);e.slots.inject(`settings.section`,()=>e.slots.register({name:`settings.section`,id:`composer-rainbow`,order:90,label:()=>t(`nav`),locale:E},T)),e.slots.inject(`conversation.composer.dock`,()=>e.slots.register({name:`conversation.composer.dock`,id:`composer-rainbow-state`,order:90},c))}return n.apply=L,n.inject=I,n.rainbowCss=F,t.exports}});
//# sourceMappingURL=client.js.map