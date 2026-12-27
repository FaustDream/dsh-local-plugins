# dsh-local-suite 升级差异审计：DSH 0.3.0-rc.5 → 0.4.0-rc.1

审计对象：`packages/dsh-local-suite`（v1.23.0，`engines.dsh` 为 `>=0.2.2-rc.1 <0.5.0-0`）。目标版本为当前运行的 DSH `0.4.0-rc.1`。

依据：指南目录 `<DSH 安装目录>\resources\app.asar\dsh\node_modules\@deepseek-ai\dsh\docs\upgrade-guide\`，下文简写为 `guide/`，实际文件为 `guide/<版本>/<条目>/guide.zh.md`（英文对应 `guide.md`）；0.4 行为同时对照同一 app.asar 内 `@deepseek-ai/dsh-*` 源码。本次为只读审计，未修改插件源码或 profile，未调用 `plugin_manager` 写操作。

## 结论

确定破坏 4 处，全部集中在**工作区模型 v3（Workspace 移除 `path` / `status()`，改用 `defaultEnvironmentId` + `environments.mainDirectory()`）**与 `WorkspaceFileScope.workspaceRoot` 移除；核心阻塞是 `host-session-move.js` 的跨工作区移动链路。其余指南变更多数未命中套件调用点，少数存在兼容期或运行时覆盖风险，列在「可能受影响」。

| 等级 | 模块 | 影响 | 主依据 |
| --- | --- | --- | --- |
| 确定破坏 | `host-session-move.js` | 跨工作区/虚拟分组移动会话整条链路失败，`projectKey(undefined)` 抛错 | `guide/v0.4.0-alpha.1/workspace-environment/guide.zh.md` |
| 确定破坏 | `host-archived-sessions.js` | 宿主模块不激活；即使激活，归档列表按路径过滤恒空 | `guide/v0.4.0-alpha.1/workspace-environment/guide.zh.md` |
| 确定破坏 | `host-file-editor.js` | 冷会话文件编辑回退失效，`?host=` 地址语义未适配 | `guide/v0.4.0-alpha.2/explicit-hostid-workspace-files/guide.zh.md` |
| 确定破坏 | `host-skill-manager.js` | 其他工作区的技能根目录不再被扫描 | `guide/v0.4.0-alpha.1/workspace-environment/guide.zh.md` |
| 可能受影响 | `client.js`、`archive-manager/`、`billion-context/` 等 | associate 冒号迁移、运行时覆盖、压缩门禁、测试桩 | 见第二节 |
| 不受影响 | `cordis.patch.yml`、其余宿主/客户端模块 | 无破坏性命中 | 见第三节 |

## 一、确定破坏

### 1.1 `host-session-move.js`：跨工作区移动依赖已删除的 `Workspace.path`

- 指南：`guide/v0.4.0-alpha.1/workspace-environment/guide.zh.md`、`guide/v0.4.0-alpha.1/workspace-client-environments/guide.zh.md`、`guide/v0.4.0-alpha.1/workspace-identity-by-id/guide.zh.md`
- 变更：0.4 宿主 `Workspace`（`dsh-workspace/src/types.ts:180-262`）只有 `id`、`defaultEnvironmentId`、`title`、`sessionIds` 等字段，**没有 `path`、没有 `status()`**；主目录改由 `ctx.workspaceRegistry.environments.mainDirectory(workspace.defaultEnvironmentId)` 取得，`registry.create(path,title)` 仍可用，`resolveByPath()` 变为异步。`workspaceRegistry.attachSession(sessionId)` 不再比较 `cwd`，归属由会话所有权表判定，且工作区标题允许重复。
- 命中位置与后果：
  - `host-session-move.js:186-193`：`workspaceView()` 取 `workspace.path`、`isVirtual(workspace.path)` → 均为 `undefined`。
  - `host-session-move.js:221`：`samePath(workspace.path, header.cwd)` → 归属工作区恒为 `undefined`。
  - `host-session-move.js:350`、`:366`：overlay 分支按路径匹配目标工作区失败，`to: destination.path` 为 `undefined`；按 id/title 命中时仍可继续，但回执与日志字段失真。
  - `host-session-move.js:432-433`、`:436`：非 overlay 分支 `samePath(fromCwd, destination.path)` 恒假；`projectKey(destination.path)` 在 `undefined` 上调用 `.length` 直接抛错，移动中断并触发回滚。
  - `host-session-move.js:460`、`:472`、`:484`、`:486`、`:498`：改写日志头 `cwd`、定位源工作区、写缓存 `newHeader.cwd`/`internal.sessionPaths`、移动后核验全部依赖 `destination.path`。
  - `host-session-move.js:526`、`:556`、`:570`：回滚删除目录与广播结果 `to` 使用 `destination.path`。
  - `host-session-move.js:258`：按标题去重校验在 0.4 过严（新版本允许同名工作区，应以 `workspaceId` 为准）。
- 正确新形式：新增 `mainDir(workspace) = ctx.workspaceRegistry.environments?.mainDirectory?.(workspace.defaultEnvironmentId)`（仅在需要兼容旧宿主时回退 `workspace.path`），替换以上所有 `workspace.path` / `destination.path` 读取；`newHeader.cwd` 写为 `mainDir(destination)`，`internal.headers` / `sessionPaths` 同步更新；`detachSession` 后 `attachSession(sessionId)` 保留（来源先摘除仍必要，见 0.4 `WorkspaceSessionOwnedError`）；移动后核验比较 `persistence.stat(sessionId).header.cwd` 与 `mainDir(destination)`；回滚删除 `mainDir(destination)`；放宽或移除 `:258` 标题去重。`createGroupUnlocked()` 第 271 行 `registry().create(directory, name)` 仍有效，无需改。
- 同文件未破坏项：`ctx.agents?.get?.(id)?.status`、`.cancel()`、`.inbox?.hasPending`（`host-session-move.js:223,281,304,314-316`）与 0.4 `dsh-agent/src/runtime-types.ts:248` `cancel(cause, options?)` 一致。

### 1.2 `host-archived-sessions.js`：模块注入不可满足 + 归档列表按 `workspace.path` 过滤

- 指南：`guide/v0.4.0-alpha.1/workspace-environment/guide.zh.md`、`guide/v0.4.0-alpha.1/workspace-client-environments/guide.zh.md`
- 命中位置与后果：
  - `host-archived-sessions.js:13`：`inject = ['connection', 'workspaceRegistry', 'workspaces', 'sessionPersistence', 'sessionQuery']`。0.4 宿主提供 `workspaceRegistry`（`dsh-workspace/src/index.ts:397`），`workspaces` 只在客户端提供（`dsh-api-workspace-controller/lib/types/client/service.js:56`）。这是存量注入错误，`ctx.inject()` 条件下宿主模块不会激活，0.4 下依旧阻断该面板。
  - `host-archived-sessions.js:62`：在 `ctx.workspaceRegistry.list()` 结果上取 `item.path` → `undefined`。
  - `host-archived-sessions.js:69`：`resolvedPath = workspace?.path ?? workspacePath` → 丢失注册表工作区主目录。
  - `host-archived-sessions.js:88`：`if (!samePath(header.cwd, workspace.path) && !matchesId) continue` → 按注册表项命中后，`workspace.path` 为 `undefined`，仅当 `header.workspaceId` 恰好存在才不过滤，归档列表在路径场景下变空。
- 正确新形式：从 `inject` 删除 `'workspaces'`（需要 UI 工作区快照时改为可选 `ctx.get('workspaces')?.list?.getSnapshot?.()?.items`）；注册表工作区一律用 `environments.mainDirectory(item.defaultEnvironmentId)` 求主目录；关联优先用 `header.workspaceId === resolvedId`，路径仅作兼容回退；响应体 `workspace.path` 填解析出的主目录。

### 1.3 `host-file-editor.js`：冷会话回退的 `WorkspaceFileScope.workspaceRoot` 已移除

- 指南：`guide/v0.4.0-alpha.2/explicit-hostid-workspace-files/guide.zh.md`
- 变更：0.4 `WorkspaceFileScope`（`dsh-api-workspace-files/src/scope-auth.ts:36-41`）由 `{sessionId, workspaceRoot}` 改为 `{sessionId, roots: readonly WorkspaceRootBinding[]}`，每个绑定含 `{host:{kind:'local'}|{kind:'exec-host',id}, rootDir}`；文件地址带 `?host=<hostId>`，所有 RPC 的 `location` 为 `{path, hostId?}` 且 `path` 必须是绝对路径。
- 命中位置与后果：
  - `host-file-editor.js:74-75`：冷会话（无 `header.cwd`）回退读 `scope?.workspaceRoot` → `undefined`，第 80 行直接抛 400 `session workspace is unavailable`。
  - `host-file-editor.js:44-60`：`parseSessionFileAddress()` 用 `address.search(/[?#]/)` 截断并丢弃 `?host=<hostId>`，后续按本地 `cwd` 拼接绝对路径，无法表达 exec-host 根目录。
- 正确新形式：`cwd = scope?.roots?.find((r) => r.host?.kind === 'local')?.rootDir ?? scope?.roots?.[0]?.rootDir`；解析地址时保留 `hostId`，若目标为非本地 root，要么按 `roots` 中对应 `host.id` 传 `location.hostId` 并拒绝本地 `fs` 写入，要么明确返回 400 不支持远端编辑，避免把远端相对路径落到本地文件系统。

### 1.4 `host-skill-manager.js`：工作区技能根目录收集读到 `undefined`

- 指南：`guide/v0.4.0-alpha.1/workspace-environment/guide.zh.md`
- 命中位置：`host-skill-manager.js:438-439` `for (const workspace of ctx.workspaceRegistry?.list?.() ?? []) add(workspace.path ?? workspace.cwd)` → 0.4 `Workspace` 两字段皆无，除当前会话 cwd 与 `workingDirectory.defaultDirectory` 外，其他工作区的 `.agents/skills` / `.dsh/skills` 不再纳入扫描。
- 正确新形式：`add(ctx.workspaceRegistry.environments?.mainDirectory?.(workspace.defaultEnvironmentId))`，并对 `undefined` 做防御。

## 二、可能受影响

| # | 模块 / 位置 | 指南 | 风险与建议 |
| --- | --- | --- | --- |
| 2.1 | `client.js:6571,12845,28699,28713,31979` 及内联 `archive-manager` 客户端 bundle `client.js:15662` | `guide/v0.4.0-alpha.1/cordis-associate-colon/guide.zh.md` | `inject` 与 `ctx.inject` 仍用点号：`remote.commands`、`remote.session`、`remote.models`、`uiSession.sessionStatus`、`uiSession.pendingInteractions`。0.4 运行时把 `.` 归一为 `:` 并静默兼容，未来移除；建议改为 `remote:commands`、`remote:session`、`remote:models`、`uiSession:sessionStatus`、`uiSession:pendingInteractions`。另 `dsh-client-ui-session-status/README.zh.md:32` 要求读取 `ctx.uiSession.sessionStatus` 时同时注入 `'uiSession'` 与 `'uiSession:sessionStatus'`；`client.js:6571` 目前只声明 `'uiSession'` 且未读该属性，若后续读取需补齐。 |
| 2.2 | `archive-manager/workspace.js:452,1853-1913`、`archive-manager/contracts.js:11-32`、`archive-manager/host-install.js` | `guide/v0.4.0-alpha.1/workspace-environment/guide.zh.md`、`guide/v0.4.0-alpha.1/workspace-client-environments/guide.zh.md` | 上游 `ArchiveWorkspaceRegistry extends WorkspaceRegistry`，`installArchiveWorkspace` 把子类方法拷到活实例并绑定 `typertRemote`。`contracts.js` 的 `resolveWorkspaceMainDirectory` 已适配 v3；子类仍引用 `invalidSessionPaths` / `missingSessionPaths` / `typertRemote`（0.4 中部分已不存在，代码有可选/门控处理），静态未证实崩溃，但 monkeypatch 覆盖宿主实现风险较高。需在真实宿主验证工作区创建、归档/恢复、会话移动，以及 Typert 命名空间 `workspaceRegistry` 与 overlay 方法优先级。 |
| 2.3 | `billion-context/dist/agent/dsh-compaction-gate.js`、`host-billion-context.js:159`、`host-billion-context-gate.js` | `guide/v0.4.0-alpha.1/compaction-pressure-trigger/guide.zh.md`、`guide/v0.3.0-rc.4/compaction-basic-retain-keys/guide.zh.md`、`guide/v0.3.0-rc.4/compaction-summary-output-room/guide.zh.md` | 内置门禁按 preset `config.plugins` 中 `name === '@deepseek-ai/dsh-compaction-basic' / '@deepseek-ai/dsh-command-compact'` 结构匹配并禁用；0.4 标准 preset 仍含这两行，匹配仍成立。但 0.4 `compaction-basic` 新增 `trigger`、`thresholdRatio`、`headroomTokens` 与按 headroom 推导 `maxTokens`，内置 gate 的原生阈值假设未同步；0.3.0-rc.4 事件的 `agent/request-error → agent/request-finish` 亦需实测。关注双重压缩或压力触发失效。 |
| 2.4 | `host-session-move.js:258` | `guide/v0.4.0-alpha.1/workspace-identity-by-id/guide.zh.md` | 0.4 允许重复工作区标题，`workspace.rename` 也不再报 `workspace/name-conflict`；创建虚拟分组前的标题去重可能导致合法同名分组被拒。建议改为按 id 判断或仅提示。 |
| 2.5 | `archive-manager/session-move.js:347-348` | `guide/v0.4.0-alpha.1/workspace-environment/guide.zh.md` | `persistence.locate({id,cwd})` 依赖 JSONL 后端的私有 `locate(meta)`，抽象 `SessionPersistence` 未声明该方法；更换持久化后端时存在失败风险。 |
| 2.6 | `tests/*.mjs`（如 `tests/host-session-move.mjs`、`tests/host-archived-sessions.mjs`、`tests/host-file-editor.mjs`） | `guide/v0.4.0-alpha.1/workspace-environment/guide.zh.md` | 现有桩按旧形态构造 `workspace.path`、`scope.workspaceRoot`、`ctx.workspaces`；全绿不能证明 0.4 兼容，修复确定破坏时需同步更新桩为 `defaultEnvironmentId` + `environments.mainDirectory` + `roots`。 |
| 2.7 | 客户端新增工作区/会话事件面 | `guide/v0.4.0-alpha.1/workspace-client-environments/guide.zh.md`、`guide/v0.4.0-alpha.2/workspace-session-stop-session-ids/guide.zh.md`、`guide/v0.4.0-alpha.2/session-search-remote-stream/guide.zh.md` | `client.js` 未见调用 `workspace/follow` 的 `environments`、`environment/change`、`workspace.edit`、`workspace/session-stop` 新载荷或 `session/searchStream`，故无直接破坏；但多环境工作区下侧栏归档过滤、会话拖拽目标与移动结果展示是否仍一致，需要实测。 |

## 三、不受影响

| 范围 / 文件位置 | 指南 | 判定依据 |
| --- | --- | --- |
| `cordis.patch.yml:1-32`（preset id、`compaction-basic auto:false`、`command-compact disabled:true`、`llm-deepseek` / `llm-deepseek-account` retryPolicy） | `guide/v0.3.0-rc.4/compaction-basic-retain-keys/guide.zh.md`、`guide/v0.4.0-alpha.1/compaction-pressure-trigger/guide.zh.md` | 0.4 `dsh-base/cordis.patch.yml` 与 `dsh-web-app/presets/{standard,chat,ptc,minimal,cordis}.patch.yml` 仍用相同顶层 id；套件未设置 `compactionRetries` / `retainTail` 等失效键。`package.json` 的 `engines.dsh` 已覆盖 `0.4.0-rc.1`。 |
| 全仓事件、定时器与 AgentLoop API | `guide/v0.4.0-alpha.1/cordis-event-options/guide.zh.md`、`guide/v0.4.0-alpha.1/cordis-std-timer/guide.zh.md`、`guide/v0.4.0-alpha.2/agent-loop-create/guide.zh.md`、`guide/v0.4.0-alpha.1/agent-carrier/guide.zh.md`、`guide/v0.3.0-rc.4/agent-request-finish-event/guide.zh.md` | 所有 `host-*.js`、`client.js` 与嵌套包均无 `ctx.timer`、三参布尔 `ctx.on/once`、`ctx.agentLoop.create`、`agent/request-error`、`agentCarrier` 命中；`client.js:32187` 的 `ctx.on('connection/reset', fn)` 为两参。 |
| 远程命令与输入触发器 | `guide/v0.4.0-alpha.2/client-commands/guide.zh.md`、`guide/v0.4.0-alpha.2/input-trigger/guide.zh.md` | `client.js:5968,5983,32157,6343-6359` 按 `{ok, value}` 与 `result.text` 解析，与 0.4 `RemoteResult<T>` 及 `CommandExecution` 一致；标准 Web bundle 已挂载 `dsh-client-commands`/`dsh-client-ui-commands` 与 `dsh-client-input-trigger`/`dsh-client-ui-input-trigger`（`dsh-web-app/cordis.patch.yml:493-502`），套件无需自建；未命中 `inputTrigger` / `InputTrigger`。 |
| 设置页、槽位与 DOM 选择器 | `guide/v0.4.0-alpha.2/conversation-scroll-marks/guide.zh.md`、`guide/v0.4.0-alpha.2/transcript-width-variables/guide.zh.md`、`guide/v0.4.0-alpha.1/workspace-client-environments/guide.zh.md` | `client.js:31850-31860` `configForms.get()` 接受 `'ready'`；`plugins.bundle.config`（`:32134`）、`sidebarRightTabs`（`:5098-5122`）、`archivedFilter` store（`:4164-4185`）、`commandUi.register/dismiss`（`:32244/32246`）、`contextMenus.register`（`:5131-5215`）在 0.4 均保留。使用的 `[data-conversation-scroll]`、`[data-composer-seat]`、`[data-composer-card]`、`[data-conversation-tabs]`、`[data-conversation-session]`、`[data-row-key]`、`[data-sidebar-list-area]` 仍由 0.4 渲染；未使用 `data-conversation-overscroll` / `scroll-anchor` / `composer-overlay` 及 `--dsh-chat-content-width` / `--dsh-composer-card-max-width`。 |
| 会话搜索、文件预览、PTC | `guide/v0.4.0-alpha.2/session-search-remote-stream/guide.zh.md`、`guide/v0.4.0-alpha.2/session-search-service/guide.zh.md`、`guide/v0.4.0-alpha.1/new-file-preview-removal/guide.zh.md`、`guide/v0.4.0-alpha.2/ptc-remove-execution-mode/guide.zh.md` | 套件无 `session/search`、`sessionSearch`、`newFilePreview`、`executionMode` 调用点。 |
| 嵌套包与其余宿主模块 | `guide/v0.4.0-alpha.3/llm-type-map-declarations/guide.zh.md` 等 | `brief-sidebar/index.mjs`、`prompt-rewriter/index.js`、`rewind/lib/{index.js,client.js}` 与 `host-market-updater.js`、`host-market-expand.js`、`host-folder-list.js`、`host-folder-ops.js`、`host-skill-market.js`、`host-upstream-monitor.js`、`host-billion-context-gate.js` 未命中 0.4 破坏性 API；`rewind` 依赖的 `createUserMessage`、`SessionLogOffset`、`resolveDshHome` 仍在 0.4 导出。0.4-alpha.3 的 `declare module` 路径变更只影响 TS 类型声明，套件为 JS。`host-common.js` 的 `json(status, body)` 顺序未变。 |

## 四、后续核查顺序（只读验证，交主代理执行）

1. 在真实 0.4.0-rc.1 宿主读取 `workspaceRegistry.list()[0]` 的 `defaultEnvironmentId`、`environments.mainDirectory(...)`、`archivedSessionIds`、`workspaceFiles.scopeOf` 的 `roots`，确认上述新形式与实际对象一致。
2. 逐项修复 4 处确定破坏，并更新第 2.2、2.3 节的运行时风险验证：跨工作区移动（overlay 与非 overlay）、冷会话文件编辑、工作区归档面板、技能目录扫描、billion-context 压缩触发、archive-manager 的 Typert 命名空间与覆盖优先级。
3. 更新 `tests/*.mjs` 的 workspace v3 测试桩，跑全量 `tests/*.mjs` 与 `npm pack --dry-run`，再由 `plugin_manager` 触发重组并核对 `application` 与 `diagnostic`。
