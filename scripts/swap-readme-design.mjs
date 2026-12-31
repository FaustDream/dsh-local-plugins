import fs from 'node:fs'
const file = 'packages/dsh-local-suite/README.md'
const lines = fs.readFileSync(file, 'utf8').split('\n')
// 定位设计段四条项目符号（以 "- `cordis.patch.yml`" 起、以 "- 套件自身的 Host 路由" 前一行止）
const start = lines.findIndex(l => l.startsWith('- `cordis.patch.yml`'))
const endMark = lines.findIndex((l, i) => i > start && l.startsWith('- 套件自身的 Host 路由'))
if (start < 0 || endMark < 0) { console.error('anchors not found', start, endMark); process.exit(1) }
const replacement = [
  '- `cordis.patch.yml` 用一个 insert 块插入十二个组件行：核心行 `local-suite → dsh-local-suite` 在前，其余十一行（`local-suite-sidebar / -session-move / -files / -skills / -effort / -market / -archive / -brief / -context / -prompt / -rewind`）各自 named 对应的工作区子包；billion-context 压缩门与重试策略等全局补丁行保持在组件行之外，关闭上下文组件行也不会复活全局覆盖。',
  '- 核心包 `client.js` 只做中枢：构造共享 hub（集成设置中枢、「小功能一览」总开关、侧边栏共享状态、@ 候选折叠状态、live-fs SSE 监听客户端与 `suite.liveWatch` 钩子），apply 只挂 `integrated-settings` 一个子插件；核心行随 bundle 立即加载、不依赖任何组件包。',
  '- 十一个组件行各带自己的 `client.js`，把域内特性挂成子插件并经 `require(\'dsh-local-suite-hub\')` 取共享状态：侧边栏行挂 sidebar-tidy / reference-collapse / conversation-tabs / entry-menu / rainbow 五个，文件行挂 workspace-show-files / file-editor 两个，其余行各挂一个；门控特性由各自 wrapper 按总开关即时挂载或卸载。十七个子插件全部保留原来的 `inject` 清单，某行缺失可选服务只暂停该行功能。其中归档会话管理由上游 `startArchiveClient(require)` 客户端打包产物内联而来，推理等级滑条由 `dsh-codex-effort-slider` 内联（0.1.219 的压缩门禁在宿主侧 `host-billion-context-gate.js`），会话简报侧栏由 `dsh-brief-sidebar` 0.9.91 的 client factory 原样内联，均保留上游的 apply 与清理函数。',
  '- 子插件通过共享的 `settingsTabs` 注册表把各自的设置面板贡献给同一个「集成设置」页面，避免多个顶层入口；「关于和更新」标签也由集成设置中枢渲染。',
  '- Host 半侧按域分布在各行的 `index.js`，每个宿主模块保留自己的 `ctx.inject(...)` 作用域：核心行 `host-upstream-monitor.js`（上游更新提醒）；会话移动行 `host-session-move.js`；文件行 `host-folder-list.js` / `host-folder-ops.js` / `host-archived-sessions.js` / `host-file-editor.js`（`live-fs.js` 的 SSE 客户端随文件行发布，同时供浏览器端 hub 复用）；技能行 `host-skill-manager.js` / `host-skill-market.js`（含 `skill-catalog.json`）；市场行 `host-market-updater.js` / `host-market-expand.js`（配 `host-market-expand-updater.mjs` 与 `host-market-expand-progress.ps1`）；归档行 `host-archive-manager.js` / `host-archive-tools-toggle.js`（宿主实现位于 `archive-manager/`）；简报行 `host-brief-sidebar.js`（包装上游 `brief-sidebar/index.mjs`）；上下文行 `host-billion-context.js` / `host-billion-context-gate.js`；提示词行 `host-prompt-rewriter.js`；回溯行 `host-rewind.js`（与提示词行共用 `suite-config.js` 的 `Config`）。`mountModule` 同时支持同步返回的清理函数与返回 Promise 的异步 `apply`（归档管理属于后者），清理函数挂到挂载作用域的 `effect` 上。某个模块缺依赖或挂载失败只跳过该模块，不影响其它模块。',
]
lines.splice(start, endMark - start, ...replacement)
fs.writeFileSync(file, lines.join('\n'))
console.log('replaced design bullets', start, endMark)
