# dsh-browser-hub

定制版 DSH 浏览器插件：左侧栏入口 + 内置书签 + 独立持久化浏览器环境 + 多账号。

## 功能

- **左侧入口**：DSH 左侧导航栏的“浏览器中心”按钮，点击进入中心面板（不需要从右侧栏进入）。
- **常用网站**：面板里维护书签（默认知乎、小黑盒、X），点击即在当前账号环境打开；可增删。
- **多账号环境**：面板顶部列出账号，默认“主账号”“第二账号”，可新建任意多个。切换账号即切换整套登录态。
- **保持登录态**：每个账号使用独立的 Chrome 用户目录，cookie / 登录跨 DSH 重启保留。
- **运行环境隔离**：插件浏览器用 `--user-data-dir` 指向自己的目录，不碰你日常浏览器的窗口、书签、缓存；清理日常浏览器数据不影响它。
- **Google 登录 / Chrome 形态**：默认探测并使用本机 Chrome（找不到时退到 Edge），以普通窗口启动并关闭自动化标记，可正常登录 Google。
- **右侧栏测试**：面板的地址栏旁有“在右侧栏打开”按钮，调用会话的右侧栏浏览器面板（需要会话已启用浏览器插件）。

## 存储位置

- 状态文件：`<DSH_HOME>/dsh-browser-hub/state.json`（账号、书签、端口）。本机实际为
  `C:\Users\Lynn\.dsh\dsh-browser-hub\state.json`。
- 每个账号的用户目录：`<DSH_HOME>/dsh-browser-hub/profiles/<账号id>/`，登录态就在这里。

## 实现要点

- 设计参考了 `wqty123/dsh-browser` 的浏览器载体与 `BuyukBang/dsh-browser-bookmarks` 的书签交互，
  但本插件是独立实现：现有 `dsh-builtin-browser` 只有单一 profile、没有左侧入口、没有书签管理。
- 两者可共存；本插件不修改 DSH 本体，也不改其他插件的代码。

## 实现要点

- **宿主半 `index.js`**
  - 在 `<DSH_HOME>/dsh-browser-hub/` 下维护 `state.json`（账号、书签、配置）。
  - 每个账号对应 `<DSH_HOME>/dsh-browser-hub/profiles/<id>/` 一个独立 Chrome user-data-dir。
  - 通过 `child_process.spawn` 以 `--user-data-dir=<dir> --remote-debugging-port=<port>` 启动
    Chrome/Edge；账号对应进程独立、cookie 持久化、与主浏览器完全隔离。
  - 注册 `webServer` 路由供左侧面板读写状态、启动/关闭环境、打开网址。
  - 注册工具 `browser_hub`，便于 Agent 侧调用（列出/添加/打开/关闭）。
- **客户端半 `client.js`**
  - 用 `ctx.slots.inject('sidebar.panellist', ...)` 注册左侧导航行；
  - 用 `ctx.slots.inject('main', ...)` 注册中心面板（书签宫格 + 账号选择 + 地址栏）。
  - 通过同源 HTTP 路由与宿主通信，React 组件用 DSH 的 `--dsw-alias-*` 主题变量。

## 限制

- 左侧面板与右侧栏浏览器面板由 DSH 客户端提供；真正“网页内容”由独立的 Chrome/Edge 窗口承载，
  这是保证 Google 登录与登录态持久化所必需的（Web 端 sandbox iframe 无法登录 Google）。
- 多账号的隔离粒度是“每账号一个浏览器 profile 进程”，不是同一进程内的多容器。
- Chrome/Edge 路径自动探测；可用配置 `executablePath` 覆盖。Web 端（浏览器里运行的 DSH）只能
  显示管理面板，实际浏览器进程由宿主机器启动。

## 安装

```bash
dsh plugin --profile desktop add ./dsh-browser-hub
```

或在插件市场 → 添加插件 → 选择本地目录。

## 目录

- `index.js`：宿主逻辑（服务、路由、工具、浏览器进程管理）
- `client.js`：浏览器半 UI（左侧入口 + 中心面板）
- `cordis.patch.yml`：bundle 注册
- `locale/`：中英元数据与界面文案
- `icon.svg`：图标（原创）
- `docs/DETAIL.md`：插件市场详情页
