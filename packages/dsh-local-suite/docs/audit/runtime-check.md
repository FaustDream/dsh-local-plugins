# dsh-local-suite 运行时检查（DSH 0.4.0-rc.1）

## 结论

- `packages/dsh-local-suite/tests/*.mjs` 29 个脚本全部退出码 0；这些测试均为离线/mock/结构断言，不覆盖 0.4 的 host 组合与客户端挂载，因此「测试全绿」不能证明 0.4 运行时可用。
- 当前 0.4 进程无崩溃日志；`%APPDATA%\@deepseek-ai\dsh-desktop\logs` 只有升级前的 `crash-*.log`。主程序仅在崩溃时写 `crash-*`，没有常规 host 日志。
- 已确认两处 0.4 运行时失效：
  1. `host-archived-sessions.js` 注入 host 侧不存在的 `workspaces` 服务，模块启动回调不会执行，`/api/local-suite/workspace-archives` 与 `...-restore` 路由未注册（静默失效）。
  2. 0.4 `WorkspaceEntity` 已删除 `path` 属性，`workspaceRegistry.list()` 返回对象没有 `.path`；`host-archived-sessions.js` 和 `host-session-move.js` 依赖 `workspace.path`。
- 插件 `cordis.patch.yml` 对 `compaction-basic` / `command-compact` 的覆盖落到 0.4 已被 `dsh-web-app` 顶层禁用的行上，不再作用于 preset 内的嵌套 compaction 行；实际禁用由 billion-context 的 `internal/config` 钩子兜底。
- Web GUI `http://127.0.0.1:9240` 对未认证请求一律返回 `401 Unauthorized`，无法用只读 curl 验证客户端运行时状态。

## 环境

| 项 | 值 |
| --- | --- |
| Node | `v24.22.1` |
| DSH 安装包 | `%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app.asar`，`@deepseek-ai/dsh-desktop` `0.4.0-rc.1`，buildCommit `ffc697bec91f2534da31a64de8202ae0f2deae60` |
| 运行进程 | host PID 7528，`127.0.0.1:9240` |
| Profile | `C:\Users\Lynn\.dsh\profiles\desktop`，`dsh-local-suite` 以 `link:D:/DSH插件/dsh-local-plugins/packages/dsh-local-suite` 挂载 |
| 插件状态 | `include:local-suite` enabled=true、fiberPhase=active；`local-suite` bundle 1.23.0 enabled=true、rows=`[local-suite]` |

## 测试逐脚本结果

cwd=`packages/dsh-local-suite`，逐脚本执行，退出码均为 0；输出留存于 `%TEMP%\ls-test-results\<name>.txt`。

| 脚本 | 退出码 | 输出首段 |
| --- | --- | --- |
| about-updated.mjs | 0 | `PASS 关于和更新 tab: registration, update-only notice, minimal rows, filter, manual refresh` |
| apply-smoke.mjs | 0 | `apply OK \| effect:show-files: dictionaries \| locale.register:local-suite-show-files \| slots.inject:contextMenu.icon` |
| archive-manager.mjs | 0 | `PASS archive-manager host tree, license, async mount wiring, pure modules and inlined client plugin` |
| billion-context.mjs | 0 | `PASS billion-context / prompt-rewriter / rewind host injects, settings API, client factories and merged defaults` |
| blank-header-tabs.mjs | 0 | `PASS blank new conversation keeps top view tabs, respects hidden tabs and hands over to native tabs` |
| brief-sidebar.mjs | 0 | `PASS dsh-brief-sidebar 0.9.90 host tree, inlined client, settings store and switch wiring` |
| client.mjs | 0 | `PASS module id \| PASS factory builds plugin object \| PASS mounts nineteen child plugins through ctx.plugin — 19 \| PASS every child is a plugin object`（7547B） |
| composer-skills.mjs | 0 | `PASS composer skill picker is registered in conversation.input.right \| PASS trigger icon renders with aria-label \| PASS open panel lists user-invocable skills from /api/local-suite/skills — rows=2` |
| conversation-tabs.mjs | 0 | `PASS conversation-tabs ordering and mutually exclusive scopes` |
| effort-slider.mjs | 0 | `PASS merged effort slider and market updater settings tabs` |
| entry-menu.mjs | 0 | `PASS default hides both footer entries in the sidebar menu ...`（4 条 PASS） |
| hide-workspace.mjs | 0 | `PASS workspace right-click hide, toast undo, settings sync and disposal` |
| host-archived-sessions.mjs | 0 | `PASS host-archived-sessions`（7 条断言） |
| host-file-editor.mjs | 0 | `PASS parses session file addresses \| PASS rejects absolute-scope addresses \| PASS rejects malformed addresses \| PASS registers read and save routes` |
| host-folder-list.mjs | 0 | `PASS route path is registered \| PASS requires an absolute path \| PASS verifies path through composed filesystem \| PASS lists directory children` |
| host-folder-ops.mjs | 0 | `PASS registers three mutation routes \| PASS routes accept POST only \| PASS host index mounts the folder-ops module \| PASS creates an empty file ...` |
| host-session-move.mjs | 0 | `PASS rewrittenLog ... \| PASS apply registers the tool and command and exposes two undo functions` |
| host-skill-manager.mjs | 0 | `PASS adds invocation flags to frontmatter \| PASS preserves original frontmatter and body \| PASS updates existing flags without duplication \| PASS renames frontmatter name` |
| host-skill-market.mjs | 0 | `PASS skill market host routes, sources, preview and install` |
| market-expand.mjs | 0 | `PASS merged market-expand host routes, CSRF, updater helpers and client section` |
| market-peek.mjs | 0 | `PASS merged market peek helpers, storage compatibility and settings tab` |
| market-updater.mjs | 0 | `PASS market updater version check, approval-safe update, rollback and route origin guard` |
| organization.mjs | 0 | `PASS domain catalog, settings classification and host-common consolidation` |
| patch.mjs | 0 | `PASS bundle patch has one insert block \| PASS mounts local-suite row \| PASS patch mounts suite row plus billion-context gate rows — local-suite,compaction-basic,command-compact,preset-standard,preset-chat,preset-ptc,preset-minimal,preset-cordis,llm-deepseek,llm-deepseek-account \| PASS no duplicate row ids` |
| reference-collapse.mjs | 0 | `PASS @ candidate per-section collapse, idempotent zero-write apply, same-value echo termination, circuit breaker, keyboard/hover rules and disposal` |
| skill-market-e2e.mjs | 0 | 7 步 mock e2e：聚合 52 技能 / 7 分类 / 25 仓库、预览、确认安装、重复安装 409、GitHub 限流降级、安全边界 |
| skills-render.mjs | 0 | `PASS local-suite-skills tab is registered \| PASS skills tab renders without throwing: default loading state {"hosts":49,"cards":0,"dialogs":0,"root":true} \| loaded {"hosts":68,"cards":1,...} \| filters/add menu {"hosts":89,...}` |
| suite-switches.mjs | 0 | `PASS 通用 master switches default on and gate child plugins` |
| upstream-monitor.mjs | 0 | `PASS upstream monitor: version-only checks (npm dist-tags + GitHub tags), update flag, error paths, route guard and schedule cleanup` |

## 日志异常摘录

`%APPDATA%\@deepseek-ai\dsh-desktop\logs` 仅有 10 个 `crash-*`（最新 `crash-2026-12-26T08-39-56-096Z-host.log`，32533B，同批还有 08-39-44、08-39-32）。`main.js` 用 `app.getPath("logs")` 只写崩溃报告（`CRASH_REPORT_PREFIX = "crash-"`），当前 0.4 运行没有普通 host 日志可核查。

最新崩溃日志属于升级前的 `0.3.0-rc.5`：

```text
app: @deepseek-ai/dsh-desktop 0.3.0-rc.5, electron 44.11.5, node 24.22.3, phase startup
Error: dsh desktop host exited with 1: dsh: fatal load failure: Error: cannot get property "commands" without inject
  at billion-context/dist/agent/dsh-native.js:9:28642
  at host-billion-context.js:236
  at index.js:71 / index.js:83 / index.js:98
  at cordis/lib/index.js:385
renderer console: no error-level output
```

当前 1.23.0 的 `billion-context` 已声明 `export const inject = ['tools','commands','agents','connection']`；0.4 运行期间无新崩溃文件。

## profile 中失效的 override 清单

`cordis.patch.yml` 有 50 个顶层 override id。对照 0.4 core 行、preset 行、已启用 bundle 行及 profile 自身 insert 行，以下 20 个 override 在 0.4 当前组合中找不到目标行（多数来自已禁用或版本不兼容的 bundle）：

| override id | 原因 |
| --- | --- |
| better-workspace | 无对应 bundle/行 |
| dsh-browser-cdp | bundle 1.33.5 `incompatible-version` |
| dsh-browser-light-first | 无对应 bundle/行 |
| dsh-market-pro | 无对应 bundle/行 |
| dshmarket-update-helper | dshmarket 1.88.8 `incompatible-version` |
| dsh-prompt-rewriter | 独立 bundle 已禁用且已合并进 local-suite |
| dsh-unlag | bundle 已禁用 |
| dsh-whale-widget | 无对应 bundle/行 |
| notify-me | bundle 已禁用且 `incompatible-version` |
| openviking-memory-runtime | bundle 未启用/不兼容 |
| smart-model-router | bundle 1.4.0 `incompatible-version` |
| wallpaper-engine 及 8 个 `wallpaper-engine-*` 子行 | bundle 已禁用且 `incompatible-version` |

`ui-cua` 经复核在 `dsh-web-app/cua.patch.yml:2` 存在且 `include:ui-cua` 为 active，不属于失效行；`local-suite` 的 `config.autoCleanupEnabled: false` 命中本插件行，有效。

## 插件 cordis.patch.yml 在 0.4 的落点

- `include:local-suite`、`preset-*`、`llm-deepseek`、`llm-deepseek-account` 行均 active；`preset-*` 注入 `[biliBasicCompactionPolicy]` 已满足，说明 billion-context gate 已注册。
- `dsh-web-app/cordis.patch.yml:679-686` 明确顶层禁用 `compaction-basic`、`command-compact`、`tool-result-pruner`；五个 `presets/*.patch.yml` 又把 `compaction-basic` / `command-compact` 嵌套在 `cordis:group` id `compaction` 下。因此插件对顶层 `compaction-basic config.auto: false`、`command-compact disabled: true` 的覆盖成为无效覆盖。实际禁用由 `billion-context/dist/chunks/bili-NO2DZWOB.js` 的 `ctx.on("internal/config", ...)` 改写 preset `config.plugins` 兜底；0.4 cordis 4.3.0 仍保留 `internal/config` waterfall 与 `ctx.reflect.provide`，该兜底机制未被验证为失效。
- `llm-deepseek` / `llm-deepseek-account` 的 `retryPolicy.mode` / `retryableCodes` 与 0.4 `dsh-llm-retry` 一致；`dsh-llm-retry` 的报错只针对把 `retryPolicy` 写在 `llm-retry` 行本身，与本插件无关。

## 服务/API 兼容性与可复现失败

插件各 host 模块声明的 inject 中，`tools`、`commands`、`agents`、`connection`（含 `connection.fetch.register`）、`workspaceRegistry`、`sessionPersistence`、`sessionQuery`、`sessions`、`workspaceFiles`、`skills`、`workingDirectory`、`settings`、`pluginManager`、`approval`、`webServer`、`fs` 在 0.4 均存在；`workspaceRegistry.archivedSessionIds` 与 `unarchiveSession` 也仍存在（`dsh-workspace/lib/index.js:966,1054`）。客户端 `package.json` 引用的 10 个 `@deepseek-ai/dsh-client-*` 包在 0.4 均存在且 active。

### 失败 1：host 侧 `workspaces` 服务缺失，归档会话模块不启动

- 证据：`packages/dsh-local-suite/host-archived-sessions.js:13` 声明 `export const inject = ['connection', 'workspaceRegistry', 'workspaces', 'sessionPersistence', 'sessionQuery']`。0.4 全 asar 扫描只有客户端 `dsh-api-workspace-controller/lib/types/client/service.js:56` 的 `super(ctx, 'workspaces')`，host 侧无 `super(ctx, "workspaces")` 或 `provide("workspaces")`；host 控制器提供的是 `workspaceController`。`index.js` 的 `mountModule` 使用 `ctx.inject(deps, start)`，依赖缺失时 start 回调不会执行。
- 影响：`/api/local-suite/workspace-archives` 和 `/api/local-suite/workspace-archives-restore` 不注册，归档会话面板静默失效，无错误日志。
- 复现：启动 0.4 + 启用 local-suite 后调用 `GET /api/local-suite/workspace-archives?workspaceId=<id>`（认证后），或在 host 启动时检查 `ctx.inject` 是否解析 `workspaces`。`tests/host-archived-sessions.mjs` 直接调用 `apply(mockCtx)` 绕过了 inject 门禁，因此未捕获。

### 失败 2：`WorkspaceEntity.path` 已删除

- 证据：0.4 `dsh-workspace/lib/index.js:95-121` 的 `WorkspaceEntity` 只有 `defaultEnvironmentId`、`title`、`createdAt`、`updatedAt`、`sessionIds`，没有 `path` getter；`list()` 返回该实体数组。文档 `v0.4.0-alpha.1/workspace-environment/guide.zh.md` 也说明 `Workspace.path` 与 `status()` 已移除，改用 `defaultEnvironmentId` + `ctx.workspaceRegistry.environments.mainDirectory(id)`。
- 影响：`host-archived-sessions.js:62,69` 使用 `item.path` / `workspace?.path` 解析工作区目录；`host-session-move.js:190,221,350,366` 使用 `workspace.path` / `destinationWorkspace.path`。路径匹配与移动的目标路径均会退化为 `undefined`。
- 复现：在有工作区的 profile 中，用真实 `workspaceRegistry.list()` 调用归档会话过滤或 `session-move` 工具，观察匹配不到工作区或目标路径为 `undefined`。

### 边界：客户端运行时不可直接观测

`http://127.0.0.1:9240/` 及 `/api/local-suite/*`、`/api/health` 对无认证请求统一返回 `401 Unauthorized`；DevToolsActivePort(9222) 为旧文件、无监听。无法用只读方式确认客户端 slot 与 19 个子插件在 0.4 中的实际挂载结果。间接证据：`C:\Users\Lynn\.dsh\.dsh-local-suite-skill-trees.json`（565B）由 `host-skill-market.js:150` 写出且已更新，说明 skill-market host 模块在 0.4 已启动。
