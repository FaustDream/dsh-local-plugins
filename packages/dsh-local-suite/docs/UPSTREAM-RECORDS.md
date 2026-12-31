# 上游功能与更新记录

这份记录是 `dsh-local-suite` 的「抄功能台账」。后续只要把别处的功能抄进这个插件，就在这里追加一条：**原功能提示词**（原文照录）、出处、合入到本插件的哪里。

用途：

1. **方便评估**：上游新增功能时，先看这里的原功能提示词，再决定要不要合入。
2. **同步修改**：上游出问题改了，可以按记录找到本套件里的对应实现同步修改。
3. **卸载原功能**：功能搬进来并验证后，原插件就可以卸载。

记录格式：原插件与版本 → 原功能提示词原文 → 原功能清单 → 合入位置。

## 2026-12-26　dsh-brief-sidebar 0.9.91 → 会话简报

- 原插件：`dsh-brief-sidebar` 0.9.91（npm），仓库 https://github.com/drscrewdriver/dsh-brief-sidebar ，MIT，作者 drscrewdriver
- 合入位置：`dsh-local-suite` → 子插件 `brief-sidebar` → 集成设置「会话简报」标签 / 「通用 → 小功能一览 → 会话简报侧栏」
- 原功能提示词（`dsh.plugin.json` 的 description 原文）：

> 会话简报侧栏页（brief）：把会话的 todo 列表（`todos` 投影的进展看板）、产物列表（`dshSummaryDeliverables` 投影的实时产出文件）、引用页签（技能 / 本会话召回 / 常驻槽位 / 回响，附「详细展示 ▾」与行内「查看详情 ▾」经深链打开 dsh-prime-memory 记忆库；回响页签列出本会话被 dsh-spirit 召回的回响段，并可经深链跳到星图与条目）一起渲染成右侧栏的一个「概要」tab，并遮蔽 DSH 官方那条 composer 上方的 todo 面板。只读展示，不做写回。

- 原功能提示词（`package.json` 的 description 原文）：

> DSH web plugin (dsh-better-sidebar consumer): render the session brief — the todo list (the `todos` projection board), the artifact list (a live produced-files feed, codeplan artifacts marked), a reference pane (skills / session recall / resident slots with a Details menu that deep-links into dsh-prime-memory's library) and an echo section fed by dsh-spirit's `spiritEcho` projection — as a summary tab in the right sidebar, and shadow the official composer-band todo panel so the board is the single visible carrier. Read-only.

- 原功能清单（README 摘要）：todo 列表 / 计划文件 / 产物列表 三个分区；引用分区（技能、记忆、搜索、回响）；`dshSummaryDeliverables`、`dshSummarySkillUsage`、`dshSummarySearchRef`、`dshSummaryPlanFiles` 四个投影；`/dsh-brief-sidebar/plan` 路由；优先挂 `dsh-better-sidebar`，缺席时回退宿主原生 `sidebarRightTabs`；遮蔽官方 composer 上方 todo 面板。
- 原配置开关（`Config`）：`showMemorySlots` 默认 false、`showMemoryRecall` 默认 true、`showSpiritEcho` 默认 true（合并后改存 `dsh-local-suite:brief-sidebar:v1`）。
- 版本差异：0.9.89 → 0.9.90 为 better-sidebar 服务生命周期修复（`betterSidebar` 走 inject scope、服务替换时清理旧注册并恢复原生兜底）；功能面无新增。
- 版本差异：0.9.90 → 0.9.91 仅 `engines.dsh` / peer 上界抬到 `<0.5.0-0` 与版本字面量，无功能代码变更；基线已对齐 0.9.91。

## billion-context 0.1.219 → 上下文压缩

- 原插件：`billion-context` 0.1.219（npm latest），仓库 https://github.com/ranxianglei/billion-context ，MIT，作者 ranxianglei
- 合入位置：`dsh-local-suite` → 子运行时 `billion-context`（`bili-native` 与 `bili-compaction-gate` 两个 host 入口，以及 `./cordis.patch.yml` 的 preset 注入门）→ 集成设置「上下文压缩」标签 / 「通用 → 小功能一览 → 上下文压缩」
- 原功能提示词（`package.json` 的 description 原文）：

> A context-compression plugin — small context windows (a 100K context is enough), 5x fewer tokens, month-long single sessions (billions of tokens), and compression quality — for all agents: pi, OpenCode, Codex, Claude Code, and more. billion-context is all you need.

- 原压缩说明（`docs/configuration.zh-CN.md`「软目标与弹性余量 #1122」与「为什么第一次压缩要到 200k 才触发？」要点原文）：

> 触发按增长区间不是绝对窗口位置：默认在开机内容之上增长 50k token 才触发第一次软压缩（`nudgeGrowthTokens` 恒定步长，与窗口大小无关）。强制线 `maxContextLimit` 默认 75% 只兜底，作用在「有效窗口」上；输出预留 `min(max_tokens, outputHeadroomMaxPct × 窗口)`，`outputHeadroomMaxPct` 默认 0.25。三层决策：增长层（绝对 token）、压力层（窗口百分比）、资格层（内核默认 45%）。建议用 `compress.modelContextLimit` 让原生窗口保持自动，改用 `maxContextLimit` 作为软目标。

- 个性化优化（相对上游默认）：
  - `compress.maxContextLimit` 由 75% 改为 **87.5%**（400K 窗口约 350K 触发，1M 窗口自动变为 875K），`compress.modelContextLimit` 留空跟随原生窗口，切百万上下文无需重设。
  - `compress.nudgeGrowthTokens` 由 50000 提高到 150000（百万上下文预设 300000），`compress.minPressureBenefitTokens` 提高到 40000，压制「到线就折、每次只折一点」的高频小压缩。
  - `dsh.contextTabLabel` 默认「压缩账本」，避开已安装的 `dsh-context`「上下文」标签；`dsh.contextTab` 可独立隐藏账本标签而不关闭压缩。
  - 套件新增 `/api/local-suite/billion-context`：读写 `~/.config/billion-context/billion-context.json` 的 `compress` / `dsh` 段（保留用户其他字段），保存后调 `POST /__bili/config/reload` 热重载；同时返回冲突检查清单（dsh-live-compact、dsh-mneme、dsh-context、原生压缩接管状态）。
- 上游 `dsh.bundle.patch.yml` 的处理：`compaction-basic auto:false`、`command-compact disabled:true`、四个 preset 的 `inject: [biliBasicCompactionPolicy]`、`llm-deepseek` / `llm-deepseek-account` 的 `retryPolicy` 已合入套件 `cordis.patch.yml`，并按当前 DSH 0.3.0-rc.5 的 preset 列表补上 `preset-chat`。

## dsh-prompt-rewriter 1.14.0 → 提示词增强

- 原插件：`dsh-prompt-rewriter` 1.14.0（npm latest），仓库 https://github.com/huaguoxingkong/dsh-prompt-rewriter ，MIT
- 合入位置：`dsh-local-suite` → 子插件 `prompt-rewriter` → 集成设置「提示词增强」标签 / 「通用 → 小功能一览 → 提示词增强」
- 原功能提示词（`package.json` 的 description 原文）：

> One-click prompt enhancement beside the DeepSeek Harness composer: rewrites a draft in place without sending it.

- 原功能清单（README 摘要）：输入框右侧鲸鱼尾巴一键原地改写草稿（不发送、可回退）；Codex 风格下一条提示词预测（`Tab` 填入草稿、`Esc` 忽略、`↻` / `Alt+↓` 换一条）；三套内置规则集（legacy / intent-first / workbuddy）与自定义规则；对话 / 图片 / 附件上下文独立开关；规则集快捷键与 `Ctrl+J` 切换菜单。
- 个性化优化：沿用桌面 profile 里原有的 `useCustomModel: true`、`enhanceProvider: magpie`、`enhanceModel: group/workbuddy`、`ruleSet: workbuddy` 作为合入默认；所有可写配置字段并入 `suite-config.js`，设置页改挂套件「提示词增强」标签，不再单独占 DSH 设置顶栏。

## dsh-rewind-plugin 0.30.2 → 会话回溯

- 原插件：`dsh-rewind-plugin` 0.30.2（npm），仓库 https://github.com/SiriLee/dsh-rewind ，MIT
- 合入位置：`dsh-local-suite` → 子插件 `rewind`（含 `lib/native` 原生检查点存储）→ 集成设置「会话回溯」标签 / 「通用 → 小功能一览 → 会话回溯」
- 原功能提示词（`package.json` 的 description 原文）：

> In-window conversation rewind with workspace file restore

- 原功能清单：按消息回退会话并恢复工作区文件检查点；`write` / `edit` / `apply_patch` 首次触碰前快照；自动清理过期快照；`/api/dsh-rewind/v1/preview`、`/commit`、`/candidates`、`/health` 契约路由；行内回退按钮与用户消息菜单入口；`uiOwner` 自动让位避免抢占其他行内按钮。
- 会话回溯错误提示本地化补丁（套件内联 `client.js`）：`contractErrorKey` 增补 `target-missing` / `session-not-found` 分支及 8 语种文案，使「消息已被上下文压缩折叠、不在当前可回退上下文面」显示明确原因，不再统一显示笼统的「回退未能完成」（`error.internal`）。上游独立包更新同步时需保留此段补丁。
- 0.29.0 → 0.30.2 吸收范围：宿主 `lib/index.js` 与 `lib/native` 五个平台 `store.node` 整体升到 0.30.2（含 GHSA-25cq 拒绝或失败写入不进检查点的 `stageFirstTouch` / `commitFirstTouch` / `discardFirstTouch` 契约，以及 GHSA-f5vp 父目录符号链接逃逸防护）；套件内联 `client.js` 保持 0.29.0 基线并保留上述本地化补丁，只定向合入 0.30.2 的 `discardBody`（`/candidates` 返回非 2xx 时先取消响应体，避免 `/dev/shm` 文件描述符累积）。

- 个性化优化：设置表单通过 `getRewindSettingsScope` 取 `configForms.get('local-suite')`（仅接受 `status==='ready'` 的作用域），用 `makeSettingsCardHook` 适配 DSH 0.3.0-rc.5 的 observable store；设置卡挂到套件「会话回溯」标签（页签注册独立于表单初始化，异常时给只读兜底），同时在插件详情页保留入口；`host-rewind.js` 把 plain 配置转成上游期望的 `.get()` 访问器。

## dsh-notify-me 1.28.19 → 消息提醒

- 原插件：`dsh-notify-me` 1.28.19（npm），仓库 https://github.com/chromoany/dsh-notify-me ，MIT，作者 chromoany
- 合入位置：`dsh-local-suite-notify-me`（组件行 `local-suite-notify-me`）→ 集成设置「通知提醒」标签 / 「通用 → 小功能一览 → 消息提醒」
- 原功能提示词（`package.json` 的 description 原文）：

> 离开 DSH 页面也能收到提醒：需要你操作 / 后台回复完成时发系统通知、标题标记与提示音，支持审批快捷裁决与外部推送，Web 版与桌面版均可用。

- 原功能清单：系统通知、标题标记与提示音；审批通知内的同意 / 拒绝快捷裁决（Service Worker 转发）；Windows 原生 Toast 与 macOS 原生通知辅助；点击通知唤起 DSH 窗口；左侧栏「待处理」面板与会话行静音；可选的宿主兜底推送与同源中转（网关凭据独立保存）；通知语言 / 事件 / 音量 / 自动消失 / 闲置判定 / 外部 Webhook 配置。
- 合入改造：客户端由 `scripts/build-client.mjs` 从上游 `lib/client.js` 生成，模块 id 改为 `dsh-local-suite-notify-me`，Service Worker 自注册同时识别新旧 id，原 `settings.section` 设置页改挂套件「通知提醒」标签，顶层按 `notifyMe` 总开关即时挂载/卸载；宿主 `lib/index.js`、`assets/`、`macos/` 与 `/__dsh-notify-me/*` 路由随包保留。原独立 bundle 停用。

## 既有合并来源（首次建档前已合入）

| 来源 | 基线 | 合入位置 |
| --- | --- | --- |
| `dsh-market-expand` | 1.4.4 | 插件市场 → 批量更新与 DSH 本体 |
| `@michengai/dsh-archive-manager` | 1.12.4 | 设置 → 归档会话（含归档对话工具） |
| `dsh-brief-sidebar` | 0.9.91 | 会话简报 → 右侧栏「概要」tab |
| `billion-context` | 0.1.219 | 上下文压缩 → 集成设置「上下文压缩」标签 |
| `dsh-prompt-rewriter` | 1.14.0 | 提示词增强 → 集成设置「提示词增强」标签 |
| `dsh-rewind-plugin` | 0.30.2 | 会话回溯 → 集成设置「会话回溯」标签 |
| `dsh-notify-me` | 1.28.19 | 消息提醒 → `local-suite-notify-me` 组件行 / 集成设置「通知提醒」标签 |

机制参考（未内联上游代码）：`dsh-classic-coding`、`dock-editor`。

## 上游同步取舍

- `@michengai/dsh-archive-manager` 1.12.0 → 1.12.4：1.12.4 修复 #155（安装、停用或卸载其他插件并热重载后，`archive_manager_workspaces` / `archive_manager_favorites` 域持续报 `is closed`），用 `ManagedDomainSlot` + `createWorkspaceDomainController` + `runWithManagedDomain` 管理域生命周期；1.12.1–1.12.3 只是 DSH 0.4.0 兼容验证。已替换 `archive-manager/workspace.js` 与 `host-install.js`，基线对齐 1.12.4。
- `dsh-codex-effort-slider` 2.0.6 → 2.0.8：2.0.7 是动画批量调速与手动档位排序，2.0.8 新增 Persistent ∞ 模式、设置分栏与星轨特效（`lib/client.js +1268/-109`）。本地 `packages/dsh-local-suite-effort/client.js` 是 2.0.6 深度中文化适配版，整包替换需重做汉化且装饰方向与界面减法规范相悖，维持 2.0.6 基线不吸收。
