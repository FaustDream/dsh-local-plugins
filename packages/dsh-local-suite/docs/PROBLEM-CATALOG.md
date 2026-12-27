# dsh-local-suite 问题目录（事故台账）

每次涉及本插件合入、启停或 DSH profile 的事故按下方模板追加一行。台账只记录事实与防复发门禁。

## 事故表

| 编号 | 症状 | 确切报错 | 根因 | 直接后果 | 防复发门禁 |
|---|---|---|---|---|---|
| P-01 | 合入 billion-context 后 DSH 连续 3 次启动即崩，必须禁用 `local-suite` 并重启才能进桌面 | `dsh: fatal load failure: Error: cannot get property "commands" without inject`，栈 `billion-context/dist/agent/dsh-native.js:9:28642` ← `host-billion-context.js:236` ← `index.js:71` | 宿主包装层 `host-billion-context.js` 写 `export const inject = []`，但上游 `bili-native` 声明 `inject=['tools','commands','agents']`；Cordis 代理禁止访问未注入服务，启动期直接 fatal | 触发 DSH 崩溃救援：`cordis.patch.yml` 从 19512 B 重置为 1169 B，`dsh.profile.bundles` 从 24 项砍到 3 项，用户配置与插件开关全丢 | 包装层 `inject` 必须是上游 `inject` 的超集；`tests/billion-context.mjs` 精确断言 `['tools','commands','agents','connection']` 并逐项核对 3 组上游声明 |
| P-02 | 客户端报 feature failed，设置页与回溯页打不开 | `[dsh-local-suite] feature failed: billion-context Error: invalid plugin, expect function or object with an "apply" method, received undefined`；`rewind` 同错 | 从上游内联 client 代码时剥掉 `window.__ModuleLoader__.load(...)` 外壳，把工厂末尾 `return {apply,inject}` / `return module.exports` 一并删掉 | 子插件为 undefined，客户端功能整体失效 | 内联 client 必须保留 return；`tests/client.mjs` 断言 19 个子插件全部 `typeof p.apply==='function'` |
| P-03 | 恢复用户原关闭插件后，插件管理器报 5 条激活失败，开发者工具/插件面板被搞坏 | `dsh: warning: 5 entries did not activate` + `ModuleNotFoundError: Cannot find package 'dsh-builtin-browser'`（涉及 `dsh-builtin-browser`、`browser`、`browser-electron`、`tool-browser`、`browser-startpage`） | 直接编辑 `cordis.patch.yml` 恢复备份并批量删掉 24 条 `disabled: true`，把原本「因包未安装而禁用」的 5 条悬空行也打开 | `plugin_manager` 操作返回 `application: failed`，profile 被重写（`local-suite disabled: true`、bundles 少一项），开发者工具不可用 | 禁止手改 profile patch / package.json；禁止批量删 `disabled: true`；恢复前逐条核对 `moduleName` 在 `node_modules` 可解析 |
| P-04 | 为了刷新本地插件代码，先 `set_plugin enabled:false` 再 `true`，引发全量重组成失败与重启 | `unknown-plugin` → `operation-error`（同 P-03 的 5 条 `ModuleNotFoundError`） | 误把「禁用再启用」当成 HMR 刷新手段；`false` 会从 `dsh.profile.bundles` 移除 bundle，`true` 触发整份 profile 重组，把悬空行拉进激活队列 | 插件面板/开发者工具异常，DSH 重启，Web GUI 端口变动 | 本地 bundle 文件更新后只调用一次 `set_plugin target:"include:local-suite" enabled:true`（即使已 enabled 也会重组）；严禁 `false→true` |
| P-05 | 手工恢复的 patch 反复被覆盖，状态前后不一致 | 无单行报错；patch 体积在不同启动间 16013→15716→15751→15365 B 变化 | DSH 运行时自身维护 profile patch，与 agent 手工写文件竞争；崩溃救援还会在启动时重置 | 恢复动作失效、配置漂移 | profile 写入仅走 `plugin_manager`；救援现场先留证再交由 `plugin_manager` 或用户恢复 |
| P-06 | 「上下文压缩」设置页打开即报 HTTP 400，滑条与预设全部读不出来 | 页面显示 `读取压缩设置失败：HTTP 400`；`host-billion-context.js` 中 `json(api.snapshot())` / `json({error:'Forbidden'},403)` | `host-common.js` 的签名是 `json(status, body)`，新建路由按 `(body, status)` 调用，Response 构造抛异常被路由层降级为 400 | 阈值页无法读写，热重载不可用 | 新路由一律 `json(200, body)` / `json(4xx, {error})`；`tests/billion-context.mjs` 通过真实 `apply(ctx)` 捕获路由并断言 GET 200、POST 403 |
| P-07 | 「提示词增强」丢掉用户自定义模型与 WorkBuddy 规则集；「会话回溯」页签消失或渲染报 `useSettingsCard is not a function` | 页面显示「还没选过模型」「旧版（稳定）」；`此设置标签加载失败：TypeError: useSettingsCard is not a function`、`该插件当前未加载，暂时无法配置` | ① 套件 Config 的 volatile 键以 `undefined` / schemastery 包装对象形式覆盖 `PROMPT_REWRITER_DEFAULTS`；② `ctx.configForms.get` 的可用 key 是短 id `local-suite` 且需 `status==='ready'`；③ DSH 0.3.0-rc.5 的 `createSnapshotStore` 返回对象而非 hook，上游 `SettingsCard` 期望 selector 函数；④ 设置卡注册异常会连带吞掉页签注册 | 个性化默认丢失、回溯设置页不可见或不可写 | `liveConfigOf` 跳过 undefined；`host-prompt-rewriter.js` 用普通对象遮蔽 `fiber.entry.options.config`；`getRewindSettingsScope` 按 `status==='ready'` 挑 key；`makeSettingsCardHook` 把 store 适配为 hook；`registerSettingsTab` 移出 try 并带只读兜底；`tests/billion-context.mjs` 断言三页签注册与默认值 |
| P-08 | 每次 HMR 重组都带 6 条悬空行警告，另有一条官方 Inspector 行激活失败 | `dsh-builtin-browser (dsh-builtin-browser): failed to import: ModuleNotFoundError: Cannot find package 'dsh-builtin-browser'`（含 `browser`、`browser-electron`、`tool-browser`、`browser-startpage`）、`session-sync (dsh-session-sync): failed to import: ModuleNotFoundError: Cannot find package 'dsh-session-sync'`；`experimental-inspector (@deepseek-ai/dsh-experimental-inspector): Error: inspector: globalThis.fetch is an accessor and cannot be observed safely` | P-03 残留的 `- insert:` 行仍在 patch 中，对应包既不在 `node_modules` 也不在 `dsh.profile.bundles`；`experimental-inspector` 是官方 0.3.0-rc.5 已知内核缺陷，该行本来就无法激活 | 每次 `set_plugin` 返回 `warnings` 非空，干扰判断真实重组失败 | 用 `list_plugins` 取精确 `entryId`，逐条 `set_plugin target:"include:<id>" enabled:false` 追加 `disabled: true` 覆盖行；禁止手删 patch 里的 `- insert:` 块；完成后以一次 `set_plugin target:"include:local-suite" enabled:true` 验证 `warnings: []` |
| P-09 | DSH 0.4 升级后宿主「当前工作区归档对话」模块不激活 | 0.4 宿主无 `workspaces` 服务；`host-archived-sessions.js` 的 `inject` 仍声明 `['connection','workspaceRegistry','workspaces','sessionPersistence','sessionQuery']`，Cordis 缺服务即拒绝激活 | 沿用旧版宿主服务名；0.4 归档/工作区能力已归 `workspaceRegistry` 与 `ui-workspace` | 当前工作区归档对话右键菜单与路由整块失效，其它模块不受影响 | 宿主 `inject` 只声明 0.4 真实存在的服务，`ctx.workspaces` 仅作可选消费；`tests/host-archived-sessions.mjs` 与 `tests/dsh04-cleanup.mjs` 覆盖 |
| P-10 | DSH 0.4 升级后跨工作区移动、冷会话文件编辑与技能目录解析失效 | v3 `Workspace` 移除 `path` / `status()`，改为 `defaultEnvironmentId` + `environments.mainDirectory()`；`WorkspaceFileScope.workspaceRoot` 改为 `roots`；工作区标题允许重复 | 多处直接读 `workspace.path` / `scope.workspaceRoot`，且 `createGroupUnlocked` 仍按标题去重 | 会话移动目标路径变成 `undefined`、冷会话文件编辑找不到根目录、同名分组创建被误拒 | 统一经 `host-common.js` 的 `workspaceMainDirectory()` 解析目录，`scope.roots` 优先取 local 宿主；`tests/host-session-move.mjs`、`tests/host-file-editor.mjs`、`tests/dsh04-cleanup.mjs` 覆盖 |

## 追加模板

```markdown
| P-NN | 症状（用户原话要点） | 确切报错原文与文件 | 根因（改了什么、为什么） | 直接后果 | 防复发门禁（写进本目录与 AGENTS.md 的检查项） |
```

## 归档证据

- 崩溃日志目录：`C:\Users\Lynn\AppData\@deepseek-ai\dsh-desktop\logs\crash-*-host.log`
- 崩溃救援备份：`C:\Users\Lynn\.dsh\profiles\desktop\cordis.patch.yml.bak-1798274429251`
- 官方规则依据：`dsh-doc` 技能 `references/plugin-development.md`（禁止手改 profile patch/package.json）、`references/host-plugin.md`（`set_plugin enabled:true` 触发 HMR 重组）、`references/composition-reference.md`（`disabled` 语义与 patch 层合并）。
