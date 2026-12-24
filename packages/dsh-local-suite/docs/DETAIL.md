# 本地工具合集

一个 bundle、一个开关，统一提供九项本地工具：会话移动、彩虹边框、侧边栏整理、文件夹与文件（目录浏览、文件操作与可编辑预览）、技能管理、对话标签页改名与更多菜单精简，并把各自设置收进同一个集成设置页。安装后只需管理「本地工具合集」这一条 bundle。浏览器中心已停用；原「文件添加到对话」及 `dsh-better-sidebar` 依赖已经移除。

## 包含的功能

1. **跨工作区移动会话** — 在左侧会话行用 ⠿ 手柄直接拖到目标工作区或虚拟分组；若归档管理器安装了 `workspaceRegistry.moveSessionToWorkspace` 覆盖层则直接委托（先释放驻留 Agent 句柄，再安全改写会话头、日志目录并刷新投影缓存、重新挂载），否则只迁移冷会话；另有 `session_move` 工具与 `/session-move` 命令（支持创建分组、冻结运行任务），不单设移动会话的设置标签，手柄开关收在「通用」里。
2. **彩虹输入框边框** — 沿聊天输入框流动的彩虹描边，7 套配色、会话状态提醒与柔光效果。
3. **侧边栏折叠整理** — 一键折叠/展开工作区、插件栏与对话标签，底部保留切换按钮，可逐项显隐和排序；另可逐项隐藏右侧边栏的指南卡片与标签页（`hiddenRightbar`，按 `data-sidebar-right-guide-entry` / `data-sidebar-right-tab` 生成样式规则，点「全部显示」恢复）。底部「更多」/设置入口永远不会被隐藏（逐项列表不含「设置」，运行时切换与菜单应用都会跳过它）；关闭「记住」后下次启动恢复默认显示，但复选框本身保持未勾选。
4. **在当前会话右侧栏打开所选文件夹的全部文件** — 右键工作区文件夹后调用 `sidebarRight.openTab('local-suite-folder', ...)`，在当前会话右侧栏以该文件夹为根显示目录树，可进入子目录、返回上级，`.git` / `.gitignore` 默认可见；目录行和当前路径标题都可右键「添加文件夹到对话」，文件/文件夹右键「删除」（二次确认）；可新建文件/文件夹、重命名与删除条目。
5. **插件页「技能」标签** — 在「连接器」标签后新增并列标签，汇总 DSH 所有技能并提供本地管理能力。
6. **原生格式预览与文件编辑** — 右侧栏打开文件时保留 DSH 原生格式预览（Markdown / CSV / 代码 / HTML / Office / PDF 等），文件编辑器以 `priority: 'builtin'` 且晚于内置渲染器注册，不抢占自动预览；原生预览工具栏加入「编辑」按钮切换到文件编辑器，编辑器提供「返回预览」切回原格式，保存带版本守卫与备份。
7. **对话标签页管理** — 会话顶部「更多会话视图」里提供「管理标签页…」，可重命名并用 ↑ / ↓ 或按住行 / ⠿ 拖动重排会话视图标签（指针事件实现，避免 Electron 弹层里 HTML5 原生拖动失效；拖动时仅被拖行用主题色边框与 `--dsw-elevation-prominent` 轻微浮起，其余行不改透明度，顺序变化时用 FLIP + 180ms `cubic-bezier(.2,.8,.2,1)` 平滑滑动，松手才提交）；「对话」固定首位且不可改名 / 上移。通过改写 `conversation.view` 列表槽项的 `options.order` 并触发宿主槽刷新实现真实排序，不动 DOM。「当前会话」与「全局」两种互斥生效范围，同时只有一种生效，各自保存名称与顺序；设置存 localStorage。插件卸载、热更新或停用再启用时，会把仍是本插件写入的 `label` 与 `order` 还原为宿主原生值，避免把自定义值误当成宿主默认名。
8. **更多菜单精简** — 插件栏、右侧栏「更多工具」、会话「更多会话视图」三个菜单里的「浏览更多插件」「创建更多插件」默认收起，可在本地工具设置里按区域恢复。

## 文件夹预览与目录引用

工作区右键「显示当前文件夹的所有文件」在当前会话右侧栏打开目录树。目录和文件行仍通过 `useContextMenu().getTriggerProps()` 绑定 DSH 原生右键菜单，目标分别是 `{ kind: 'directory' }` 与 `{ kind: 'file' }`。

工作区右键菜单还注册了「显示当前工作区归档对话」（顺序 191，由 `archivedMenuEnabled` 控制；显示后切换为「隐藏已归档」）：通过 `sidebar.workspaces` 槽位的原生 `workspaceViewStore` 切换 `archivedFilter` 的 `show` / `default`，不折叠任何工作区；由 `archivedScopeEnabled` 控制是否只展示当前工作区的归档会话——开启时按 `ctx.workspaces.list` 中该工作区 `sessionIds` 与 `archivedSessionIds` 的交集，把其他工作区的归档行就地隐藏（不折叠、不影响普通会话），关闭则用 DSH 原生全局归档视图。原生 store 不可用时才退回右侧栏 `local-suite-workspace-archives` 标签。Host 路由 `GET /api/local-suite/workspace-archives` 取 `ctx.workspaceRegistry.archivedSessionIds`，按 `sessionPersistence.stat(id).header.cwd` 与所选工作区目录精确匹配（Windows 不区分大小写），工作区解析同时查 `ctx.workspaceRegistry.list()` 与 `ctx.workspaces.list.getSnapshot().items` 并支持标题/路径，未匹配到也不再报 `workspace not found`；`POST /api/local-suite/workspace-archives-restore` 调用 `unarchiveSession(id)` 后由客户端 `ctx.uiWorkspace.openSession(id)` 打开会话。

DSH 内置 `reference.file` 贡献只对 `file` 目标注册「添加到对话」；它没有目录目标的对应动作。插件因此在共享目录目标上补了 `target: 'directory'` 的右键菜单项：右键工作区文件树的文件夹、插件文件夹面板的目录行都会出现「添加文件夹到对话」。同一动作也在每行末尾的「⋯」菜单（目录行）和顶部「＋ 新建」菜单（添加当前文件夹）里提供。它们都以 `@目录/` 语法（空格路径为 `@"…/"`，`appearance: 'folder'`）把目录引用插入当前会话草稿，不发送、不替换选区。

是否显示这些目录引用动作由 `dsh-local-suite:folder-tree:v1` 的 `folderToChat` 控制，默认开启；在「本地工具设置 → 文件夹与文件」中可关闭。

### 右键删除

目录和文件目标还各自注册了「删除」右键菜单项（`local-suite.delete-directory` / `local-suite.delete-file`，order 310，danger 样式 + 自建垃圾桶图标 `local-suite-show-files.delete`）。右键工作区文件树或插件文件夹面板里的文件或文件夹都会出现。由于右键动作不在 React 树里，插件用模块级 store（`deleteRequest` / `emitDelete`）把 `{ path, name }` 请求送到挂载在 `shell.overlay` 的 `DeleteOverlay` 确认弹层：路径经 `resolveFolderPath(sessionDirectoryOf(ctx, sessionId), target.path)` 解析成绝对路径，确认弹层复用 `EntryDialog` 的 `mode: 'delete'` 显示目标名称。确认后 `postJson('/api/local-suite/folder-delete', { path })`，成功后 `bumpTree()` 递增 `treeRevision` 让所有打开的 `FolderTree` 通过 `useSyncExternalStore(subscribeTree, ...)` 自动重列，再 `emitDelete(null)` 关闭弹层；失败原因留在弹层内可重试。

右键删除受 `dsh-local-suite:folder-tree:v1` 的 `deleteEnabled` 控制，默认开启；在「本地工具设置 → 文件夹与文件 → 右键菜单显示删除」中可单独关闭（不影响行内「⋯」里的删除，后者仍由 `opsEnabled` 控制）。删除不可撤销，Host 侧校验与行内删除完全一致（拒绝根目录 / 符号链接 / 路径越界，目录递归删除）。

### 新建、重命名与删除

操作入口统一到两个下拉菜单，由 `opsEnabled`（默认开启）控制：顶部的「＋ 新建」（新建文件 / 新建文件夹 / 添加当前文件夹到对话）与每行末尾的「⋯」（重命名 / 删除 / 添加到对话）。两个菜单都由同一个 `MenuButton` 渲染，弹出层为 `position: fixed` 并自动避开视口边缘；点击外部、按 Escape 或 Tab 都会关闭菜单并把焦点交还触发按钮，菜单项之间可用 ↑ / ↓ / Home / End 移动，目录行内的「⋯」按钮上按 Enter / 空格只会打开操作菜单而不会误进入目录。新建与重命名弹出带名称校验的对话框；删除弹出二次确认对话框，显示目标名称；操作失败的原因显示在当前对话框内的 `role="alert"` 区域（不再放在会被遮罩盖住的列表底部），输入内容保留以便修改重试。操作成功后自动刷新当前目录，并在列表上方给出简短回执。这样同类操作只在一个地方出现，不再分散成顶部按钮、行内图标和右键项。

Host 侧 `host-folder-ops.js` 注册三条已认证路由：

| 路由 | 请求体 | 作用 |
| --- | --- | --- |
| `POST /api/local-suite/folder-create` | `parent`, `name`, `type`（`file` 或 `directory`） | 在 `parent` 下新建空文件或目录，目标已存在返回 409 |
| `POST /api/local-suite/folder-rename` | `{ path, name }` | 把条目改为同目录下的新名称，目标已存在返回 409；同名返回 `changed: false`；仅大小写不同的大小写变更按同一路径放行 |
| `POST /api/local-suite/folder-delete` | `{ path }` | 删除文件，或对目录递归删除 |

三条路由都要求绝对路径、不含 NUL，并在操作前经 `ctx.fs.processPathFromHostPath` / `resolve` / `stat` 验证，再取 `ctx.fs.processPath(target)` 得到的真实 Host 路径作为唯一写入目标（`node:fs/promises` 只接受这个已验证路径，不使用请求里的原始字符串；解析到的目标必须存在，`processPathFromHostPath` 返回空时直接拒绝）。名称校验拒绝 `/`、`\`、控制字符、`.`/`..` 与结尾空格或句点；`type` 只接受 `file` / `directory` / 省略，其它值返回 400；删除/重命名拒绝文件系统根目录，重命名到已存在的不同条目返回 409。目录操作用 `node:fs/promises`（`mkdir`、`writeFile` 带 `wx`、`rename`、`rm`），因为抽象 fs 服务没有目录改名/删除原语；删除目录会递归删除。重命名与删除会先用 `lstat` 检查条目本身，是符号链接就直接拒绝（403），不会解析到链接目标去改名或删除；Windows 下名称还会拒绝 `<>:"|?*` 与保留设备名（`CON`、`NUL`、`COM1` 等）。重命名在 Windows 上由系统保证不覆盖已有目标；POSIX 上「目标存在性检查」与 `rename` 之间仍有极小竞态窗口（Node 未暴露 `renameat2` 的 `RENAME_NOREPLACE`）。请求体不是合法 JSON 对象、中止请求、路径越界 / 只读、不存在、冲突、过大分别映射 400 / 499 / 403 / 404 / 409 / 413，不再一律 400。测试 `tests/host-folder-ops.mjs` 在临时目录上真实执行三种操作与各类失败分支，`tests/client.mjs` 校验按钮、对话框与设置接线。

## 技能标签做了什么

界面沿用「插件市场」的视觉与信息密度：网格图标 + 标题/说明 + 右侧「刷新 / 新建技能」，下方是带数量的下划线状态标签（全部 / 收藏 / 模型 / 用户 / 仅用户 / 已停用）、圆角搜索框与「筛选」折叠面板（排序、显示路径/来源、清除筛选）、互斥的范围芯片（全部范围 / 项目技能 / 全局技能，悬停显示各自目录说明）和自适应三列技能卡片（头像、名称、标签、三行截断描述、路径与卡片底部快捷操作）；样式通过 `skills: styles` 注入一次，全部使用 DSH 主题变量，兼容明暗主题。「项目技能」只扫描各个已登记工作区下的 `.dsh/skills` 与 `.agents/skills` 并始终显示路径，标明所属工作区；DSH 实际引用时按会话 cwd（向上找最近 `.git` 作为项目根）只加载对应工作区的项目技能，其他工作区的会话引用不到。「全局技能」来自 `~/.dsh/skills`、`~/.agents/skills` 与内置目录，对所有项目生效，筛选仅隐藏不阻止 DSH 加载。

技能清单以 Host `ctx.skills.snapshot()` 为主（调用策略以注册表为准），再对本地技能根目录直读补缺：以当前会话工作区作为「当前项目」（从 `ctx.agents.currentInitiator()` 取得活动会话，再经 `ctx.workingDirectory.get()` / 会话头解析 cwd；HTTP 路由里没有发起者时不会猜测「最近活跃会话」，只把 `ctx.workingDirectory.defaultDirectory` 与 `ctx.workspaceRegistry.list()` 的工作区路径作为候选 cwd），对每个 cwd 各取一次快照并再取一次全局快照，同时扫描 `<cwd>/.dsh/skills`、`<cwd>/.agents/skills`、全局 `~/.dsh/skills`、`~/.agents/skills` 与 `DSH_BUNDLED_SKILL_DIR`（只读）。每条技能先经 composed filesystem 解析成真实 Host 路径并按路径去重（注册表条目优先），带 `hostPath`、`version`、`editable`、`bundle` 标记；**所有条目**（不限于第一页）都补全版本，界面展示名称、描述、范围、来源、provider、路径、模型 / 用户调用状态、资源基址与校验提示。`scope: project | global` 与 `current` 标记按技能所在根判定，界面显示「项目 / 全局 / 当前项目」、当前项目路径与技能数；发现不完整时明确提示，并显示上次刷新时间。

可用操作：

| 操作 | 说明 |
| --- | --- |
| 搜索 / 筛选 / 排序 | 名称、描述、路径、标签、备注都可搜索；按全部 / 收藏 / 模型可调用 / 用户可调用 / 仅用户 / 已停用筛选，并按全部 / 项目 / 全局 / 当前项目限定范围；按名称、来源或范围排序，支持分页 |
| 收藏 / 标签 / 备注 | 用 localStorage 按技能名与路径保存，不修改技能文件 |
| 详情与正文编辑 | 查看 `SKILL.md` 正文，可编辑并保存；保存前写备份（单文件技能为同名 `.bak`；目录型技能把整个目录含资源复制到同级 `<目录名>.bak`，不随目录删除），备份必须落在规范备份位置，失败则保存中止；成功后写回新版本号，可连续保存 |
| 调用开关 | 切换 frontmatter 的 `disable-model-invocation` 与 `user-invocable` |
| 复制 / 打开目录 | 复制名称或绝对路径；通过文件夹预览标签打开所在目录 |
| 新建 / 复制 / 删除 | 新建只能选择 Host 白名单内的可写技能根，名称校验 kebab-case，描述经 JSON 转义写成合法 YAML；目录型技能复制时先复制到隐藏临时目录并改写 frontmatter 名称，完成后再改名到最终位置，失败只清理自己的临时目录、不删除并发请求已建好的目标；删除先校验版本并备份（二次确认由「删除确认」设置决定，默认开启），覆盖同名目标返回 409；删除后可从通知里的「恢复」用配套备份还原（目录型技能整目录还原，资源一并回来），备份必须是该技能自己的规范备份位置，目标重新出现时必须提供匹配的版本 |

限制：bundled / runtime / 无本地文件 / 不在当前技能清单中的技能只读，Host 写接口会再次校验来源与可写根白名单；所有读写路径都必须位于可写技能根内且只能是 `*.md` / `*.markdown` 或 `SKILL.md`，符号链接由 `ctx.fs.resolve` 解析到真实路径后再用 `ctx.fs.contains` 校验真实目标仍落在文档化的可写技能根内，落在外部的符号链接技能保持只读，白名单也绝不会从发现的符号链接目标反推扩大；保存、启停、删除、恢复都必须带版本（缺失或过期返回 409），目标不存在时恢复走 `createIfAbsent`，目标已存在时走 `replaceIfVersion`（文件系统不提供版本号时才在确认存在后做无守卫写入）；注册表只返回同名技能的 winner，不做被遮蔽技能的冲突视图；不实现远程市场、自动安装、团队策略、评测统计。第一版只覆盖本地可靠实现的管理功能，思路参考 Claude Code Skills、VS Code Agent Skills、OpenAI Codex、Cursor Rules、Devin Customizations、SkillsMP 与 PromptHub。

同时提供 `local_suite_skills` Agent 工具，支持 list / read / toggle / duplicate / create；`list` 可按 `project` / `global` / `current` 范围过滤，与 UI 共用同一套 Host 逻辑（含相同的白名单、备份与版本校验），并把工具运行的 `exec.signal` 传入文件操作。

### 技能市场与技能仓库

`host-skill-market.js` 新增三条 Host 路由：`/api/local-suite/skill-market-search`（聚合目录）、`.../skill-market-preview`（读取 `SKILL.md` 正文并解析 frontmatter）、`.../skill-market-install`（安装到 `~/.dsh/skills`）。来源包括：内置「中文技能」——SkillHub（`https://api.skillhub.cn/api/skills`，9.8 万个审核过的中文 Skill，含中文说明/分类/下载量，通过 `/api/v1/skills/<slug>/file` 读取正文）、WorkBuddy 公开市场归档（`infometa/workbuddyskills` 的 `CATALOG.md`，295 个技能包含中文用途/分类/前置条件）、Skills 中文站 TOP100（`https://www.cc-ai.cn/skillsApi/api/skills`，直接对 `raw.githubusercontent.com` 并发探测常见 `SKILL.md` 路径，**不消耗 GitHub API 限额**）；随包 `skill-catalog.json`（48 条 SkillsMP 精选）；用户添加的 GitHub 仓库（`owner/repo`，经 GitHub trees API 扫描 `SKILL.md`）；用户添加的 JSON 目录 URL；以及可选填写 SkillsMP API Key 后的 MCP 实时搜索。聚合结果统一清洗：按技能名去重（优先 SkillHub / WorkBuddy 元数据）、清掉描述中的 Markdown 与多余空白、按固定 8 类中文分类（编程开发 / 安全审计 / 数据与文档 / 自动化与工作流 / 设计与界面 / 集成与协作 / 知识与思维 / 其他）归类、按安装量与星标降序排列；界面来源芯片收敛为「全部 / 中文技能 / 精选 / 我的来源」，另有分类芯片行。仓库管理弹窗内置 25 个预设，覆盖热门通用仓库、大厂官方仓库（Vercel / Google / Supabase / Microsoft Azure / MiniMax / 智谱 GLM / WorkBuddy / CodeBuddy / TRAE）与中文仓库，可一键启用；可选填写 GitHub Token 提高接口限额。树扫描与路径探测结果缓存 24 小时到 `~/.dsh/.dsh-local-suite-skill-trees.json`，GitHub 限流错误合并为一条中文提示。所有出站请求限定 https、域名白名单、大小上限与 12 秒超时；安装前必须预览并确认，写入走 `ctx.fs` 的 `createIfAbsent` 与宿主已登记的可写全局技能根，禁止同名覆盖与非法技能名。仓库列表与 API Key 存在浏览器 localStorage（`dsh-local-suite:skill-repos:v1`），不写入 profile 配置。卡片「更多操作」已移除「复制为新技能」。

## 集成设置

原来的「侧边栏设置」不再是顶层独立入口，改名为 **本地工具设置**，集中所有本插件功能的配置。设置页和插件详情页都用一个小标签栏组织：

- **侧边栏与显隐**：所有显隐类设置集中于此——工作区 / 插件栏 / 对话标签的整块显隐与排序、逐项隐藏（对话标签、右侧边栏指南卡片与标签页、插件栏、工作区、底部菜单）、底部快捷按钮、「记住」开关，以及更多菜单精简（三个「…」菜单里浏览 / 创建更多插件的显隐开关）；
- **通用**：会话拖动手柄开关（左侧会话行 ⠿ 拖到工作区/虚拟分组即可移动，不再单设会话移动设置标签），以及「小功能一览」的六项功能入口说明；每项右侧带一个默认开启的总开关（存 `dsh-local-suite:features:v1`），关闭即立即卸载/停用对应子插件或菜单动作（显隐与更多菜单、会话标签页改名排序、添加文件夹到对话、当前工作区归档对话、文件原生预览与编辑、技能管理与技能市场），重新开启即恢复，无需重启；
- **文件夹与文件**：原「文件夹预览」与「文件编辑」合并到同一标签，内部分两段——文件夹预览（菜单开关、目录引用、隐藏文件、排序、最多条目、操作菜单开关、行距、文件大小）与文件编辑（可编辑预览开关、可编辑格式范围、保存前 `.bak` 备份、最大可编辑文件大小）；两段的设置面板都是注册到 `settingsSections` 独立小节，各自带错误边界，任一功能缺失只缺对应一段
- **技能功能**：技能标签本身的配置（标签开关、每页条数、默认筛选 / 默认范围 / 排序、路径 / 来源显示、删除确认、自动刷新间隔、是否显示无文件技能）；
- **彩虹输入框**：原有配色与动效设置；

这里的「技能功能」设置页管理的是技能管理标签的行为，不是管理某个技能；技能本身仍由插件页「技能」标签管理。所有偏好保存在浏览器 localStorage，不改写 DSH 或其他插件的 profile 配置。

### 代码组织

`client.js` 顶部 `FEATURE_CATALOG` 声明九个子插件的领域、设置标签与 Host 路由；工厂按领域顺序集中排列（设置中枢 → 界面显隐与侧边栏 → 对话标签页 → 更多菜单精简 → 文件与文件夹 → 可编辑文件预览 → 会话跨工作区移动 → 外观 → 技能与技能市场），`apply` 按同一清单挂载。Host 侧共用辅助函数收敛在 `host-common.js`（`json` 统一响应头、`errorOf`、`httpError`、`readJsonObject`），各 `host-*.js` 路由模块只保留本领域的路径校验和业务逻辑；路径归一化规则因工作区移动、目录操作与技能根目录语义不同，保留在各自模块内。

## 可编辑文件预览的实现

Host `host-file-editor.js` 解析 `dsh-resource://file/session/<id>/<path>`，从 `ctx.sessions.get(id).header.cwd` 或 `ctx.workspaceFiles.scopeOf()` 取得工作区根（支持冷会话）；相对路径逐段解码后过滤空段与 `.`、拒绝任何 `..` 段，解析后经 `ctx.fs.processPathFromHostPath` / `resolve` / `contains` 验证文件确实位于当前会话工作区（根无法映射到 composed filesystem 时直接拒绝，不会跳过边界检查），再 `stat` 确认为普通文件且不超过 8 MiB，最后用 `ctx.fs.processPath(target)` 作为已验证的 Host 路径。写入使用 `{ kind: 'replaceIfVersion', version }`，并把版本校验改为强制：请求缺少版本或版本不一致都返回 409，要求重新读取，绝不静默覆盖。保存前把当前内容写到 `<hostPath>.bak`（不能用设置关闭保存的备份开关以外的方式跳过）；解析后的备份目标必须仍是原文件同目录下的同名 `.bak`，`.bak` 是符号链接或被映射到别处时返回 403；备份写入失败时保存整体失败并返回错误，不会继续写正文。错误按类型映射 400 / 403 / 404 / 409 / 413 / 415 / 499。

Client 侧用 `ctx.documentPreviews.register({ id, extensions, priority: 'builtin', loading: 'renderer' })` 把文件编辑器加入候选渲染器。DSH 的 `matchingDocumentPreviews` 对同 rank 按匹配后缀长度与注册顺序排序，内置格式渲染器先注册，因此 Markdown / CSV / 代码 / HTML / Office / 图片 / PDF 等仍由原生预览器自动渲染；只有没有专门原生预览器的纯文本格式才会自动落到本编辑器。同时通过 `ctx.slots.subscribe('sidebar.right.pane.tab', ...)` 包装原生文档主体 `TextPreview`，在 `PreviewFrame` 的 `tools` 末尾追加「编辑」按钮，并把 `actions.selected(tabId, EDITOR_ID / undefined)` 记入按标签索引的 `viewerControls`：原生预览点「编辑」进入编辑器并直接处于编辑状态，编辑器点「返回预览」通过 `actions.selected(tabId, undefined)` 回到自动格式预览；在编辑器已选中时隐藏「编辑」按钮，避免重复入口。纯文本自动预览时默认 `previewFirst: true`，渲染只读 `<pre>` 与行号，工具栏显示「预览（只读）」和「编辑」，点「编辑」切换到 `<textarea>` 与「保存」，「退出编辑」放弃未保存改动回到只读预览；设置里可关掉「默认只读预览」恢复打开即编辑。面板显示识别格式、行号、模式 / 脏状态、JSON 校验结果，支持 Ctrl / ⌘ + S 保存（仅编辑状态，与按钮同一套前置校验：无改动、JSON 有误、超限或正在保存时不会发出请求）。草稿与编辑状态按标签保存在模块级 Map 中，切换渲染器会改变文档 revision，因此草稿同时记录资源地址并在存在未保存改动时跨 revision 保留；标签关闭（`tab.signal` 中止）时释放。读取与保存都通过本插件已认证的 `/api/local-suite/session-file` 路由；保存成功后把新版本号写回编辑器，可立即再次保存。保存期间若点了「重新加载」导致文档 revision 变化，保存响应不会把旧 revision 的正文 / 版本写到新内容上，而是让预览再重读一次磁盘内容；标签关闭后才返回的保存响应也不会把已释放的草稿重新写回 Map。

格式识别覆盖 Markdown、JSON、YAML、TOML / INI、CSV / TSV、HTML / XML、CSS、JavaScript / TypeScript、Python、Shell、SQL 等；设置里可限定只启用文本与数据格式。

实现参考了 MIT 项目 [dsh-classic-coding](https://github.com/better-er/dsh-classic-coding) 的「保持原生预览、显式保存、冲突不覆盖」核心机制，以及 [dock-editor](https://github.com/AKS1st/dock-editor) 的扩展名识别思路；保存路径改用 DSH 的 `ctx.fs.contains` + `replaceIfVersion`，未复用其绕过沙箱的直接写盘代码。

## 更多菜单精简的实现

这三个菜单的「浏览更多插件 / 创建更多插件」由内置 `entry-customization` 注册在三个槽位：`sidebar.panellist.actions`（侧边栏「更多」）、`conversation.session.header.views.actions`（会话「更多会话视图」）、`sidebar.right.tab.guide.actions`（右侧栏「更多」）。

DSH 的槽位注册表不提供替换条目的公开方法，因此本插件订阅这三个槽位（`ctx.slots.subscribe`），找到 `options.id === 'entry-customization'` 的条目后，把它的 `component` 原地包一层：先调用原组件拿到 React 元素，再按 `props.t('install')` / `props.t('create')` 的文案把对应子元素过滤掉（即「浏览更多插件」「创建你的插件」两行），其余项原样保留；隐藏安装行后若创建行仍在且原分隔符消失，会为它补上 `separatorBefore`。包装组件的类型按「条目 × 原组件」生成并记入 `WeakMap` + `Set`，因此宿主热更新原组件时 React 会重新挂载而不是错位复用 hooks，重复 apply 也不会叠两层包装；包装内通过 `useSyncExternalStore` 订阅本插件设置，改动即时生效。插件卸载时把仍是本插件包装的 `component` 还原为原函数并取消槽位订阅，不留副作用。如果条目不存在或结构变了（取不到 `t` 或返回的不是合法元素），就跳过包装，菜单回到 DSH 原样。右侧栏 / 侧边栏触发器是否隐藏通过 `MutationObserver`（含 `class` / `style` / `aria-hidden` 等属性变化）与槽位订阅共同重算。

插件栏的「更多」按钮与右侧栏「更多工具」按钮只在「菜单里还有内容」时渲染，无法从槽位里移除条目，所以用 CSS 收起：本插件在 `document.documentElement` 上按状态打 `data-dsh-suite-hide-sidebar-more` / `data-dsh-suite-hide-rightbar-more`，配合两条 `display: none` 规则隐藏 `nav [class*="moreAnchor"]` 与 `[data-sidebar-right-guide] [class*="moreAnchor"]`。侧边栏只有在两个插件项都关掉、槽位里没有其他动作条目、并且所有插件面板都已固定在列表上（没有未固定项只能从「更多」进入）时才隐藏按钮；右侧栏只有在两个插件项都关掉且没有其他动作条目时才隐藏。用 `MutationObserver` + `requestAnimationFrame` 跟随界面变化重新计算。

设置存于 localStorage 键 `dsh-local-suite:entry-menu:v1`，形状为 `{ sidebar: { browse, create }, conversation: { browse, create }, rightbar: { browse, create } }`，缺省或读失败一律视为 `false`（隐藏）。设置标签 id `entry-menu`、order 35，界面分三组、每组两个复选项，外加「恢复默认（全部隐藏）」按钮。

另有「插件面板默认放入『更多』」设置（localStorage 键 `dsh-local-suite:panel-more:v1`，`{ allMore, overrides }`，默认 `allMore: false`）：DSH 的 `panelPins` 只存在内存里，手动取消固定的左侧插件面板在重开后会被重新固定。本插件从 `sidebar` 槽位的 `inject()` 取得 `setPinned` 与 `hooks.panels` / `hooks.entryPins`，在挂载时、设置变更时以及出现新面板时按设置把面板默认收进「更多」（不隐藏，仍可从「更多」打开），会话中手动改固定状态不会被反复覆盖；固定面板 `plugins` 不参与。设置页提供总开关与逐面板「放入『更多』」开关。

## 行为说明

- `client.js` 注册九个子插件：集成设置、会话移动、侧边栏整理、彩虹边框、技能管理、文件夹预览、可编辑文件预览、对话标签页管理、更多菜单精简。每个子插件按自己的 `inject` 挂载；某个可选服务缺失只影响对应功能。
- 各子插件通过共享 `settingsTabs` 注册表向同一个集成设置页贡献小标签，不再各自占用顶层设置入口。
- Host 半侧七个模块（会话移动、文件夹列表、文件夹操作、技能管理、技能市场、文件编辑、当前工作区归档对话）由 `index.js` 各自在自己的 `ctx.inject(...)` 作用域里挂载，缺依赖或挂载失败只跳过该模块，不影响其余模块。
- 所有 Host 路由与工具都通过已认证的 `ctx.connection.fetch.register` / `ctx.tools.register` 暴露，清理函数会真正等待异步 disposer 完成；技能、文件编辑与文件夹操作都先经 composed filesystem 验证并解析出真实 Host 路径，技能与文件编辑写入带强制版本守卫。会话移动的持久化细节见下文。
- **跨工作区移动会话（Host）**：`list` 按创建时间倒序后再截取历史上限；创建虚拟分组会拒绝重名、校验名称长度并把失败留下的目录清掉；移动时优先以 `ctx.workspaceRegistry` 为接收者调用 `moveSessionToWorkspace`（归档管理器注入，可安全移动 `recentViews` 驻留的会话；该方法内部用 `this.enqueueOperation`，必须先解析或创建目标工作区再带着 `this` 调用，不能解构后调用）；没有该覆盖层时先校验会话状态（运行中 / 驻留内存的会话拒绝移动）和存储布局，再解析或创建目标工作区；改写日志使用唯一命名的临时文件并在 `finally` 清理，成功后保留备份 `<日志>.bak-session-move-<时间戳>`；目录移动、header 缓存、工作区归属任一步失败都会回滚目录、日志、内部缓存与工作区归属，失败审计追加失败不会掩盖原始错误；成功后的审计追加若失败只作为 `auditWarning` 返回，不会把已完成的移动报成失败。`freeze` 取消当前轮次；若 `inbox.hasPending` 为真会再清空排队输入，并最多等待约 2 秒让 agent 进入 idle，再返回最终状态与 `settled` 标记。
- 菜单动作只作用于当前屏幕上的会话，不新建或切换会话。

## 迁移

旧的三个本地插件（session-workspace-move、ui-composer-rainbow、sidebar-tidy）可以停用或移除，避免重复按钮和设置项。会话数据、侧边栏与彩虹偏好沿用原有存储位置，不会丢失；新增的技能与文件夹预览偏好使用独立 localStorage 键。
