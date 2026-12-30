# dsh-local-suite 插件开发规范（强制）

本文件随插件目录提供。DSH 在本插件工作区执行任何合入、启停、恢复、崩溃救援前，按本规范读取并遵守，避免再次造成宿主启动 fatal、崩溃救援重置 profile 或开发者工具损坏。

完整事故台账见 [docs/PROBLEM-CATALOG.md](docs/PROBLEM-CATALOG.md)。

## 一、红线（禁止）

1. **禁止手写、覆盖、从 `.bak-*` 恢复 profile 的 `cordis.patch.yml` 与 `package.json`**（含 `dsh.profile.bundles`）。依据：DSH 内置 `dsh-doc` 技能 `references/plugin-development.md` 第 5 行明确要求由 `install_bundle` / `set_plugin` 维护，agent 不得直接写。
2. **禁止批量删除 `disabled: true`**。每行禁用都有原因：平台限制、包未安装、用户主动关闭、崩溃救援写入。批量清空会把「悬空行」拉进激活队列。
3. **禁止 `set_plugin` 先 `enabled:false` 再 `enabled:true` 刷新本地插件**。这会移除 bundle 选择并触发全量重组成；正确做法是一次 `set_plugin target:"include:local-suite" enabled:true`（即使当前已 enabled，也会触发 HMR 重组，依据 `dsh-doc` `references/host-plugin.md` 第 76 行）。
4. **禁止用杀进程 / 重启桌面绕过加载失败**。启动期 fatal 会触发 DSH 崩溃救援，救援会重置 patch 与 bundles，把用户配置清空。

## 二、合入上游 Cordis 插件的硬门禁（改代码前）

| 检查项 | 规则 | 验证方式 |
|---|---|---|
| 宿主 `inject` | 包装层 `export const inject` 必须是「上游 `inject` ∪ 包装层自身访问的服务」的超集 | 对比上游 `var inject=[...]` / `export const inject=[...]`；`packages/dsh-local-suite-context/tests/billion-context.mjs` 精确断言 3 组包装层 |
| Client 工厂返回值 | 内联 `window.__ModuleLoader__.load({id,factory})` 时必须保留工厂末尾 `return`，返回 `{apply,inject}` 或插件对象 | 主包 `tests/client.mjs` 断言十九个子插件全部 `typeof p.apply==='function'`（跨十四个组件行）；`packages/dsh-local-suite-context/tests/billion-context.mjs` 精确断言 3 组包装层 |
| 设置路由归属 | 合入套件后不得保留上游 `settings.section` / `plugins.bundle.config` 原注册，改为套件 tab；避免与独立 bundle 重复 | 静态断言 + `list_plugins` 确认无重复 bundle |
| 配置键语义 | 百分比阈值必须核对上游分母（原生窗口 vs 扣除输出预留后的有效窗口），不能凭直觉换算 | 查上游 `dist/chunks/*.js` 与 live `bili.log` |
| 路由响应签名 | `host-common.js` 的 `json(status, body)` 状态在前，所有新增路由按此顺序调用 | `packages/dsh-local-suite-context/tests/billion-context.mjs` 以真实 `apply(ctx)` 断言 GET 200 / POST 403 |
| 设置页实测 | 合入设置页后必须核对 `configForms.get` 返回的短 id（如 `local-suite`）为 `status==='ready'`，且 volatile 默认值不被 `undefined` 覆盖；store 非函数时提供 selector-hook 适配 | 在 DSH 设置窗口逐页点击、保存并回读 profile；`packages/dsh-local-suite-context/tests/billion-context.mjs` 静态断言 pagetab 与默认值 |
| 右侧栏页签显隐 | 新增或排查官方右侧栏页签前，先查 `localStorage["dsh-sidebar-tidy:v1"].hiddenRightbar` 与「本地工具设置 → 侧边栏与显隐 → 右侧边栏」开关；sidebar-tidy 按标签名/键匹配隐藏（同时藏掉 `data-sidebar-right-tab` 的标题与正文、chip 和指南卡片），同名页签会被连带隐藏，表现为点入口只开空白右栏（见问题目录 P-12） | 真机 `getAccessibilityTree` 见页签 chip 与正文渲染，且 `hiddenRightbar` 不含该标签；修复只重新打开对应项，保留用户其它隐藏项 |
| 测试 | 全量 `tests/*.mjs` 0 FAIL + `npm pack --dry-run` exit 0 之后，才允许重组 DSH | 脚本执行 |

## 三、改动 profile 的唯一安全流程

1. 只读观察：`plugin_manager list_plugins`（看 `fiberPhase`、`enabled`、`moduleName`）与 `list_bundles`。
2. 只在**工作区**编辑 bundle 文件；任何 profile 写入都交给 `plugin_manager`。
3. 本地 bundle 文件变化后，调用一次 `plugin_manager set_plugin target:"include:local-suite" enabled:true` 触发重组；**看返回的 `application` 与 `diagnostic`**，不以进程是否存活或页面能否打开作为成功依据。
4. 若用户要求「把原来关闭的插件重新打开」：
   - 从 `list_plugins` 列出所有 `enabled:false` 的条目及其 `moduleName`；
   - 逐个核对模块在 `node_modules` 中真实可解析（跳过平台限制如 `cua-macos`，跳过包未安装的悬空行如 `dsh-builtin-browser`）；
   - 逐个 `set_plugin enabled:true`，每次核对 `application`；对缺失包的条目明确告知用户「该行无对应包，跳过而非强行启用」。
5. 收尾验收：`include:local-suite` 的 `fiberPhase=active`、`application=applied`、无新增 `%APPDATA%\@deepseek-ai\dsh-desktop\logs\crash-*-host.log`、Web GUI 与开发者工具正常。

## 四、事故现场处置（已崩溃 / 开发者工具坏了）

1. 先读 `%APPDATA%\@deepseek-ai\dsh-desktop\logs\crash-*-host.log` 中 `fatal load failure` 原文与堆栈，定位具体包装层文件，不盲试重启。
2. 若救援已重置 `cordis.patch.yml` / `package.json`：先复制当前文件留证，再对比 `.bak-*`；**恢复动作交给 `plugin_manager` 或用户确认**，禁止 agent 直接覆盖。
3. 若出现 `dsh: warning: N entries did not activate` + `ModuleNotFoundError`：说明 patch 中存在包未安装的悬空行，用 `list_plugins` 找出对应 `entryId`，**逐条** `set_plugin target:"include:<id>" enabled:false` 让宿主追加 `disabled: true` 覆盖行（不要手删 patch 中的 `- insert:` 块，也不要全量重算）；完成后以一次 `set_plugin target:"include:local-suite" enabled:true` 验证 `application:"applied"` 且 `warnings: []`。
4. 每次事故按 `docs/PROBLEM-CATALOG.md` 的模板追加一行，记录症状、根因、修法、防复发门禁。

## 五、触发本规范的时机

合入新上游插件、修改 `host-*.js` 的 `inject`、内联 `client.js` 工厂、调整 `cordis.patch.yml`、启停 bundle、恢复用户配置、排查 DSH 崩溃或「插件必须禁用后重启才能用」、排查「右侧栏页签空白 / 插件页签不显示」（先查 sidebar-tidy 的 `hiddenRightbar`，见 P-12）、新增或修改插件界面文案 / 插件描述 / 技能描述。

## 六、插件中文化与描述实时更新（强制）

完整条文见全局规范 `C:\Users\Lynn\.dsh\AGENTS.md` 的「本地工具合集插件中文化规范」。落到本插件目录的要求：

| 检查项 | 规则 | 验证方式 |
|---|---|---|
| 界面中文优先 | 插件显示名、设置页标题 / 分组 / 开关 / 选项 / 按钮 / 提示 / 空状态 / 报错 / 确认弹窗 / 通知 / tooltip / `title` / `aria-label` 能用中文一律中文，不得只留英文或中英混排；代码标识、命令、路径、模型名、品牌名保留原文但配中文展示 | 真实界面逐处核对 + `tests/*.mjs` 断言中文文案 |
| 描述中文优先 | `package.json` 的 `description`、`locale/*.json`、设置项 `label` / `hint`、技能 / 工具 / MCP 的标题、描述、`whenToUse`、参数说明、README 与 `docs/DETAIL.md` 能用中文一律中文 | 逐文件检查 + 测试断言 |
| 描述实时更新 | 功能、入口、设置项、默认值、限制变化时，同一改动内同步更新所有描述与文案，不留旧文案或过期快照；运行时从源文件读取的插件 / 技能 / 工具描述必须随外部修改实时刷新，不要求用户重启或手动刷新 | 改完源文件不重启，在真实界面确认描述已是新内容 |
| 外部下载插件 | 市场安装或上游原样合入的第三方插件允许保留英文名称与英文描述；合入套件统一界面后的外层标签、分组、开关、说明仍必须中文 | 检查 `locale/*.json` 与设置页外层文案 |
| 收尾验收 | 插件列表、插件详情、设置页、技能列表与候选、会话框选择器全部为中文且描述最新，相关测试断言同步更新 | 真实界面核对 + 全量 `tests/*.mjs` 0 FAIL |
