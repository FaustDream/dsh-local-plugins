# dsh-browser-hub

定制版 DSH 浏览器插件：**从左侧栏点击进入，整个主区域（左侧栏以外）都是网页**，像插件中心一样占满主界面，不再只显示右侧栏那一小块，也不是独立浏览器窗口。

## 功能

- **左侧入口，整块主区域是网页**：点击左侧导航栏的“浏览器中心”，`main` 面板铺满左侧栏以外的全部区域；面板内嵌一个真实的 Chromium webview，占满除顶部一细条工具栏外的所有空间。
- **真实 Chrome 内核**：网页由 DSH 桌面宿主批准的浏览器 guest 承载（`window.dshDesktop.browser.acquire` + `<webview>`），是可交互的真网页，不是 sandbox iframe。
- **收藏 / 保存网站**：顶部 ☆ 按钮展开收藏夹，可“收藏当前网页”，点击任一条直接跳转；书签写在宿主状态文件里，重启保留。默认带知乎、小黑盒、X。
- **多账号 / 多环境**：顶部账号胶囊切换账号，每个账号用不同的 `workspace` key 向宿主申请**独立存储分区**，登录态、cookie 相互隔离；可新建账号。
- **保持登录态**：网页在宿主批准的分区里保存 cookie；同一账号的分区键稳定，重开面板仍保持登录。
- **系统 Chrome 兜底**：顶部 ↗ 按钮把当前网址在系统 Chrome / Edge 中打开（独立用户目录，长期持久化），适合需要跨 DSH 重启长期保留的场景。

## 工作原理

- **宿主半 `index.js`**：维护 `state.json`（账号、书签、配置），注册 `webServer` 路由供面板读写；并可为每个账号启动带独立 `--user-data-dir` 的系统 Chrome（↗ 用）。
- **客户端半 `client.js`**：
  - `ctx.slots.inject('sidebar.panellist', ...)` 注册左侧导航行；
  - `ctx.slots.inject('main', ...)` 注册占满主区域的面板；
  - 面板挂载时通过桌面桥 `browser.acquire('browser-hub:profile:<账号id>')` 拿到 `{lease, partition}`，创建 `<webview partition=… src=about:blank#<lease> name=<lease>>` 并 append 到视口容器；宿主校验通过后加载网页。
  - 切账号 → 释放旧 lease、按新 workspace 重新 acquire，得到隔离的新分区。

## 存储位置

- 状态文件：`<DSH_HOME>/dsh-browser-hub/state.json`（账号、书签、端口）。本机为 `C:\Users\Lynn\.dsh\dsh-browser-hub\state.json`。
- 系统 Chrome 用户目录（↗ 用）：`<DSH_HOME>/browser-hub/profiles/<账号id>/`。
- 内嵌 webview 的 cookie 位于宿主批准的 browser guest 分区，由 DSH 管理。

## 限制

- 内嵌网页依赖**桌面版 DSH**（Electron 宿主暴露 `window.dshDesktop.browser`）。Web 端访问 DSH 时会显示提示，不渲染网页；可用 ↗ 在系统浏览器打开。
- 账号隔离粒度是“每个账号一个浏览器 guest 分区”，同一账号的多个页面共享登录态。
- 这个文件不是官方插件，修改 DSH 本体或其他插件功能不在范围内。

## 安装 / 更新

源码在工作区 `D:\DSH插件\dsh-browser-hub`，通过 `link:` 装进 desktop profile，改动会被 HMR 加载；远程私有仓库 https://github.com/FaustDream/dsh-browser-hub 。
