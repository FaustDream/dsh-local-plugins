# dsh-session-workspace-move

DSH 插件：把**冷会话**从一个工作区移动到另一个工作区或虚拟分组文件夹。

## 它解决什么

DSH 的会话归属由两件事共同决定：会话日志第一行的 `cwd` 表头，以及工作区注册表里的 `sessionIds`。
官方界面只允许在同一个工作区里调整顺序，`dsh-better-workspace` 也明确把「会话跨工作区拖拽」列为限制。
本插件补上这一块：移动时同步改写表头、物理日志目录和工作区归属，会话 ID、历史事件与备份都保留。

## 组成

- `index.js`：宿主半。提供 `ctx.sessionWorkspaceMover` 服务、模型工具 `session_move` 与人类命令 `/session-move`。
- `client.js`：浏览器半。在「设置」里增加「跨工作区移动会话」面板，可列出会话/工作区、创建虚拟分组、执行移动。
- 零构建、零第三方运行时依赖，只使用 DSH 内置能力。

## 用法

### 设置面板

1. 打开设置 → 「跨工作区移动会话」卡片（顶层设置分区，不在插件配置子页里）。
2. 在「命令执行会话」里任选一个已存在的会话（命令需要一个会话作为入口，不会被当作模型消息）。
3. 点「刷新列表」，从会话列表点选一个会话（或从侧栏复制 Session ID 粘贴）。
4. 选择目标工作区；需要新分组时先在「新建虚拟分组」里填名字并创建。
5. 点「移动会话」。

虚拟分组本质上是位于会话存储根目录下 `virtual-groups/` 的真实目录，并注册为普通工作区。
这样任何侧栏插件都能立即按工作区显示它；之后也可以再用分组插件拖进显式分组。

### 模型工具

- `session_move(action: "list")` 列出工作区、会话和虚拟分组根目录。
- `session_move(action: "create_group", name)` 创建虚拟分组。
- `session_move(action: "move", sessionId, target, createGroup?)` 移动会话。

### 命令

- `/session-move list`
- `/session-move group <名称>`
- `/session-move to <sessionId> <workspaceId|工作区标题|分组名>`
- `/session-move {"action":"move","sessionId":"…","target":"…","createGroup":true}`

## 安全边界

- 只移动**冷会话**：当前打开或有运行中 Agent 的会话会被拒绝。
- 移动前把原日志复制为 `.bak-session-move-<时间>`；失败时尝试回滚目录、表头和工作区归属。
- 只改写持久化的第一行会话头 `cwd` 与所在目录，不重写任何历史事件；压缩日志按 Zstandard 帧分别处理，保留事件帧原始字节。
- 每次成功移动在会话存储根目录追加 `session-workspace-move-audit.jsonl` 审计记录。
- 依赖 DSH 当前的工作区注册表内部结构来刷新冷会话表头缓存；如宿主大版本改动该内部缓存，需要相应升级本插件。

## 安装

安装时选择本目录即可（设置 → 插件 → 添加插件 → 本地目录），或在 profile 中加入：

```yaml
- insert:
    - id: session-workspace-move
      name: 'dsh-session-workspace-move'
```

安装后重启 DSH。

## License

MIT
