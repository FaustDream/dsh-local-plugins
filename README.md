# dsh-browser-hub

定制版 DSH 浏览器插件：左侧栏入口 + 内置书签 + 独立持久化浏览器环境 + 多账号。

## 目标（来自需求）

1. **左侧入口**：在 DSH 左侧导航栏增加一个“浏览器”按钮，点击后进入二级菜单/面板。
2. **打开与保存网站**：面板里维护书签（知乎、小黑盒、X 等），点击即打开，不用再切到系统浏览器。
3. **保持登录态**：使用 DSH 私有、持久化的 Chrome/Edge 用户目录，重启不丢 cookie / 登录。
4. **运行环境隔离**：插件浏览器与主浏览器隔离；清主浏览器缓存不影响插件环境。
5. **右侧栏独立测试环境**：可把任意页面送入右侧栏浏览器面板，作为与会话并排的测试环境。
6. **谷歌账号 / Chrome 形态**：默认用本机 Chrome，以 `--user-data-dir` 启动，可正常登录 Google。
7. **多账号多环境**：每个账号 = 一个独立 `user-data-dir`，两个账号两套 cookie，互不干扰。

## 与现有插件的关系

- 合并自 `wqty123/dsh-browser`（`dsh-builtin-browser`）的浏览器载体与持久化思路，以及
  `BuyukBang/dsh-browser-bookmarks` 的书签交互；但不是简单复制：
  - 现有 `dsh-builtin-browser` **只有单一 profile**、**没有左侧入口**、**没有书签管理**；
  - 本插件新增左侧面板、书签管理器、按账号命名的多Profile 环境。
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
