# dsh-local-suite

本地工具合集的组件化 bundle：一个 DSH bundle 管理十四个可独立启停的 Cordis 组件行——集成设置中枢、侧边栏与界面、会话跨工作区移动、文件夹与文件编辑、网络收藏、技能管理与技能市场、推理等级滑条、批量更新与 DSH 本体、归档会话管理、会话简报侧栏、上下文压缩、提示词增强、会话回溯与消息提醒。每个组件行是工作区内的独立 npm 包，在插件页可单独启停；关闭后对应宿主能力、HTTP 路由、Agent 工具与客户端界面一并卸载。核心行承载集成设置中枢、上游更新提醒与共享开关状态，其余十三行都依赖核心行提供的 hub。浏览器中心已停用；原「文件添加到对话」及 `dsh-better-sidebar` 依赖已经移除。

| 组件行 | npm 包 | 启停影响范围 |
| --- | --- | --- |
| local-suite | dsh-local-suite | 集成设置中枢、「小功能一览」总开关、关于和更新、上游更新提醒、文件夹与技能文件的浏览器端共享监听客户端 |
| local-suite-sidebar | dsh-local-suite-sidebar | 侧边栏整理、@ 候选折叠、对话标签页管理、更多菜单精简、彩虹输入框边框 |
| local-suite-session-move | dsh-local-suite-session-move | 会话跨工作区移动（`session_move` 工具与 `/session-move` 命令） |
| local-suite-files | dsh-local-suite-files | 文件夹预览与文件编辑（目录列表 / 新建重命名删除 / 会话文件读写路由） |
| local-suite-web-crawler | dsh-local-suite-web-crawler | 多站点网络收藏（X / 知乎 / 小黑盒 / GitHub 点星）抓取、导出与右侧栏「收藏」面板（`web_crawl` / `x_bookmarks` 工具） |
| local-suite-notify-me | dsh-local-suite-notify-me | 消息提醒（系统通知、标题标记与提示音、审批快捷裁决、Windows 原生弹窗、各会话静音、外部推送） |
| local-suite-skills | dsh-local-suite-skills | 技能管理与技能市场（技能汇总与市场路由、`local_suite_skills` 工具） |
| local-suite-effort | dsh-local-suite-effort | 推理等级滑条 |
| local-suite-market | dsh-local-suite-market | 批量更新与 DSH 本体、插件市场展开区块 |
| local-suite-archive | dsh-local-suite-archive | 归档会话管理与归档对话工具开关 |
| local-suite-brief | dsh-local-suite-brief | 会话简报侧栏 |
| local-suite-context | dsh-local-suite-context | 上下文压缩接管与压缩门禁 |
| local-suite-prompt | dsh-local-suite-prompt | 提示词增强 |
| local-suite-rewind | dsh-local-suite-rewind | 会话回溯 |

## DSH 0.4 兼容与去重

DSH 0.4 内置了插件市场详情预览与版本更新、todo 面板和 `/compact`，本套件已移除重复实现：插件市场速览、插件市场更新区块与 `/api/market-update-helper` 路由、会话简报对官方 todo 面板的遮蔽，并恢复 `/compact`（原生自动压缩仍由 billion-context 门禁接管）。`dshmarket_update` 工具保留，供 Agent 免 UI 更新 `dshmarket`。内置推理等级仅提供离散等级行（位于 composer 模型按钮 / `/model` 菜单，且依赖模型目录的 reasoning 元数据），本套件保留「推理等级滑条」的连续滑条、右键面板与 17 项手感/外观设置。

针对 0.4 的 v3 工作区模型（Workspace 移除 `path`，改为 `defaultEnvironmentId` + `environments.mainDirectory()`；`WorkspaceFileScope.workspaceRoot` 改为 `roots`），已修复会话跨工作区移动、当前工作区归档对话、文件夹/文件/技能路径解析与冷会话文件编辑；宿主移除不存在的 `workspaces` inject，允许同名工作区分组。

| 功能 | 说明 |
| --- | --- |
| 跨工作区移动会话 | 左侧会话行拖动手柄直接拖到目标工作区 / 虚拟分组（优先复用归档管理器的安全迁移，支持驻留会话；否则仅冷会话）；另有 `session_move` 工具与 `/session-move` 命令 |
| 彩虹输入框边框 | 流动描边、会话状态提醒与设置 |
| 侧边栏整理 | 工作区、插件栏、对话标签、右侧边栏选项的整块 / 逐项显隐；右键工作区可直接「隐藏工作区」并带「撤销」提示 |
| @ 候选折叠 | 输入 `@` 时按分组只显示前几项（默认 5 项），点「展开剩余」查看全部；键盘继续向下会自动展开 |
| 文件夹预览 | 右键工作区文件夹，在当前会话右侧栏浏览该目录（含 dotfiles），并可新建文件/文件夹、重命名与删除条目，也可把文件夹作为引用加入对话；右键文件或文件夹可直接删除（二次确认）；右键选「显示当前工作区归档对话」只列出该工作区目录下的归档会话，可一键恢复并打开 |
| 技能管理 | 插件页「技能」标签：按项目技能（各工作区目录，显示路径）/ 全局技能分类，支持搜索、筛选、收藏、标签、启停、预览、编辑、新建、删除；会话框右下角另有「技能与连接」合并选择器，技能可多选并自动把 `/技能名` 写入输入框，自定义 MCP 可直接启停、拖动排序、隐藏或选中后写入调用要求；「+ 添加技能」下拉与「技能市场」内置 SkillHub 中文技能库（9.8 万）、WorkBuddy 公开市场归档、Skills 中文站 TOP100、48 条精选，以及 25 个热门/大厂官方/中文 GitHub 仓库一键添加（含 MiniMax、智谱 GLM、WorkBuddy、CodeBuddy、TRAE、Vercel、Google、Azure 等），数据去重清洗后按 8 个中文分类筛选，预览确认后安装到 `~/.dsh/skills` |
| 原生格式预览与文件编辑 | 右侧打开文件由 DSH 原生预览器按格式渲染（Markdown / CSV / 代码 / HTML / Office / PDF 等）；工具栏「编辑」按钮进入可编辑状态并保存（带版本冲突检查与 `.bak` 备份），「返回预览」回到原格式预览；纯文本格式默认只读预览，点「编辑」进入编辑态 |
| 对话标签页管理 | 会话「更多会话视图」→「管理标签页…」：重命名并用 ↑ / ↓ 或拖动 ⠿ 调整会话视图标签顺序；「当前会话」与「全局」两种互斥生效范围，设置保存在本机；打开新对话时顶部仍显示标签 |
| 更多菜单精简 | 把插件栏、右侧栏「更多工具」、会话「更多会话视图」三个「…」菜单里的插件市场入口（浏览 / 创建更多插件）默认收起，可在本地工具设置里逐项恢复 |
| 网络收藏（dsh-web-crawler） | 由原独立插件 `dsh-web-crawler` 整体迁入：右侧栏「收藏」页签展示 X（收藏与喜欢）、知乎、小黑盒、GitHub 点星四个页签，支持关键字搜索、手动同步与取消点星；左侧栏底部「收藏」入口按钮可在「本地工具设置 → 网络收藏」打开或关闭（右侧栏页签始终可用）；图片、Markdown / CSV / JSON 导出与登录态随包保存在组件包 `data/` 与 `output/` |
| 消息提醒（dsh-notify-me） | 由原独立插件 `dsh-notify-me` 1.28.19（MIT）整体迁入：离开页面也能收到「需要你操作」与「后台回复完成」的系统通知、标题标记与提示音，支持审批快捷裁决、Windows 原生弹窗、各会话静音与外部推送；设置并入「本地工具设置 → 消息提醒」，总开关在「通用 → 小功能一览 → 消息提醒」 |
| 批量更新与 DSH 本体 | 合并自 `dsh-market-expand`：退出 DSH 后批量更新全部 npm / GitHub 插件（更新前红绿灯风险分级、后端计划锁定、构建脚本许可勾选、两轮失败重试、启动自检自动回退、组合破坏检查与 PowerShell 进度窗）；本地 link 插件检测上游（npm 或 GitHub）、快照/git 合并升级与回滚（保留最近 3 份）；DSH 桌面端已下载更新包兜底安装；DSH npm dist-tags 只读版本检查。入口在「插件市场」标签的「批量更新与 DSH 本体」区块，以及 `dshmarket`「分组」页分组标题栏的「⬆ 更新全部」「🖥 更新 DSH」「⟳ 检测更新」与行内「⊞ 链接」。原配置与快照目录 `~/.dsh/market-expand` 沿用不丢；总开关关闭时会断开 MutationObserver、停轮询并清理所有注入按钮与浮层 |
| 归档会话管理（DSH Archive Manager） | 合并自 `@michengai/dsh-archive-manager` 1.12（Apache-2.0，上游 25 个宿主模块 + 客户端打包产物完整内联，LICENSE 保留在 `archive-manager/LICENSE`）：在「设置 → 归档会话」管理归档/恢复/收藏/永久删除与损坏日志诊断；支持标题与历史消息全文检索、项目/收藏/日期筛选、Markdown 预览；未归档页按闲置天数预览并批量归档（保护运行中、等待交互、已收藏、子代理/侧边栏来源），可撤回；检测并清理孤儿子代理、已删除工作区的残留会话；侧栏工作区/会话右键可收藏、归档、跨工作区移动、复制或打开目录；兼容 DSH 0.4.0 的工作区目录与单所有者会话规则，修复跨工作区移动失败时的回滚；新增 Agent 归档工具 `archive_list` / `archive_sessions` / `archive_history` / `archive_restore`，支持闲置试算 → 批量归档、批次日志、按批次预览与恢复、恢复后 24 小时冷却保护，跳过收藏/置顶/运行中/等待交互/活跃子代理/定时任务等会话，从不强停或删除。「通用 → 小功能一览 → 归档对话工具（Agent 工具）」可即时开关：关闭立即卸载四个工具并释放上下文，重新开启即恢复，无需重启；状态保存在 `~/.dsh/local-suite-archive-tools.json`（默认开启），不影响设置页手动归档与批次记录。「通用 → 小功能一览 → 归档会话管理」总开关关闭即整体卸载（含其异步清理），默认开启。上游新版动态见「关于和更新」 |
| 会话简报侧栏（dsh-brief-sidebar） | 合并自 `dsh-brief-sidebar` 0.9.91（MIT，drscrewdriver/dsh-brief-sidebar）：右侧栏「概要」tab 显示本会话的进展（todo 看板 + 计划文件）、产物列表与引用（技能 / 记忆 / 搜索 / 回响）；官方 todo 面板由 DSH 0.4 原生显示。只读展示。设置「会话简报」标签可关分区，总开关在「通用 → 小功能一览」 |
| 上下文压缩（billion-context） | 合并自 `billion-context` 0.1.219（MIT，ranxianglei/billion-context）：接管 DSH 原生压缩，按**原生窗口百分比**触发（默认 87.5%＝400K 下 350K，百万上下文自动 875K），增长步长由 50K 提到 150K、压力带最小回收 40K，显著减少频繁压缩；「上下文压缩」标签提供一键预设、阈值滑条、冲突检查与 bili 完整 Web 配置入口，保存后热重载。 |
| 提示词增强（dsh-prompt-rewriter） | 合并自 `dsh-prompt-rewriter` 1.14.0（MIT，huaguoxingkong/dsh-prompt-rewriter）：输入框鲸鱼尾巴原地改写草稿、三套规则集与自定义规则、下一条提示词预测；沿用你的 `magpie / group/workbuddy / workbuddy` 配置，设置在「提示词增强」标签。 |
| 会话回溯（dsh-rewind-plugin） | 合并自 `dsh-rewind-plugin` 0.30.2 宿主与原生检查点（MIT，SiriLee/dsh-rewind，客户端基于 0.29.0 并保留本地化补丁与 0.30.2 响应体取消补丁）：按消息回退会话并恢复工作区文件检查点，文件快照、自动清理与保留天数在「会话回溯」标签。 |
| 关于和更新（上游更新提醒） | 集成设置新标签「关于和更新」：把仿写并合并进来的上游插件集中列出（`dsh-market-expand`、`@michengai/dsh-archive-manager`、`dsh-brief-sidebar`、`billion-context`、`dsh-prompt-rewriter`、`dsh-rewind-plugin`，另附机制参考来源 `dsh-classic-coding` / `dock-editor`），只对照「我们合入的版本」与「上游最新版本」，**不抓取也不展示 Release 正文或更新日志**。有新版时置顶、整行高亮、显示「有更新」徽标和顶部提醒条；其余显示「已是最新」/「检查失败」，参考来源只显示上游最新版。Host 侧 `host-upstream-monitor.js` 启动后 15 秒首次检查、之后每 30 分钟自动检查一次，只取 npm `dist-tags.latest` 与 GitHub `tags` 的版本标签（不请求 Releases，因此连 Release 正文都不会下载）；本页每 15 秒同步缓存结果；「立即检查全部」可强制刷新，「只看有更新」可过滤列表；每行保留一个「去上游看新版」链接，看到提醒后可自行查看新版功能再决定是否合并 |

## 侧边栏整理

底部「工作区 / 插件 / 标签」三个快捷按钮改为可选开关：默认不显示，可在「本地工具设置 → 侧边栏与显隐」里勾选「在侧边栏底部显示『工作区 / 插件 / 标签』快捷按钮」打开，而这三项的显隐本身始终能在同一设置页统一设置。

底部「更多」菜单里的「设置」入口始终可见、不可隐藏：逐项列表不列出它，运行时切换与菜单应用都会跳过它。取消「记住上次的显示 / 隐藏状态」后，刷新或重启会回到默认的全部显示状态，而该复选框本身保持未勾选，不会又变回勾选。

在左侧工作区行右键（或点行尾「⋯」）选 **隐藏工作区**，会立即收起该工作区及其会话，并同步写入「本地工具设置 → 侧边栏与显隐 → 逐项：工作区」的隐藏列表；同时弹出带 **撤销** 的提示条，可立即恢复。错过提示条时仍可在该列表重新勾选或点「全部显示」。它只影响侧边栏显示，不改动会话或工作区注册，与归档管理器的「归档工作区」不同；关闭「通用」里的「显隐与更多菜单」总开关后，该菜单项一并撤下。

「本地工具设置 → 侧边栏 → 逐项：右侧边栏（指南卡片 / 标签页）」可逐项隐藏右侧边栏里的指南入口卡片和已打开的标签页，按 `data-sidebar-right-guide-entry` / `data-sidebar-right-tab` 生成样式规则，React 重渲染也不会把隐藏项带回来；隐藏指南卡片时会连同外层卡片容器（flex 子项）一起隐藏，隐藏标签页时会连同整个标签芯片一起隐藏，不会在卡片之间或标签栏留下空白占位；点「全部显示」恢复。
列表显示的是右侧边栏里的可读名称（如「工作区文件」「上下文」「新建终端」「用量」），不再直接显示 `@deepseek-ai/...` 等插件键：优先读取界面上的卡片标题，其次按条目 locale 解析，并把已识别的名称缓存下来；之前按插件键保存的隐藏项仍会继续生效。
卡片标题直接从 `ctx.sidebarRightTabs.guide()` 取（与右侧边栏「开始」页同源），右侧边栏未打开时也能列全；集成设置里的勾选框统一换成圆角胶囊开关（`SuiteSwitch`）。

左侧会话列表的「展开其余 N 个会话」原本每次只多显示 5 条，会话一多就要连点几十次，实际展不开；现在点一次就会自动连续展开该工作区全部剩余会话，并同步把该工作区的已归档对话一并显示（只作用于当前工作区，不会把其他工作区的归档全部灌进侧栏；若宿主仍无法在侧栏列出归档，会自动打开右侧栏的「工作区归档对话」面板，可逐条恢复并打开）。该按钮也不会再被当成可隐藏的工作区列进「逐项：工作区」，以前误存进隐藏列表的记录会在加载时自动清除；点「收起」仍恢复原生折叠。

## @ 候选折叠

在输入框输入 `@` 后，候选菜单会按「文件与文件夹 / 子智能体 / 对话」分组，每组默认只显示前 5 项，其余折叠起来，避免会话很多时一直往下滚。每组末尾有「展开剩余 N 项」/「收起」按钮，点按不打断输入焦点；键盘方向键继续向下走到折叠项时会自动展开该组，隐藏项仍留在 DOM 中，因此键盘索引与 `aria-activedescendant` 不会错位。每次重新输入 `@` 会恢复折叠。

条数可在 **本地工具设置 → 通用 → @ 候选折叠** 中选择 3 / 5 / 8 / 10 项或「不折叠」，也可在「小功能一览」里关掉总开关恢复原生列表。该菜单只对带分组标题的 `@` 候选生效，`/` 命令菜单不受影响。

## 对话标签页管理

在会话顶部「更多会话视图」菜单里打开 **管理标签页…**。可改名的会话视图标签都可以改名（Enter 或失焦即生效，Esc 取消，清空名称或改回原生名称即恢复默认名），也可以用每行的 ↑ / ↓ 或拖动 ⠿ 调整顺序；DSH 把「对话」视图固定在首位，这一行显示 📌 固定标记、不提供改名和上移。DSH 的 `conversation.view` 是列表槽，按 `order` 升序渲染，因此本功能通过改写槽项的 `options.order` 并触发宿主槽刷新实现真实排序，不动 DOM 也不改他人组件。

DSH 原生在空白的新会话里不显示顶部视图标签栏；本功能补一条同风格的标签栏（挂在 `conversation.header` 槽锚点之后、Hero 内容之上），沿用已改的名称、顺序和「逐项 / 整块隐藏」设置。点任意非「对话」标签都会直接在新会话内渲染该 `conversation.view` 注册项对应的组件（云枢、智能路由、用量、编队等，后续新注册的标签自动支持，无需逐个适配）；只有真正依赖会话数据的视图会显示「对话开始后查看」提示。所选标签同时会在发出首条消息、原生 `[data-conversation-tabs]` 出现后转发给原生标签完成切换，并撤下补的标签栏；视图覆盖层按标签栏底边与底部输入块顶边实测对齐，选中视图期间把 Hero 内容块压到列底，视图占满两者之间的全部空间，切回「对话」或会话进入 active 阶段后立即还原。

窗口顶部有 **当前会话 / 全局** 两个互斥的生效范围，同一时刻只有一种生效：切到「当前会话」时应用当前会话自己保存的名称与顺序（按会话 ID 分别保存），切到「全局」时应用全局保存的名称与顺序；切换范围会立即应用对应范围，另一份配置保留但不生效。「恢复默认」只清除当前生效范围的名称与顺序。所有配置写入 localStorage，插件停用、热更新卸载时会把本插件写过的 `label` 与 `order` 还原为宿主原生值，重新启用后再按保存的设置套用。管理窗口支持焦点陷阱与 Esc 关闭，输入框草稿只在对应标签的宿主名称真的变化时才重置。

## 更多菜单精简

DSH 原生的插件入口「浏览更多插件」「创建更多插件」由 `entry-customization` 注册在三个槽位里：左侧插件栏、右侧栏「更多工具」、会话「更多会话视图」。本插件在渲染时把这两行从这三个菜单里收起，**默认全部隐藏**，但只隐藏入口本身——已安装的插件入口、其他菜单项（包括上面的「管理标签页…」）都不受影响，也不改动任何其他插件。

需要时在 **本地工具设置 → 通用 → 更多菜单精简** 里按区域逐项打开（恢复浏览 / 恢复创建，共六项），或点「恢复默认」重新全部收起。设置写入 localStorage，刷新与重启后仍生效；如果某次 DSH 升级改变了菜单渲染方式，隐藏会安全地不生效，菜单回到原样而不是报错。

## 插件页「技能」标签

在 DSH 插件页的「连接器」标签后新增「技能」标签。它从 Host `ctx.skills.snapshot()` 和本地技能目录汇总技能，以当前会话的工作区作为「当前项目」，自动识别其 `.dsh/skills` / `.agents/skills`（项目级）与 `~/.dsh/skills` / `~/.agents/skills`（全局级），显示名称、描述、范围、来源、调用状态、路径与校验提示。常见操作都已接上：

- 搜索 / 状态、范围（全部 / 项目 / 全局 / 当前项目）与来源筛选 / 排序 / 分页；
- 收藏、标签、备注（保存在 localStorage）；
- 详情抽屉：查看并编辑 `SKILL.md` 正文；
- 切换 `disable-model-invocation` 与 `user-invocable` frontmatter；
- 复制名称 / 路径、打开所在目录、复制为新技能、从已有技能根目录新建、删除；
- 修改前自动备份：单文件技能写同名 `.bak`；目录型（bundle）技能把整个目录（含 `SKILL.md` 与全部资源文件）复制到同级的 `<目录名>.bak` 目录；备份必须落在该技能的规范备份位置，备份失败时不会继续改写或删除；
- 删除默认需要二次确认（可在技能设置里关闭）；删除或改写后可从通知里的「恢复」用备份还原（目录型技能整目录还原，资源文件一并回来），目标已重新出现时需要重新加载并确认版本；
- 技能路径必须位于当前技能根目录白名单内，且只能是 `*.md` / `*.markdown` 或 `SKILL.md`；bundled / runtime / 无文件 / 不在目录中的技能为只读，不能改写、复制、删除或恢复；指向白名单根之外的符号链接技能也为只读，白名单不会因发现的符号链接目标而扩大；
- 保存、启停、删除与恢复都带版本校验，版本过期、缺失或目标已存在时返回 409 并提示重新加载。

管理功能参考了 Claude Code Skills、VS Code Agent Skills、OpenAI Codex、Cursor Rules、Devin Customizations、SkillsMP 与 PromptHub 的常见做法。远程市场、自动安装、团队策略与评测统计依赖外部服务，第一版未做。

## 会话框技能与连接选择器

会话输入框右下角（模型选择器左侧）的选择器把「技能」和「连接」合并在一个按钮里，打开后顶部有「技能 / 连接」两个页签。

- 技能：支持搜索、按「全部 / 当前项目 / 全局 / 收藏」筛选，可连续多选；勾选后立刻以 `/技能名` 写入输入框，取消勾选会移除对应 token，输入框中的 token 变化也会同步回选择状态，图标上的角标显示当前已选技能数量。面板用宿主 `conversation.input.right` 槽和 `inputActions` 写入草稿（含引用 chip 的草稿走整段写入），不依赖 DOM 操作。
- 连接：只列出用户配置的自定义 MCP 服务（不显示 DSH 官方连接），显示已开启 / 已关闭 / 启动失败，并可直接开关；开启本地命令（stdio）类 MCP 前会先在行内确认。开关与「插件 → 连接器」中自定义 MCP 的开关等价，即时生效并作用于所有会话。MCP 行左侧有拖动手柄，可拖动调整顺序，也可聚焦后用上、下方向键移动；排序保存在本机，常用 MCP 可放在最前面，且不会改变连接开关状态。面板只通过 `/api/local-suite/connectors` 与 `/api/local-suite/connector-toggle` 读写状态，不接触连接配置与密钥。
- MCP 显示与调用：每个自定义 MCP 行提供「隐藏」和「选中调用」两个动作。隐藏只写入浏览器本地的显示偏好，把该 MCP 从列表移走，可通过「显示隐藏项（数量）」查看并「取消隐藏」；它不影响连接开关。已开启的 MCP 可勾选，勾选后把 `【请调用MCP:服务名】` 写入输入框，要求助手直接调用该 MCP 的工具；取消勾选、清空或停用该 MCP 时移除调用要求。未开启或启动失败的 MCP 需先开启再勾选。

在「本地工具设置 → 技能功能」里可关闭「会话框显示技能与连接选择器」。

## 集成设置

原来的「侧边栏设置」总入口已改名为 **本地工具设置**。设置页与插件详情页都只出现一个集成页面，内部以小标签组织；胶囊顺序固定（通用 → 侧边栏与显隐 → 文件夹与文件 → 网络收藏 → 技能功能 → 通知提醒 → 提示词增强 → 会话简报 → 上下文压缩 → 彩虹边框 → 推理等级滑条 → 插件市场 → 关于和更新，启用会话回溯时插在提示词增强后），并以等宽六列网格排布，切换标签只改变高亮，胶囊位置不随点击或插件加载先后变动：

- 侧边栏
- 侧边栏与显隐（所有显隐类设置集中于此：左侧工作区/插件栏/对话标签、右侧边栏逐项隐藏、以及三个「…」更多菜单的插件入口精简）
- 通用（会话拖动手柄开关；「小功能一览」每项说明右侧带一个默认开启的总开关，可随时关掉不用的功能：显隐与更多菜单、会话标签页改名排序、添加文件夹到对话、当前工作区归档对话、文件原生预览与编辑、技能管理与技能市场、@ 候选折叠、批量更新与本地插件维护、归档会话管理、会话简报侧栏、上下文压缩、提示词增强、会话回溯、网络收藏、消息提醒、归档对话工具）
- 文件夹与文件（文件夹预览 + 文件编辑合并于一页：菜单开关、目录引用、隐藏文件、排序、条数上限、行距、操作菜单开关、右键菜单显示删除；纯文本默认只读预览、可编辑格式、备份、大小上限）
- 网络收藏（左侧栏底部「收藏」入口按钮的显示开关；右侧栏「收藏」页签与收藏面板不受影响，始终可从右侧栏打开）
- 消息提醒（沿用原插件设置页的通知提醒、事件开关、提示音、语言与外部推送配置，见下方「消息提醒」小节）
- 技能功能（这个管理标签与会话框技能与连接选择器的配置：标签开关、会话框选择器开关、每页条数、默认筛选 / 默认范围 / 排序、路径 / 来源显示、删除确认、自动刷新、是否显示无文件技能）
- 彩虹输入框
- 插件市场（「批量更新与 DSH 本体」区块：退出 DSH 后批量更新 npm / GitHub 插件（红绿灯与自动回退）、本地 link 插件检测与快照升级、DSH 桌面端待安装包兜底与 dist-tags 只读检测。「通用」总开关可整体关闭）
- 关于和更新（上游更新提醒：只显示每个合并来源有没有新版，有更新时置顶高亮并给出提醒条；不抓取、不展示 Release 正文与更新日志；支持「只看有更新」筛选与「立即检查全部」；数据来自 `host-upstream-monitor.js`）
- 归档会话（上游 `@michengai/dsh-archive-manager` 自带的「设置 → 归档会话」页面，含已归档 / 未归档 / 清理 / 缓存修复与星标筛选；入口位置与星标显示模式沿用归档管理自身设置；新增的 Agent 归档工具开关在「通用 → 小功能一览」）

「插件市场」单开标签，不放「通用」。「通用」只承担总开关与轻量就地配置，已有一屏开关；批量更新带风险分级与版本回滚流程，混进「通用」会把总开关页撑成长页，也混淆了配置与维护操作的边界。

技能设置页管理的是「技能功能」的行为，不是在管理某个技能；技能本身在插件页「技能」标签里管理。跨工作区移动会话不再单设设置标签：在左侧会话行直接拖动手柄到目标工作区或虚拟分组即可，是否显示手柄在「通用」里开关。侧边栏、文件夹预览、彩虹的设置项也全部收进同一组小标签，不再各自占用一个顶层设置入口。

代码按领域拆分：十九个子插件分布在十四个组件行的 `client.js`，每个组件行只注册自己域内的子插件并按自己的 `inject` 挂载；跨行共享能力（集成设置中枢、master 开关、侧边栏共享状态、@ 候选折叠状态、文件夹与技能文件监听客户端）集中在核心行的 hub，其余各行经 `require('dsh-local-suite-hub')` 取用。设置面板的领域顺序（设置中枢 → 界面显隐与侧边栏 → 对话标签页 → 更多菜单精简 → 文件与文件夹 → 网络收藏 → 可编辑文件预览 → 会话移动 → 外观 → 技能 → 输入与模型 → 维护与更新 → 会话与归档 → 会话简报 → 上下文压缩 → 提示词增强 → 会话回溯 → 通知提醒）保持不变。Host 侧共用的 JSON 响应、错误格式化与 JSON 请求体解析统一抽到 `host-common.js`（随每行分发同一副本），各路由模块只保留自己的业务逻辑；宿主模块共十九个，分布在十四个包的 `index.js`，核心行只挂上游更新提醒，其余各归自己的组件行（网络收藏组件注册 `web_crawl` / `x_bookmarks` 工具与 `/api/web-crawler/*` 路由，默认读写本包 `data/` 与 `output/`；消息提醒组件保留 `/__dsh-notify-me/*` 路由）。

## 文件夹预览与添加到对话

右键工作区文件夹选「显示当前文件夹的所有文件」，会在当前会话右侧栏打开目录树；目录和文件行都接入了 DSH 原生右键菜单。右键目录（工作区文件树和插件文件夹面板都算）会出现插件注册的「添加文件夹到对话」，把该目录以 `@目录/` 引用插入当前会话草稿（空格路径用 `@"…/"`），不发送、不替换已有文字；同一动作也在目录行的「⋯」菜单里提供。

同一个工作区右键菜单里还有「显示当前工作区归档对话」，打开右侧栏的归档面板，按会话头 `cwd` 精确过滤 DSH 的全局归档集合，只显示当前工作区目录下的归档对话；点「恢复并打开」会取消归档并切换到该会话。是否显示该菜单项由「本地工具设置 → 文件夹与文件 → 在工作区菜单中显示「归档对话」」控制（默认开启）。

目录和文件还各自注册了右键「删除」：右键工作区文件树、插件文件夹面板里的文件或文件夹，会出现红色的「删除」项；点它弹出二次确认（显示目标名称），确认后才经本插件 Host 路由递归删除，删除后所有打开的文件夹面板自动刷新。删除不可撤销，也不删除文件系统根目录、不跟随符号链接。是否显示右键删除由「本地工具设置 → 文件夹与文件 → 右键菜单显示删除」独立开关控制（默认开启，关闭后右键菜单不再出现删除项），行内「⋯」菜单里的删除仍由「显示文件操作」开关控制。

DSH 内置「添加到对话」只注册在文件目标上，因此插件给目录目标注册这个独立动作，文件右键不会出现两个相同的菜单项。是否显示该动作由「本地工具设置 → 文件夹预览」里的独立开关控制（关闭后右键菜单与行内菜单都不显示）。

文件夹树的操作入口集中到两个下拉菜单：顶部「＋ 新建」含新建文件 / 新建文件夹（以及添加到当前文件夹），每行末尾「⋯」含重命名 / 删除 / 添加到对话。原先分散的顶部按钮、行内图标和右键动作已合并，不再多处方找。删除仍需二次确认，新建与重命名共用带校验的对话框。操作经本插件 Host 路由完成：请求里的路径先经 composed filesystem 的 `processPathFromHostPath` / `resolve` / `stat` 验证并解析成真实 Host 路径，之后的 `mkdir` / `writeFile(wx)` / `rename` / `rm` 只操作这个已验证的路径（不会跟随请求原文里的符号链接或未解析映射）。删除目录会递归删除其内容，且不能删除文件系统根目录。名称不能包含 `/` 或 `\`、控制字符，不能以空格或句点结尾；Windows 下还会拒绝 `<>:"|?*` 与保留设备名（`CON`、`NUL`、`COM1` 等）。重命名与删除会用 `lstat` 先检查条目本身，是符号链接就拒绝（403），不会解析到链接目标去改名或删除。目标已存在时不会覆盖，重命名到已存在的不同条目返回 409，仅大小写不同的大小写变更允许。这些菜单由「本地工具设置 → 文件夹与文件 → 显示文件操作」控制，可整体关闭（默认开启）。

## 原生格式预览与文件编辑

右侧栏打开文件时，DSH 原生预览器按格式渲染（Markdown 渲染、CSV 表格、代码高亮、HTML / Office / PDF 等）。本插件以 `priority: 'builtin'` 注册文件编辑器渲染器，注册顺序在内置渲染器之后，因此**不抢占**任何原生格式预览；同时包装原生文档预览工具栏，加入「编辑」按钮，点击即把当前标签切换到文件编辑器并直接进入编辑状态，编辑器工具栏的「返回预览」会切回原格式预览（也可在 DSH 原生「打开方式」菜单里选择「文件编辑」）。没有专门原生预览器的纯文本格式（如 `.txt` / `.yaml` / `.toml` / `.log`）默认显示本插件的只读预览，点「编辑」进入编辑态；设置里可关掉「默认只读预览」恢复打开即可编辑。

编辑器面板显示识别出的格式与当前模式 / 未保存状态，支持行号、Ctrl / ⌘ + S 保存（仅编辑状态）、JSON 校验、大小上限、保存前 `.bak` 备份和版本冲突提示。未保存草稿按标签保留，切换预览 / 编辑或切换标签都不会丢失，标签关闭或运行被卸载时释放；点「重新读取」会重新读取磁盘版本（未保存内容会丢失）。读取与保存走本插件 Host 路由：地址必须是 `dsh-resource://file/session/<会话>/<相对路径>`，路径段中不允许 `..`，解析后必须 `ctx.fs.contains` 位于会话工作区内，写入使用 `replaceIfVersion`，请求缺少版本或版本过期都返回 409；备份只允许写到被编辑文件同目录下的同名 `.bak`（路径被重定向到别处或 `.bak` 是符号链接都返回 403），备份写入失败时保存整体失败，不会静默跳过。

实现参考了 MIT 项目 dsh-classic-coding 与 dock-editor 的格式识别 / 显式保存 / 冲突不覆盖机制，写盘改用 DSH 的 `ctx.fs.contains` 与 `replaceIfVersion`，没有采用绕过沙箱的直接写盘方式。

## 会话简报侧栏

合并自 `dsh-brief-sidebar` 0.9.91（MIT，drscrewdriver/dsh-brief-sidebar）：在会话右侧栏注册「概要」tab，把会话简报的分区画在一起——**进展**（`todos` 投影的三态 todo 看板，另有「计划文件」页签：`/progress plan <slug>` 绑定的计划目录与 `spec/findings/checklist/tasks.md`，已完成项默认折叠）、**产物**（`dshSummaryDeliverables` 投影的实时产出文件，codeplan 规划产物带「规划」标记）、**引用**（技能 / 记忆 / 搜索 / 回响 四个页签，依赖 dsh-prime-memory、dsh-spirit 的投影，缺席时自动隐藏）。同时遮蔽 DSH 官方 composer 上方的 todo 面板，让看板成为 todo 的唯一可见载体；只读，不写回。

优先挂到 `dsh-better-sidebar` 的「概要」tab；它没装时回退到宿主原生 `sidebarRightTabs` 注册。三个分区开关在集成设置「会话简报」标签：本会话召回分区（默认开）、记忆槽位分区（默认关）、回响页签（默认开），存 localStorage `dsh-local-suite:brief-sidebar:v1`；总开关 `briefSidebar` 在「通用 → 小功能一览」（默认开）。

上游来源与「原功能提示词」见 [docs/UPSTREAM-RECORDS.md](docs/UPSTREAM-RECORDS.md)。

## 上下文压缩（billion-context）

合并自 `billion-context` 0.1.219（MIT，ranxianglei/billion-context），宿主 `bili-native` 与 `bili-compaction-gate` 两个入口原样内联在 `billion-context/dist/`，`cordis.patch.yml` 承接上游的 `compaction-basic auto:false`、`command-compact disabled:true`、五个 preset 的 `inject: [biliBasicCompactionPolicy]`（含当前 DSH 的 `preset-chat`）以及 DeepSeek 重试白名单补丁。

针对「400K 上下文 100K 就压缩太频繁」做的个性化调整：

| 项 | 上游默认 | 本套件默认 | 作用 |
| --- | --- | --- | --- |
| `compress.maxContextLimit` | `75%` | `87.5%` | 400K 窗口约 350K 才进入压力带；1M 窗口自动 875K |
| `compress.modelContextLimit` | 原生窗口 | 不设置 | 保持原生窗口自动解析，未来切百万上下文无需改配置 |
| `compress.nudgeGrowthTokens` | `50000` | `150000`（1M 预设 `300000`） | 增长折叠间隔约 3 倍，减少频繁压缩 |
| `compress.minPressureBenefitTokens` | 内核默认 | `40000` | 避免到线就折、每次只折几千 token |
| `dsh.contextTabLabel` | 「上下文」 | 「压缩账本」 | 避开已安装的 `dsh-context` 同名标签；隐藏标签不关闭压缩 |

「上下文压缩」标签提供「我的 400K（350K 触发）」「百万上下文（875K 触发）」「均衡（75%）」三档预设与自定义滑条，保存写入 `~/.config/billion-context/billion-context.json`（只更新 `compress` / `dsh`，保留 `providers` 等既有字段）并调用 `POST /__bili/config/reload` 热重载；页面底部列出与其他压缩插件 / 原生压缩 / `dsh-context` 的冲突检查结果，并可展开完整 bili Web 配置面板。

## 网络收藏

- 由原独立插件 `dsh-web-crawler` 整体迁入独立的组件包 `packages/dsh-local-suite-web-crawler`（组件行 `local-suite-web-crawler`）：`host-web-crawler.js` 注册 `web_crawl` / `x_bookmarks` 工具与 `/api/web-crawler/*` 路由，`client.js` 挂载右侧栏「收藏」页签与面板；不再保留独立 bundle。
- 入口开关从原独立插件的「收藏面板」设置分区移到 **本地工具设置 → 网络收藏**；右侧栏「收藏」页签与面板保持不变。「通用 → 小功能一览」中的「网络收藏」总开关关闭后立即卸载抓取工具、接口与面板入口。
- 历史数据、导出文件与浏览器登录态整体迁到 `packages/dsh-local-suite-web-crawler/data/` 与 `output/`；组件默认读写本包内这两个目录，界面开关保存在 `data/uisettings.json`。

## 消息提醒

- 由原独立插件 `dsh-notify-me` 1.28.19（MIT，chromoany/dsh-notify-me）整体迁入独立的组件包 `packages/dsh-local-suite-notify-me`（组件行 `local-suite-notify-me`）：宿主 `lib/index.js` 保留 `/__dsh-notify-me/*` 路由、Windows 原生 Toast 与 macOS 通知辅助；`client.js` 由 `scripts/build-client.mjs` 从上游生成，保留提醒核心、Service Worker 审批快捷裁决、左侧栏「待处理」面板与会话行静音。
- 原独立的「通知提醒」设置页改挂 **本地工具设置 → 通知提醒** 标签；「通用 → 小功能一览 → 消息提醒」总开关关闭立即卸载提醒监听与界面，宿主路由随组件行停用一并卸载。
- 通知偏好沿用上游 localStorage 键 `dshNotifyMe.config`，升级后无需重新配置；需要宿主兜底推送或外部网关时按组件包 `docs/DETAIL.md` 在 profile 的 `local-suite-notify-me` 行覆盖 `config`。

## 提示词增强与会话回溯

- 提示词增强合并自 `dsh-prompt-rewriter` 1.14.0，沿用桌面 profile 原有的 `magpie / group/workbuddy / workbuddy` 默认；会话回溯合并自 `dsh-rewind-plugin` 0.30.2（客户端基于 0.29.0 加定向补丁），包含 `lib/native` 的多平台原生检查点存储。两者可写配置字段统一并入 `suite-config.js`（`Config` 导出），设置页改挂集成设置「提示词增强」「会话回溯」标签，均不再单独占 DSH 顶栏。

## 设计

- `cordis.patch.yml` 用一个 insert 块插入十四个组件行：核心行 `local-suite → dsh-local-suite` 在前，其余十三行（`local-suite-sidebar / -session-move / -files / -skills / -effort / -market / -archive / -brief / -context / -prompt / -rewind / -web-crawler / -notify-me`）各自 named 对应的工作区子包；billion-context 压缩门与重试策略等全局补丁行保持在组件行之外，关闭上下文组件行也不会复活全局覆盖。
- 核心包 `client.js` 只做中枢：构造共享 hub（集成设置中枢、「小功能一览」总开关、侧边栏共享状态、@ 候选折叠状态、live-fs SSE 监听客户端与 `suite.liveWatch` 钩子），apply 只挂 `integrated-settings` 一个子插件；核心行随 bundle 立即加载、不依赖任何组件包。
- 十三个组件行各带自己的 `client.js`，把域内特性挂成子插件并经 `require('dsh-local-suite-hub')` 取共享状态：侧边栏行挂 sidebar-tidy / reference-collapse / conversation-tabs / entry-menu / rainbow 五个，文件行挂 workspace-show-files / file-editor 两个，其余行各挂一个（网络收藏行挂 `web-crawler`，消息提醒行挂 `notify-me`）；门控特性由各自 wrapper 按总开关即时挂载或卸载。十九个子插件各自带 `inject` 清单，某行缺失可选服务只暂停该行功能。其中归档会话管理由上游 `startArchiveClient(require)` 客户端打包产物内联而来，推理等级滑条由 `dsh-codex-effort-slider` 内联（0.1.219 的压缩门禁在宿主侧 `host-billion-context-gate.js`），会话简报侧栏由 `dsh-brief-sidebar` 0.9.91 的 client factory 原样内联，消息提醒由 `dsh-notify-me` 1.28.19 生成并改挂套件设置页，均保留上游的 apply 与清理函数。
- 子插件通过共享的 `settingsTabs` 注册表把各自的设置面板贡献给同一个「集成设置」页面，避免多个顶层入口；「关于和更新」标签也由集成设置中枢渲染。
- Host 半侧按域分布在各行的 `index.js`，每个宿主模块保留自己的 `ctx.inject(...)` 作用域：核心行 `host-upstream-monitor.js`（上游更新提醒）；会话移动行 `host-session-move.js`；文件行 `host-folder-list.js` / `host-folder-ops.js` / `host-archived-sessions.js` / `host-file-editor.js`（`live-fs.js` 的 SSE 客户端随文件行发布，同时供浏览器端 hub 复用）；技能行 `host-skill-manager.js` / `host-skill-market.js`（含 `skill-catalog.json`）；市场行 `host-market-updater.js` / `host-market-expand.js`（配 `host-market-expand-updater.mjs` 与 `host-market-expand-progress.ps1`）；归档行 `host-archive-manager.js` / `host-archive-tools-toggle.js`（宿主实现位于 `archive-manager/`）；简报行 `host-brief-sidebar.js`（包装上游 `brief-sidebar/index.mjs`）；上下文行 `host-billion-context.js` / `host-billion-context-gate.js`；提示词行 `host-prompt-rewriter.js`；回溯行 `host-rewind.js`（与提示词行共用 `suite-config.js` 的 `Config`）；网络收藏行 `host-web-crawler.js`（`web_crawl` / `x_bookmarks` 工具与 `/api/web-crawler/*` 路由，默认数据目录为本包 `data/` 与 `output/`）；消息提醒行 `lib/index.js`（`/__dsh-notify-me/*` 路由、Windows 原生 Toast 与 macOS 通知辅助）。`mountModule` 同时支持同步返回的清理函数与返回 Promise 的异步 `apply`（归档管理属于后者），清理函数挂到挂载作用域的 `effect` 上。某个模块缺依赖或挂载失败只跳过该模块，不影响其它模块。
- 套件自身的 Host 路由走已认证的 `ctx.connection.fetch.register`（含 `/api/local-suite/archive-tools`、`/api/local-suite/upstream-updates` 与 `/api/local-suite/billion-context`，POST 带自定义头并校验同源）；归档管理沿用上游 `ctx.webServer.register` 的精确路由（`/api/michengai/dsh-archive-manager/open-in-explorer`）并自带本机同源校验，其归档能力通过 `ctx.workspaceRegistry` 与 typert remote 提供。归档对话工具开关的状态由适配层以 `.get()` getter 交给上游，切换时发出上游已监听的 `app-boot/config-reload` 事件，上游随即注册或卸载四个工具。文件夹列表、可编辑文件与技能管理经由 `ctx.fs`（`processPathFromHostPath` / `resolve` / `stat` / `contains` 等）校验与读写，写入带版本守卫；文件/文件夹操作路由校验后对解析出的真实 Host 路径使用 `node:fs/promises`（`ctx.fs` 没有建目录 / 重命名目录 / 递归删除的接口）；会话移动直接改写会话日志与目录，先备份再写，失败时回滚并记录审计，详见 [docs/DETAIL.md](docs/DETAIL.md)。
- 所有 HTTP 错误都映射到明确状态码（400 参数、403 只读或越界、404 不存在、409 冲突 / 版本过期、413 过大、499 中止），不再一律返回 400。
- 界面设置保存在浏览器 localStorage；归档对话工具开关是宿主侧状态，写入 `~/.dsh/local-suite-archive-tools.json`；网络收藏的入口开关写入组件包 `data/uisettings.json`，不改写其他插件的 profile 配置。

详见 [docs/DETAIL.md](docs/DETAIL.md)。

## 开发规范与问题目录

合入上游插件、修改 `inject`、启停 bundle 或排查 DSH 崩溃前，先读 [AGENTS.md](AGENTS.md)；历史事故与防复发门禁见 [docs/PROBLEM-CATALOG.md](docs/PROBLEM-CATALOG.md)。核心红线：禁止手改 profile 的 `cordis.patch.yml` / `package.json`，禁止批量删 `disabled: true`，禁止 `set_plugin` 先 false 再 true，重载本地插件只发一次 `set_plugin enabled:true` 并核对 `application`。

Windows 托盘右键菜单的「重启」来自对 Desktop `resources/app.asar` 内 `lib/main.js` 的增量补丁（调用 `app.relaunch({ args: relaunchArguments(process.argv) })` + `quitWithoutConfirmation()`，并同步更新 ASAR 偏移与 SHA256 完整性块；原包备份为 `app.asar.bak-tray-restart`）。脚本同时支持 DSH 0.3 与 0.4 的代码布局；DSH 升级覆盖 `app.asar` 后，运行 `node scripts/patch-tray-restart.cjs --apply` 可重新打上，重启 DSH 生效；不带参数仅做只读检查。

## 测试

测试按域跟随组件行：主包 `tests/` 放跨包组织、patch 与核心 hub 测试，其余 `*.mjs` 分布在其余十三个组件包的 `tests/` 目录，各自独立运行（例如在 `packages/dsh-local-suite-files` 里执行 `node tests/host-folder-ops.mjs`）。`scripts/orig-suite/tests/` 是拆分前原有各域测试的真源，拆分脚本负责按域复制到对应组件包；网络收藏与消息提醒组件的测试随包独立维护，不在该快照内。其中 `host-skill-manager.mjs`、`host-session-move.mjs`、`host-folder-ops.mjs` 在系统临时目录建真实文件系统夹具并在结束时清理，不触碰你的 profile 或真实会话。
