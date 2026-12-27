# DSH 0.4.0-rc.1 内置能力与 dsh-local-suite 功能重叠审计

## 审计范围与路径约定

- 宿主：`C:\Users\Lynn\AppData\Local\Programs\DeepSeek Harness\resources\app.asar\dsh`。下文 `PKG/<包名>` 指 `...\app.asar\dsh\node_modules\@deepseek-ai\<包名>`，`DOC/user/...` 指 `...\app.asar\dsh\docs\user\...`，`BUNDLE` 指 `...\app.asar\dsh\dsh.bundle.patch.yml`。
- 插件：`packages/dsh-local-suite`（下文 `SUITE`）。19 项功能清单见 `SUITE/client.js:12-32` 的 `FEATURE_CATALOG`；16 个 Host 模块挂载顺序见 `SUITE/index.js:19-45`；总开关见 `SUITE/client.js:115-132` 的 `SUITE_SWITCH_DEFAULTS` 与 `SUITE/client.js:307-405` 的 `GeneralHints`。
- 方法：只读比对 `PKG/*/README.zh.md`、用户文档、`BUNDLE` 与 `SUITE` 源码；未改动插件源码、profile 或宿主文件。

## 结论摘要

19 项功能中：**A 完全被内置取代 0 项；B 部分重复需删减 8 项；C 仍无内置可保留 7 项；D 与内置冲突/重复但内置更弱 4 项**。DSH 0.4.0-rc.1 补齐了文件树浏览、归档、全文搜索、上下文占用显示、可配置压缩、更多菜单 Pin/收起、原生预览与插件版本更新回滚，但**没有**文件编辑/保存 UI、技能管理页与技能市场、收藏会话、移动会话到工作区、提示词增强、rewind 回退、@ 候选折叠和连续推理滑条。

优先处理顺序：先删 `market-updater` 的设置页与路由（内置 `ui-plugin-manager` 已覆盖版本检查、确认与失败重装原版本），再按 `sidebar-tidy` / `conversation-tabs` / `entry-menu` / `workspace-show-files` / `file-editor` / `archive-manager` / `brief-sidebar` 的删除清单逐项收敛；`billion-context` 与 `effort-slider` 属于「内置更弱、套件体验更强」，建议保留差异但改用官方扩展点、恢复被禁用的 `/compact`。

## 功能重叠总表

| # | 功能（子插件 id） | 结论 | DSH 0.4 内置对应与证据 | 差异与处置 |
| --- | --- | --- | --- | --- |
| 1 | 集成设置 + 关于和更新（`integrated-settings`） | C | 宿主仅提供 `settings.section` / `plugins.bundle.config` 扩展点，见 `PKG/dsh-client-ui-settings/README.zh.md`、`PKG/dsh-client-ui-settings-general/README.zh.md:68`；内置插件页自身就是设置归属面 | 套件是 19 项功能的统一设置入口并对照合并来源版本，内置无替代；须随下面删减项同步裁掉空标签与开关行 |
| 2 | 侧边栏整理（`sidebar-tidy`） | B | `PKG/dsh-client-ui-sidebar/README.zh.md:14,42,44,46,99`：56px 轨道、`sidebar.panellist` 面板行后「更多」按钮可 Pin / 取消固定 / 收起（仅隐藏导航行、内存态，插件管理入口始终显示）；`PKG/dsh-client-ui-layout/README.zh.md:65` 宽度持久化 | 删「插件栏显隐」与「对话标签显隐」，交给内置 Pin/收起；保留工作区隐藏（带撤销）、右侧栏指南卡/标签逐项隐藏、底部「更多」逐项与持久化 |
| 3 | @ 候选折叠（`reference-collapse`） | C | `PKG/dsh-client-ui-input-trigger/README.zh.md:12,28`：`/` 与 `@` 分组菜单、分组标题行下渲染候选项、键盘/指针选择，**无折叠或条数上限** | 每分组默认 5 项 + 展开剩余 + 键盘自动展开，属增强；内置无此能力 |
| 4 | 对话标签页管理（`conversation-tabs`） | B | `PKG/dsh-client-ui-conversation/README.zh.md:107,123`：`conversation.session.header.views.actions` 有注册项时显示「更多会话视图」按钮，菜单列头部之外 View，支持 **Pin / 收起**（内存态、不读 localStorage）、ResizeObserver 折叠溢出；blank Session 有意隐藏 View tabs（L123） | 删隐藏/固定标签与 `hiddenTabs`；保留改名、↑↓/拖动排序（改写 `options.order`）、当前会话/全局范围与本地持久化；空白新会话补标签栏与内置 L123 设计冲突，建议删除或默认关 |
| 5 | 更多菜单精简（`entry-menu`） | B | `PKG/dsh-client-ui-entry-customization/README.zh.md:14,31,33,68-69`：左栏/会话 View 标签/右栏起始页三个「更多」菜单均含「浏览更多插件」「创建你的插件」，左侧栏仅列未固定入口+固定控件，Pin 存内存；`PKG/dsh-client-ui-sidebar/README.zh.md:46` 侧栏面板 Pin/收起 | 「浏览/创建」隐藏无内置开关，保留；删「插件面板默认放入更多」子功能（与内置 Pin/收起重复，仅多一层重启持久化） |
| 6 | 文件夹预览 / 右键删除 / 归档对话（`workspace-show-files`） | B | `PKG/dsh-client-ui-sidebar-files/README.zh.md:12,30-38,56-88,110-119`：右侧栏「工作区文件」tab（`workspace.files` / Mod+P），目录树（按 Session 工作目录为根）、隐藏 `.` 条目眼睛、文件名/路径搜索、目录右键「本机显示位置 / 复制路径」，**已知限制 L110-119「只有列目录。没有内容搜索、产物过滤、拖拽或重命名」**；`PKG/dsh-api-workspace-files/README.zh.md`「`workspaceFiles` 不修改文件」；`PKG/dsh-client-ui-reference/README.zh.md:36,121` 文件目标「添加到对话」 | 目录树浏览/隐藏文件/排序/条数/行距设置与内置重复；删自建浏览面板与 `folder-list`，把新建/重命名/删除/目录添加到对话挂到内置文件树菜单；保留「显示当前工作区归档对话」（按 cwd 过滤，内置无） |
| 7 | 原生格式预览与文件编辑（`file-editor`） | B | `PKG/dsh-client-ui-sidebar-documentpreview/README.zh.md:12,39,78,85`：Markdown/代码/CSV/Office/PDF/HTML/图片/未知扩展纯文本回退；`PKG/dsh-client-ui-code-viewer/README.zh.md` 只读 CodeMirror；`PKG/dsh-tool-str-replace-editor/README.zh.md:12` 是模型用 `str_replace_editor` 工具，**不是用户侧编辑保存 UI** | 内置无用户侧编辑/保存/备份/版本冲突；保留编辑渲染器、工具栏「编辑」按钮、保存路由与冲突保护；删自建纯文本只读预览与「默认只读预览」设置，交回内置 documentpreview |
| 8 | 跨工作区移动会话（`session-move`） | C | `PKG/dsh-workspace/README.zh.md:96,211` 只有 `attachSession` / `detachSession` 两次写入底层 API；全 asar 无 `session_move` 工具、无 `/session-move` 命令、无移动 UI | 套件提供拖动手柄、虚拟分组、原子迁移与回滚、工具和命令；内置只有底层原语 |
| 9 | 彩虹输入框边框（`rainbow`） | C | 全 asar README 无同类描边/状态提醒特效 | 纯视觉增强，无内置对应 |
| 10 | 技能管理 + 技能市场 + 会话框技能选择器（`skills-manager`） | C | `PKG/dsh-client-ui-skill/README.zh.md:12,28`：`/` 建议选择或直接 `/name` 调用 skill，点击 `/name` 在右侧栏打开 `SKILL.md`，对话中显示 `Instructions` 卡片；`PKG/dsh-skill/README.zh.md`、`PKG/dsh-skill-filesystem/README.zh.md` 提供目录扫描与加载。**无技能管理页、收藏/标签/编辑/新建/删除 UI、无技能市场、无多选技能选择器** | 套件的插件页「技能」标签、SkillHub/SkillsMP/GitHub 市场、composer 多选 `/技能名` 选择器均为内置空白；与内置 `/` 菜单的差异是「多选 + 过滤器 + 收藏」 |
| 11 | 推理等级滑条（`effort-slider`） | D | `PKG/dsh-client-ui-model-selection/README.zh.md:14,34,44,70,123`：`/model` 与 composer 模型控件切换模型与推理（reasoning）强度，有离散「推理等级行」；`conversation.input.model.options` 槽可在模型与推理等级选项下方追加控件，`openPane` → `conversation.input.model.pane`；不允许任意输入强度 | 同一份 reasoning effort 设置，内置为离散列表行、无连续滑条；套件接管官方模型菜单 pane 状态机并带 17 项外观/粒子设置。建议：保留滑条体验但改走官方 `options`/pane 扩展点、删重复等级列表与菜单接管；或直接删滑条用内置 Effort 行 |
| 12 | 插件市场更新（`market-updater`） | B | `PKG/dsh-client-ui-plugin-manager/README.zh.md:50,56,81-87,138`、`PKG/dsh-plugin-manager/README.zh.md:60,204`：`listVersions` 逐版本检查 dist-tag/发布时间/预发布/弃用/兼容性；registry 包有版本区块、刷新检查、更新确认框、**失败时重装原版本**（L87）；`PKG/dsh-client-ui-settings-general/README.zh.md:42,120` 桌面端更新控件与更新渠道 | 内置已覆盖 `dshmarket` 这类 registry 包的检查、更新与回滚；删「插件市场更新」设置区块、host 路由与 `createUpdater` UI；仅保留 `dshmarket_update` 工具（内置无对应工具） |
| 13 | 插件市场速览（`market-peek`） | D | `PKG/dsh-client-ui-plugin-manager/README.zh.md:46` 组合包「概述」标签展示 `meta.detail` / README；`PKG/dsh-client-ui-plugin-market/README.zh.md:12,27-39` 实验性「发现」标签卡片、条目详情与 `meta.detail`→包 README→仓库 README 文档链；`PKG/dsh-plugin-market/README.md:27` 自定义索引 bundle 默认关闭 | 内置 README 预览不覆盖第三方 `dshmarket` 卡片点击；若仍使用 `dshmarket` 则保留，若迁移至内置「发现」市场可整项升为 A 删除 |
| 14 | 批量更新与 DSH 本体（`market-expand`） | D | `PKG/dsh-client-ui-plugin-manager/README.zh.md:81-87,138` 单插件 registry/Git 更新；`PKG/dsh-client-ui-settings-general/README.zh.md:42,49,120` 桌面端更新控件、当前版本与更新渠道 | 内置无批量更新、无本地 `link:` 插件快照升级、无 npm dist-tags 只读检查；保留批量与本地 link 维护，删「DSH 本体更新兜底 / 版本检查」与行内单插件更新按钮（交给内置插件管理器） |
| 15 | 归档会话管理 + 归档工具（`archive-manager`） | B | `PKG/dsh-client-ui-workspace/README.zh.md:14,57,83,189`、`PKG/dsh-workspace/README.zh.md:96,104,211`、`PKG/dsh-api-session-controller/README.zh.md:42,54,85`：会话行右键归档(600)/取消归档、置顶/重命名/分支/复制 ID、归档筛选（隐藏/全部/仅归档）、`ArchivedSessionGate` 阻止运行、`session_send_message` 拒绝已归档会话、`PKG/dsh-session-search-sqlite/README.zh.md` 全文搜索含归档 | 删重复的会话行归档/取消归档右键与只读归档列表视图、跨工作区移动（与 `session-move` 重复）；保留收藏、闲置批量归档+撤回、孤儿/已删除工作区残留清理、Markdown 预览、损坏日志诊断、批次日志、4 个 Agent 归档工具与热开关 |
| 16 | 会话简报侧栏（`brief-sidebar`） | B | `PKG/dsh-tool-todo/README.zh.md:12` composer 上方 Todo 面板；`PKG/dsh-client-ui-plan/README.zh.md:12` `/plan` 计划模式右侧边栏审阅；`PKG/dsh-client-ui-deliverables/README.zh.md:12` 回合末尾改动文件与交付文件卡片；`PKG/dsh-workspace-changes/README.zh.md:12`、`PKG/dsh-client-ui-trajectory/README.zh.md:12`、`PKG/dsh-session-stats/README.zh.md:12`、`PKG/dsh-session-turn-outline/README.zh.md:12`、`PKG/dsh-experimental-client-ui-stats/README.zh.md:12` 统计/轨迹/大纲；`PKG/dsh-client-ui-conversation/README.zh.md:103` 上下文占用圆环 | 套件以 `conversation.input.dock` 的 `id:'todo', priority:-1` 空实现**遮蔽官方 todo 面板**（`SUITE/client.js:21816-21842,22615`），该遮蔽必须删除；「进展 todo 看板」「产物列表」「计划文件」与内置重复，建议删减；保留「引用」分区（技能/记忆/搜索/回响，内置无） |
| 17 | 上下文压缩（`billion-context`） | D | `PKG/dsh-compaction-basic/README.zh.md:53-60,62-88`：可配 `thresholdRatio`（默认 0.9）、`headroomTokens`、`modelPolicies`（示例 0.7/4096）、`auto` 等全部参数；`PKG/dsh-command-compact/README.zh.md:12,28-50` `/compact` 默认随基础配置挂载、按需压缩并报告替换项数；`PKG/dsh-client-ui-conversation/README.zh.md:103` 上下文占用圆环 + token 构成面板；`PKG/dsh-token-meter/README.zh.md:12,28` | 冲突点：`SUITE/cordis.patch.yml` 设 `compaction-basic auto:false`、`command-compact disabled:true`，并由 `host-billion-context-gate.js` 抑制内置自动压缩；套件差异是按原生窗口 87.5%（350K@400K）、`nudgeGrowthTokens` 150K、`minPressureBenefit` 40K、增长防抖与「压缩账本」视图。建议恢复 `/compact`、不遮蔽内置上下文占用圆环；若保留策略层则保留 patch 中 `auto:false` 与 preset 注入门 |
| 18 | 提示词增强（`prompt-rewriter`） | C | 全 asar README 检索 `润色|重写|rewrite|enhance|提示词优化` 无内置提示词增强功能；`PKG/dsh-client-ui-goal/README.zh.md:28` 的 goal 编辑不是提示词改写 | 原地改写草稿、三套规则集、自定义规则、下一句预测均为内置空白 |
| 19 | 会话回溯（`rewind`） | C | `DOC/user/upgrade-guide/v0.3.0-alpha.1/client-ui-rewind-removed/guide.zh.md:3,12,14,16`：「实验性的 `@deepseek-ai/dsh-client-ui-rewind` bundle、`ctx.rewind` 服务与 rewind Remote 以及已发送消息下的撤回控件已移除」「已创建的 `origin: 'rewind'` 会话及其归档来源仍可正常读取」；0.4.0-rc.1 仅保留 `SessionOrigin = 'subagent' | 'side' | 'rewind'` 类型（`PKG/dsh-api-session-controller/lib/index.js:2864,2891`）与消息「分支」动作（`PKG/dsh-client-ui-chat/README.zh.md:112,148`）。全 asar 无该 bundle | 0.4 已移除实验 rewind，套件是唯一实现；按消息回退 + 工作区文件检查点恢复无内置对应 |

## 特别确认：15 个具体问题

| 确认项 | DSH 0.4 是否内置 | 证据（包名 / 行名 / 文档路径） | 套件差异 |
| --- | --- | --- | --- |
| 文件编辑/保存 | **否（仅模型工具与只读预览）** | `PKG/dsh-client-ui-sidebar-documentpreview/README.zh.md:12,39,78,85`；`PKG/dsh-client-ui-code-viewer/README.zh.md`；`PKG/dsh-api-workspace-files/README.zh.md`「`workspaceFiles` 不修改文件」；`PKG/dsh-tool-str-replace-editor/README.zh.md:12` 面向模型 | 用户侧「编辑」按钮、保存、`.bak`、版本冲突 409、草稿保留 |
| 文件夹浏览 | **是（只读）** | `PKG/dsh-client-ui-sidebar-files/README.zh.md:12,30-38,56-88,110-119` | 内置列目录 + 隐藏点文件 + 搜索，无新建/重命名/删除/目录引用 |
| 技能选择器/技能管理页 | **部分（调用有，管理与市场无）** | `PKG/dsh-client-ui-skill/README.zh.md:12,28`；`PKG/dsh-skill/README.zh.md` | 内置 `/` 单技能建议与右侧 `SKILL.md` 预览；无管理页、收藏/标签/编辑/新建/删除、市场与多选选择器 |
| 归档/收藏会话 | **部分（归档有，收藏无）** | `PKG/dsh-client-ui-workspace/README.zh.md:57,83,189`；`PKG/dsh-workspace/README.zh.md:96,104,211` | 内置归档/取消归档/归档筛选；无收藏、闲置批量归档、孤儿清理 |
| 会话搜索 | **是** | `PKG/dsh-client-ui-workspace/README.zh.md:83`（Mod+K 本地+Host 全文，含标题/提示/回复/思考/工具调用，归档结果可取消归档）；`PKG/dsh-session-search-sqlite/README.zh.md` | 套件 `archive-manager` 的标题+历史全文检索与筛选属重复 |
| 会话概要/统计 | **部分（分块有，概要聚合页无）** | `PKG/dsh-client-ui-session-panel/README.zh.md:12`；`PKG/dsh-session-stats/README.zh.md:12`；`PKG/dsh-session-turn-outline/README.zh.md:12`；`PKG/dsh-client-ui-trajectory/README.zh.md:12`；`PKG/dsh-experimental-client-ui-stats/README.zh.md:12`；`PKG/dsh-client-ui-conversation/README.zh.md:103` | 内置无 todo+产物+引用合一的「概要」tab，且套件遮蔽官方 todo dock |
| 重命名标签/多标签 | **部分（多标签有，重命名/排序无）** | `PKG/dsh-client-ui-conversation/README.zh.md:107,123` | 内置「更多会话视图」支持 Pin/收起（内存态）；无标签改名与排序持久化 |
| 插件 Discover 市场 | **是（实验性自定义索引 bundle）** | `PKG/dsh-plugin-market/README.md:12,27`；`PKG/dsh-client-ui-plugin-market/README.zh.md:12,27-39`；`PKG/dsh-client-ui-plugin-manager/README.zh.md:34,46` | 内置「发现」与自定义索引默认关闭；`dshmarket` 卡片速览仍只在套件，迁到内置后可删 |
| 上下文压缩/compact UI | **是（可配置压缩 + `/compact` + 占用圆环）** | `PKG/dsh-compaction-basic/README.zh.md:62-88`；`PKG/dsh-command-compact/README.zh.md:12,28-50`；`PKG/dsh-client-ui-conversation/README.zh.md:103` | 套件禁用 `/compact` 与自动压缩，改用 87.5% 原生窗口阈值与压缩账本 |
| rewind/回退 | **否（0.3.0-alpha.1 已移除）** | `DOC/user/upgrade-guide/v0.3.0-alpha.1/client-ui-rewind-removed/guide.zh.md:3,12,14,16`；`PKG/dsh-api-session-controller/lib/index.js:2864,2891` | 仅保留 `origin:'rewind'` 兼容读取；套件是唯一回退实现 |
| 提示词增强 | **否** | 全 asar README 无对应功能 | 套件独有 |
| 推理强度 UI | **是（离散列表行）** | `PKG/dsh-client-ui-model-selection/README.zh.md:14,34,44,70,123` | 内置无连续滑条、粒子与右键菜单 |
| 移动会话到其他工作区 | **否（仅底层 API）** | `PKG/dsh-workspace/README.zh.md:96,211` | 套件有拖动手柄、虚拟分组、`session_move` 工具与 `/session-move` |
| @ 提及折叠 | **否（分组但不折叠）** | `PKG/dsh-client-ui-input-trigger/README.zh.md:12,28` | 套件每组默认 5 项 + 展开剩余 |
| 更多菜单精简 | **否（无隐藏「浏览/创建」开关；侧栏面板有 Pin/收起）** | `PKG/dsh-client-ui-entry-customization/README.zh.md:14,31,33,68-69`；`PKG/dsh-client-ui-sidebar/README.zh.md:46` | 套件隐藏三处「浏览/创建」入口；侧栏面板默认进「更多」与内置 Pin/收起重复 |

## 应删 / 应删减项的具体删除范围

以下按 B / D 项逐一列出。凡涉及删除子插件，均需同步 `SUITE/client.js:12-32` `FEATURE_CATALOG`、`SUITE/client.js:115-132` `SUITE_SWITCH_DEFAULTS`、`SUITE/client.js:307-405` `GeneralHints`、`SUITE/client.js:32352-32409` 的 `gated` 映射、`SUITE/index.js` 对应 Host 模块、`SUITE/package.json` 的 `files`/描述、`SUITE/host-upstream-monitor.js` 对应上游条目，以及 `SUITE/tests/` 中对应断言（`client.mjs`、`suite-switches.mjs`、`organization.mjs`、`patch.mjs` 与同名功能测试）。

### B-1 `sidebar-tidy`（侧边栏整理）

- **client 工厂**：`make_sidebar_tidy`（`SUITE/client.js:723-1981`，push 于 L1981）。删 `state.hiddenTabs` / `hiddenPlugins`（L742、L765、L1189-1192、L1230、L1611-1613、L1663）、`suite.getHiddenConversationTabs` 桥（L1972-1973）、设置项「逐项：对话标签」「逐项：插件栏」。
- **设置项**：`SUITE/client.js:1958` 注册 tab `sidebar`（order 10「侧边栏与显隐」）保留但收窄；localStorage `dsh-sidebar-tidy:v1`、`dsh-sidebar-tidy:catalog` 保留；总开关 `visibility` 保留。
- **Host**：无；右键 `local-suite.sidebar-tidy.hide-workspace`（L1939-1955）保留。
- **cordis.patch.yml**：无改动。
- **保留差异**：工作区隐藏+撤销、右侧栏指南卡/标签逐项隐藏、底部「更多」逐项、重启持久化。
- **测试同步**：`SUITE/tests/client.mjs`、`SUITE/tests/suite-switches.mjs`、`SUITE/tests/hide-workspace.mjs`。

### B-2 `conversation-tabs`（对话标签页管理）

- **client 工厂**：`make_conversation_tabs`（`SUITE/client.js:2267-3221`，push 于 L3221）。删隐藏标签相关逻辑与设置项；建议一并删除或默认关闭 `installBlankTabs`（L2914-）与空白会话补标签栏（与 `PKG/dsh-client-ui-conversation/README.zh.md:123` 冲突）。保留改名、`options.order` 排序、当前会话/全局范围、localStorage `dsh-conversation-tabs:v1`（L2276）。
- **设置项**：总开关 `conversationTabs` 保留；侧栏隐藏标签行与 `hiddenTabs` 清单删除。
- **Host**：无。**cordis.patch.yml**：无。
- **测试同步**：`SUITE/tests/conversation-tabs.mjs`、`SUITE/tests/blank-header-tabs.mjs`、`SUITE/tests/client.mjs`、`SUITE/tests/suite-switches.mjs`。

### B-3 `entry-menu`（更多菜单精简）

- **client 工厂**：`make_entry_menu`（`SUITE/client.js:3225-3667`，push 于 L3667）。删 `PANEL_MORE_KEY = 'dsh-local-suite:panel-more:v1'`（L3232）、`panelMore` 读写与 `applyPanelMore`/`commitPanelMore`（L3328-3382）、设置项「插件面板默认放入更多」（L3253-3258、L3275-3280）及对应选中状态；保留 `STORAGE_KEY = 'dsh-local-suite:entry-menu:v1'`（L3231）与三处「浏览更多插件 / 创建你的插件」隐藏开关（L3249-3268）。
- **设置项**：`SUITE/client.js:3656` section `entry-menu`（tab sidebar, order 60）保留并收窄；总开关 `visibility` 保留。
- **Host**：无。**cordis.patch.yml**：无。
- **测试同步**：`SUITE/tests/entry-menu.mjs`、`SUITE/tests/client.mjs`、`SUITE/tests/suite-switches.mjs`。

### B-4 `workspace-show-files`（文件夹预览/右键删除/归档对话）

- **client 工厂**：`make_workspace_show_files`（`SUITE/client.js:3676-5225`，push 于 L5225）。删自建目录树浏览面板、隐藏文件/排序/条数上限/行距设置及 `SETTINGS_KEY = 'dsh-local-suite:folder-tree:v1'`（L3690）中的浏览类字段；把「＋新建」「重命名」「删除」「添加文件夹到对话」改挂到 `PKG/dsh-client-ui-sidebar-files` 的 `contextMenus`（file / directory 目标）；保留「显示当前工作区归档对话」（按 cwd 过滤归档面板与恢复打开）。
- **Host**：删 `SUITE/host-folder-list.js`（路由 `/api/local-suite/folder-list`，L16）；保留 `SUITE/host-folder-ops.js`（`/api/local-suite/folder-create|folder-rename|folder-delete`，L20-22）与 `SUITE/host-archived-sessions.js`（`/api/local-suite/workspace-archives`、`-restore`，L15-16）；`SUITE/index.js:20-22,25` 同步移除 `folder-list` 挂载。
- **设置项**：`SUITE/client.js:5089` section `folder-tree`（order 10）收窄；菜单开关、目录引用、右键删除、操作菜单开关、归档对话菜单开关保留；`SUITE_SWITCH` 的 `folderChat`、`workspaceArchives` 保留。
- **cordis.patch.yml**：无。
- **测试同步**：`SUITE/tests/host-folder-list.mjs` 删除；`SUITE/tests/host-folder-ops.mjs`、`SUITE/tests/host-archived-sessions.mjs`、`SUITE/tests/client.mjs`、`SUITE/tests/suite-switches.mjs` 更新。

### B-5 `file-editor`（原生格式预览与文件编辑）

- **client 工厂**：`make_file_editor`（`SUITE/client.js:5229-5939`，push 于 L5939）。删自建纯文本只读预览渲染器与「默认只读预览」设置，交回 `PKG/dsh-client-ui-sidebar-documentpreview` 的未知扩展纯文本回退；保留 `priority:'builtin'` 编辑器渲染器（L5832）、工具栏「编辑」按钮包装、「返回预览」、Ctrl/⌘+S、JSON 校验、`.bak` 与 409 冲突保护。
- **Host**：`SUITE/host-file-editor.js` 全部保留（`/api/local-suite/session-file`、`-save`，L26-27，`inject=['connection','fs','sessions','workspaceFiles']`）。
- **设置项**：`SUITE/client.js:5928` section `file-editor`（order 20）删「默认只读预览」，保留可编辑格式/备份/大小上限；`SETTINGS_KEY = 'dsh-local-suite:file-editor:v1'`（L5236）与 `fileEditor` 总开关保留。
- **cordis.patch.yml**：无。
- **测试同步**：`SUITE/tests/host-file-editor.mjs`、`SUITE/tests/client.mjs`、`SUITE/tests/suite-switches.mjs`。

### B-6 `market-updater`（插件市场更新）

- **client 工厂**：`make_market_updater`（`SUITE/client.js:13094-13227`，push 于 L13223）**整项删除**：含 `SUITE/client.js:13212` section `market-updater`（tab market, order 20「插件市场更新」）。
- **Host**：`SUITE/host-market-updater.js` 的 `createUpdater`、路由 `/api/market-update-helper`（GET status/check、POST 带 `x-market-update-helper: 1`）删除；仅保留 `dshmarket_update` 工具定义（status/check/update，update 前 `ctx.approval.request`）时可将其拆成独立最小工具模块；`SUITE/index.js` 对应挂载同步调整。
- **设置项 / 开关**：`FEATURE_CATALOG` 中 `market-updater` 项与 `/api/market-update-helper` 路由映射删除；`SUITE/client.js:702` 的 `market` tab 保留（供 `market-peek`、`market-expand`）。
- **cordis.patch.yml**：无。
- **测试同步**：`SUITE/tests/market-updater.mjs` 删除；`SUITE/tests/client.mjs`、`SUITE/tests/suite-switches.mjs` 更新。

### B-7 `archive-manager`（归档会话管理+归档工具）

- **client 工厂**：`make_archive_manager`（`SUITE/client.js:15637-15696`，push 于 L15671）保留；删内嵌 `SUITE/archive-manager/sidebar-entry.js` 的重复会话行「归档 / 取消归档 / 跨工作区移动」菜单项，保留收藏、闲置批量归档、孤儿/残留清理、按 cwd 过滤与目录打开；设置页（命名空间 `ui-workspace-archive-manager`，`SUITE/archive-manager/plugin-settings.js:1`）保留管理/清理/诊断页，删与内置重复的只读归档列表视图。
- **Host**：`SUITE/host-archive-manager.js`（`inject=[...upstreamInject,'connection']`）、`SUITE/host-archive-tools-toggle.js`（`/api/local-suite/archive-tools`）、`SUITE/host-archived-sessions.js` 保留；`SUITE/archive-manager/session-move.js`（22KB，跨工作区移动）与 `session-move` 重复，可收敛到单一实现。
- **设置项**：`archiveManager` 总开关与 `archiveTools` 热开关保留；`FEATURE_CATALOG` 保留。
- **cordis.patch.yml**：无。
- **测试同步**：`SUITE/tests/archive-manager.mjs`、`SUITE/tests/host-archived-sessions.mjs`、`SUITE/tests/client.mjs`、`SUITE/tests/suite-switches.mjs`。

### B-8 `brief-sidebar`（会话简报侧栏）

- **client 工厂**：`make_brief_sidebar`（`SUITE/client.js:15697-23009`，push 于 L22873）。**必须删除遮蔽官方 todo dock 的注册**：`registerTodoDockShadow`（L21832-21842，`slots.inject("conversation.input.dock", ...)` 以 `id:'todo', priority:-1, registrant:'dsh-brief-sidebar'` 注册空组件 `TodoDockShadow` 返回 `null`）及其调用 `ctx.effect(() => registerTodoDockShadow(ctx) ?? NOOP, ...)`（L22615）；同步移除 `TODO_CELL_ID` / `TodoDockShadow`（L21817-21822）、`SUITE/client.js:15675` 与 `SUITE/client.js:321` 文案中的「遮蔽官方 todo 面板」描述。建议一并删「进展 todo 看板」「产物列表」「计划文件」三个与内置重复的分区，仅保留「引用」（技能/记忆/搜索/回响）。
- **Host**：`SUITE/host-brief-sidebar.js`（`inject=[]`，仅包装上游）保留或随分区收敛；`/dsh-brief-sidebar/plan` 路由仅在保留计划文件分区时需要。
- **设置项**：`SUITE/client.js:22863` tab `brief-sidebar`（order 35）与 `BRIEF_SIDEBAR_SETTINGS_KEY = 'dsh-local-suite:brief-sidebar:v1'`（L15678）随保留分区收敛；`briefSidebar` 总开关保留。
- **cordis.patch.yml**：无。
- **测试同步**：`SUITE/tests/brief-sidebar.mjs`、`SUITE/tests/client.mjs`、`SUITE/tests/suite-switches.mjs`。

### D-1 `effort-slider`（推理等级滑条）

- **client 工厂**：`make_effort_slider`（`SUITE/client.js:9557-13093`，push 于 L13090）。删接管官方模型菜单 pane 状态机的部分（见注释 `SUITE/client.js:12438-12439`）与重复的推理等级列表，改用官方 `conversation.input.model.options` / `conversation.input.model.pane`（`PKG/dsh-client-ui-model-selection/README.zh.md:70`）；若决定不保留滑条，则整工厂删除，包括 `SUITE/client.js:13071` tab `effort-slider`（order 45）、17 项 schema 设置、`SUITE_SWITCH.effortSlider`。
- **Host**：无。**cordis.patch.yml**：无。
- **测试同步**：`SUITE/tests/effort-slider.mjs`、`SUITE/tests/client.mjs`、`SUITE/tests/suite-switches.mjs`。

### D-2 `market-peek`（插件市场速览）

- **client 工厂**：`make_market_peek`（`SUITE/client.js:13228-14362`，push 于 L14359），`SUITE/client.js:14348` section `market-peek`（tab market, order 10），localStorage `dsh-market-peek:mode`（L14310）。迁移到内置「发现」市场后整项删除；继续使用 `dshmarket` 则保留。
- **Host**：无。**cordis.patch.yml**：无。
- **测试同步**：`SUITE/tests/market-peek.mjs`、`SUITE/tests/client.mjs`、`SUITE/tests/suite-switches.mjs`。

### D-3 `market-expand`（批量更新与 DSH 本体）

- **client 工厂**：`make_market_expand`（`SUITE/client.js:14363-15636`，push 于 L15635），`SUITE/client.js:15624` section `market-expand`（tab market, order 30「批量更新与 DSH 本体」）。删「🖥 更新 DSH」「⟳ 检测更新」按钮与 DSH npm dist-tags 检查段（与 `PKG/dsh-client-ui-settings-general/README.zh.md:42,49,120` 桌面端更新控件/渠道重复），以及 `dshmarket` 分组标题栏的行内单插件更新按钮（交内置 `ui-plugin-manager`）；保留批量更新、本地 link 快照升级与回滚。
- **Host**：`SUITE/host-market-expand.js`（`inject=['webServer']`，路由 `/market-expand/*`，L1064-1065、L1115）、`SUITE/host-market-expand-updater.mjs`、`SUITE/host-market-expand-progress.ps1` 保留核心批量/link 流程，删 DSH 桌面端更新兜底与 dist-tags 查询分支。
- **设置项**：`marketExpand` 总开关保留；`SUITE/client.js:702` `market` tab 保留。
- **cordis.patch.yml**：无。
- **测试同步**：`SUITE/tests/market-expand.mjs`、`SUITE/tests/client.mjs`、`SUITE/tests/suite-switches.mjs`。

### D-4 `billion-context`（上下文压缩）

- **client 工厂**：`make_billion_context`（`SUITE/client.js:23010-23795`，push 于 L23794）；`SUITE/client.js:23772` tab `billion-context`（order 38「上下文压缩」）保留策略预设/阈值设置，删与 `PKG/dsh-client-ui-conversation/README.zh.md:103` 冲突的上下文占用显示接管，并停止调用 `conversation.view` id `bili-context`（L23779-23788）或明确其只是补充账本。
- **Host**：`SUITE/host-billion-context.js`（`inject=['tools','commands','agents','connection']`，路由 `/api/local-suite/billion-context` L32、L266，预设 `'400k'` thresholdPct 87.5 / nudgeGrowthTokens 150000 / minPressureBenefit 40000）、`SUITE/host-billion-context-gate.js`（`inject=[]`，抑制内置自动压缩）保留策略层时保留。
- **cordis.patch.yml**：**恢复 `- id: command-compact` 的 `disabled: true`**（即删除该 override 行），让内置 `/compact` 可用；若彻底放弃套件策略层，则同时删除 `compaction-basic auto:false`、5 组 `preset-*` 的 `inject: [biliBasicCompactionPolicy]`、`llm-deepseek` / `llm-deepseek-account` 的 `retryPolicy` override，并移除 `SUITE/host-billion-context.js`、`SUITE/host-billion-context-gate.js` 和 `SUITE/billion-context/`。
- **设置项 / 开关**：`billionContext` 总开关与 tab 随策略层保留或删除。
- **测试同步**：`SUITE/tests/billion-context.mjs`、`SUITE/tests/patch.mjs`、`SUITE/tests/client.mjs`、`SUITE/tests/suite-switches.mjs`。

## 保留项（C）与依据

| 子插件 | 保留依据 | 需要注意 |
| --- | --- | --- |
| `integrated-settings` | 宿主只提供 `settings.section` / `plugins.bundle.config` 扩展点，无统一本地工具设置页；「关于和更新」对照合并来源版本，内置无对应 | 随 B/D 项删减同步清理空 tab、总开关与文案 |
| `reference-collapse` | `PKG/dsh-client-ui-input-trigger/README.zh.md:12,28` 仅分组、无折叠 | 保持只改分组 `@` 菜单，不影响 `/` 命令菜单 |
| `session-move` | `PKG/dsh-workspace/README.zh.md:96,211` 只有 `attachSession`/`detachSession`，无 UI/工具/命令 | 与 `archive-manager/session-move.js` 收敛为单一实现 |
| `rainbow` | 内置无同类边框动效 | 纯外观，无重叠风险 |
| `skills-manager` | `/` 技能建议与 `SKILL.md` 预览有内置（`PKG/dsh-client-ui-skill/README.zh.md:12,28`），管理页/编辑/收藏/市场/多选选择器均无 | composer 选择器与内置 `/` 菜单的入口差异是多选与过滤，二者并存即可 |
| `prompt-rewriter` | 0.4.0-rc.1 无提示词增强 | `SUITE/suite-config.js` 的 volatile 字段仅供其设置页使用 |
| `rewind` | 0.3.0-alpha.1 已移除 experimental rewind bundle（`DOC/user/upgrade-guide/v0.3.0-alpha.1/client-ui-rewind-removed/guide.zh.md:12`） | 仅沿用 `origin:'rewind'` 读取兼容；与内置「分支」动作是不同能力 |

## 关键证据索引

| 证据 | 路径与行号 |
| --- | --- |
| 移除 rewind 的升级指南 | `DOC/user/upgrade-guide/v0.3.0-alpha.1/client-ui-rewind-removed/guide.zh.md:3,12,14,16` |
| 会话视图 / Pin / 收起 / 空白会话 / 上下文占用 | `PKG/dsh-client-ui-conversation/README.zh.md:103,107,123,129,229` |
| 侧栏面板「更多」与 Pin/收起 | `PKG/dsh-client-ui-sidebar/README.zh.md:14,42,44,46,99` |
| 三处「更多」菜单的浏览/创建入口 | `PKG/dsh-client-ui-entry-customization/README.zh.md:14,31,33,68-69` |
| 工作区文件树只读与限制 | `PKG/dsh-client-ui-sidebar-files/README.zh.md:12,30-38,56-88,110-119` |
| 原生文档预览与纯文本回退 | `PKG/dsh-client-ui-sidebar-documentpreview/README.zh.md:12,39,78,85` |
| 技能 `/` 调用与 `SKILL.md` 预览 | `PKG/dsh-client-ui-skill/README.zh.md:12,28` |
| 插件管理器版本检查、更新确认与失败重装 | `PKG/dsh-client-ui-plugin-manager/README.zh.md:46,50,56,81-87,138`；`PKG/dsh-plugin-manager/README.zh.md:60,204` |
| 实验性 Discover 自定义索引市场 | `PKG/dsh-plugin-market/README.md:12,27`；`PKG/dsh-client-ui-plugin-market/README.zh.md:12,27-39,67,68` |
| 桌面端更新控件与渠道 | `PKG/dsh-client-ui-settings-general/README.zh.md:42,49,120` |
| 归档、搜索、会话菜单动作 | `PKG/dsh-client-ui-workspace/README.zh.md:14,57,83,189`；`PKG/dsh-workspace/README.zh.md:96,104,211`；`PKG/dsh-api-session-controller/README.zh.md:42,54,85` |
| 计划 / Todo / 交付物 / 轨迹 / 统计 | `PKG/dsh-client-ui-plan/README.zh.md:12`；`PKG/dsh-tool-todo/README.zh.md:12`；`PKG/dsh-client-ui-deliverables/README.zh.md:12`；`PKG/dsh-client-ui-trajectory/README.zh.md:12`；`PKG/dsh-session-stats/README.zh.md:12`；`PKG/dsh-session-turn-outline/README.zh.md:12`；`PKG/dsh-experimental-client-ui-stats/README.zh.md:12` |
| 可配置压缩与 `/compact` | `PKG/dsh-compaction-basic/README.zh.md:53-60,62-88`；`PKG/dsh-command-compact/README.zh.md:12,28-50` |
| 模型与推理强度菜单 / 扩展槽 | `PKG/dsh-client-ui-model-selection/README.zh.md:14,34,44,70,123` |
| `@` / `/` 分组触发菜单 | `PKG/dsh-client-ui-input-trigger/README.zh.md:12,28` |
