# dsh-browser-hub

左侧栏的浏览器中心：点一下，左侧栏保留，其余区域变成全屏网页。

实现方式：给 DSH 桌面宿主打一个最小补丁，暴露 `dshDesktop.browser.mainViews`。
插件在 `main` 插槽里放一个占位区域，宿主创建原生 `WebContentsView`，
插件按占位区域的真实矩形持续同步边界。网页完全由宿主合成，铺满左侧栏之外的区域。


## 1.1.0 更新

- Google 弹窗：宿主补丁在创建原生视图时设置 Chrome 158 UA，且位于首次导航之前。
- 启动更快：状态读取与 lease 获取并行；bounds 在首次导航前安装，避免 0×0 首帧。
- 代码精简：移除外部 Chrome/Edge 启动器、进程注册表、端口分配与布局调试字段；host 半减半。
- 回归：新增 `tests/property.mjs`，覆盖已修 bug 和不变量；`npm test` 包含它。
- 不变量清单见 [INVARIANTS.md](docs/INVARIANTS.md)。

## 宿主补丁

当前 DSH 版本：`0.2.2-rc.5`。补丁安装必须在 DSH 完全退出后、从外部终端执行：

```sh
node host/install-mainview.mjs
```

也可以直接双击 `host/install-when-closed.cmd`：它只等**可见的 DSH 主窗口**关闭，
随后清理残留 helper、自动打补丁、启动 DSH，并把过程写到 `host/install-watch.log`。

验证是否装好：

```sh
cat "C:/Users/Lynn/AppData/Local/Programs/DeepSeek Harness/resources/app/dsh-mainview-patch.json"
```

它会把 `resources/app.asar` 解包到 `resources/app`，把原归档改名为
`app.asar.before-mainview`，并备份 `lib/main.js`、`lib/preload-app.cjs` 与 CLI 启动脚本。
卸载用 `node host/restore-mainview.mjs`。

## 用法

1. 安装宿主补丁并重启 DSH。
2. 左侧栏点「浏览器中心」。
3. 地址栏输入网址回车；工具栏只有后退、前进、刷新、地址和收藏。

## 能力

- **整块主区域显示网页**：网页用桌面宿主批准的浏览器 guest 承载（不是 sandbox iframe），可交互、可登录。
- **收藏**：存在本机状态文件里，可增删，默认带知乎、小黑盒、X。
- **多账号**：每个账号一个独立的浏览器存储分区，登录态互不影响；可继续新建。
- **持久登录的备选路径**：☆ → 「在系统 Chrome 打开」，用独立 `--user-data-dir` 启动本机 Chrome，登录跨 DSH 重启保留。

## 登录态能保留到哪一步

| 场景 | 登录态 |
|---|---|
| 在同一网页里跳转、切账号再切回 | 保留 |
| 切到别的左侧栏面板再回来 | 保留（同一 DSH 运行期内分区不变） |
| 重启 DSH 后回到内嵌网页 | **不保留** |
| 用「在系统 Chrome 打开」 | 保留，跨重启 |

内嵌网页的存储分区由桌面宿主分配，进程内有效、不落盘；宿主没有给插件暴露指定 `persist:` 分区的接口，
所以「重启后仍登录」只能走系统 Chrome 那条路径。这是宿主限制，不是本插件可以绕过的。

## 测试

```bash
node tests/client.mjs          # 注册、i18n 键、渲染结构，无需浏览器
node tests/routes.mjs          # 路由校验、并发写入、延迟
```

最近一次结果：client 14/14 通过；routes 11/11 通过，`state` 读取 p50 ≈ 0.5 ms，
写入 p50 ≈ 4 ms，20 个并发写入 20/20 落盘。

## 存储位置

- 状态文件：`<DSH_HOME>/dsh-browser-hub/state.json`（本机 `C:\Users\Lynn\.dsh\dsh-browser-hub\state.json`）
- 系统 Chrome 的账号目录：`<DSH_HOME>/dsh-browser-hub/profiles/<账号id>/`

## 实现

- **宿主半 `index.js`**：状态读写（读改写都在写队列里，避免并发覆盖）、`/state` `/action` `/diagnostic` 三个路由、
  隔离 Chrome 进程的启动与关闭。不注册任何工具，避免每轮多带 schema。
- **客户端半 `client.js`**：往 `sidebar.panellist` 注册左侧栏入口、往 `main` 注册同 id 的主面板；
  用 `webview` + 宿主 `acquire/release` 租约承载网页。
- 不修改 DSH 本体，也不改其他插件。

MIT License.