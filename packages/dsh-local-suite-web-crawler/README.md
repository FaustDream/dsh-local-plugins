# 网络收藏（dsh-local-suite-web-crawler）— 多站点收藏面板与抓取组件

DSH 本地工具合集里的网络收藏组件（组件行 `local-suite-web-crawler`），人工点击抓取并查看多个站点的收藏，不调用 AI / 大模型；如需定时抓取可用 DSH 原生定时任务。

当前支持四个独立页签：

1. **X**：X（Twitter）已保存的帖子与原图；
2. **知乎**：知乎收藏夹中的回答 / 文章与原图；
3. **小黑盒**：小黑盒「我的收藏」中的帖子与原图；
4. **GitHub 点星**：GitHub 已加星的项目（描述、语言、星标 / 分支数、加星时间），支持直接取消点星。

各站点统一导出 Markdown（内嵌本地图片）、Excel 友好 CSV（带 UTF-8 BOM）与 JSON。

组件目录：`packages/dsh-local-suite-web-crawler`（由原独立插件 `dsh-web-crawler` 整体迁入）。由原 `dsh-x-crawler` 更名扩展而来，旧工具 `x_bookmarks` 保留为兼容别名，原有 X 书签库、导出文件与登录态已完整迁移。

## DSH 界面

收藏面板作为官方右侧栏的「收藏」页签运行（右侧栏「开始」引导页也有「收藏」卡片入口），可与其他右侧栏页签切换、拆分、浮动或收起，不遮挡对话和其他功能。点击左侧栏底部的「收藏」按钮会展开右侧栏并切到该页签；若当前停在插件市场等全局页面，会先回到会话视图再打开右侧栏；再次点击则收起右侧栏。左侧栏底部的「收藏」入口按钮可以在「本地工具设置 → 网络收藏」标签中随时关闭或打开（总开关在「通用 → 小功能一览 → 网络收藏」）；关闭后右侧栏的「收藏」页签与收藏面板本身不受影响，仍可从右侧栏页签打开。

面板最顶上是四个页签，每个页签自带独立登录状态圆点（绿=已登录，红=凭据失效），登录按钮与刷新按钮只作用于当前页签：

- 每个站点首次使用点对应的「登录 X / 登录知乎 / 登录小黑盒 / 登录 GitHub」，在弹出的**插件独立 Edge 窗口**登录一次（不碰日常 Chrome）；登录成功后窗口自动收回屏幕外；
- 登录态分别按 `auth_token` / `z_c0` / `heybox_id + pkey` / `user_session` 持久化；哪个凭据失效，只切到对应页签补登录即可；
- 点「同步」全量对账当前站点：远端新增、修改和**远端已取消的收藏**都会同步到本地（打开页面数明显不一致时也会提示远端条数）；X 另有「增量」按钮，遇到连续已保存内容即提前停止、只增不删；打开面板只读取 `data/store.json`，不触发抓取、不调用 AI；
- 支持关键字搜索、加载更多；GitHub 卡片有「取消点星」，优先直接调官方 REST API 移除远端点星并同步本地列表与导出文件（无需打开浏览器）；
- 「关闭后台」按钮立即结束后台浏览器进程；平时后台浏览器在抓取结束后也会在空闲默认 5 分钟后自动关闭。

后台浏览器与防误删说明：

- GitHub 抓取与取消点星优先走官方 REST API（Token 依次取 `settings.githubToken`、环境变量 `GITHUB_TOKEN`/`GH_TOKEN`、本机 `gh auth token`），不开浏览器、返回精确 `starred_at` 与星标数；无 Token 时回退到后台浏览器同源 `/stars` 抓取。
- 其它站点（X / 知乎 / 小黑盒）默认用**有头 Edge 离屏运行**（`--window-position=-32000,-32000` + CDP 焦点/生命周期模拟）：窗口完全在屏幕外，不弹窗、不抢焦点，同时避开 X 对 `--headless` 的 403 拦截。只有交互式登录才临时把窗口恢复到桌面中央。
- X 每次抓取新建独立标签页并等待流式 SSR Suspense 标记清空后再滚动，避免复用旧标签页卡在半渲染状态。`sync`/`full` 只有在真正滚到底且未触发大量删除护栏时才移除本地多余条目；若单次预计删除超过阈值（默认 25 条或存量 50%），自动跳过删除并返回 `skippedPrune` 提示，可加 `force: true` 强制执行。

## 技术要点

- 零依赖 CDP 客户端（Node 原生 WebSocket 帧收发），驱动系统 Edge/Chrome 的独立 `--user-data-dir`（`data/browser-profile/`），不碰日常 Chrome 配置，也不与 `dsh-browser-cdp` 抢会话。可在 `data/settings.json` 设 `browserPath`。
- 图片下载自动识别 Windows 系统代理（如 `127.0.0.1:7897`），通过 CONNECT 隧道取回原图，不受 CORS 限制；X 图片自动从缩略图 URL 升级到 `name=orig` 原图。
- 知乎通过页面自身 `fetch` 获取收藏夹与内容（`/api/v4/people/<token>/collections` → `/api/v4/collections/<id>/items`），避免站点签名问题；小黑盒在后台标签页捕获并翻页拉取收藏接口（滚动全部可滚容器直到 `has_next=0`）；GitHub 优先走官方 REST API（`/user/starred` 与 `DELETE /user/starred/{owner}/{repo}`），无 Token 回退到后台 `/stars` 同源分页与表单 CSRF。
- 图片下载失败不中断抓取：单张失败记入 `failedImages`，其余正文与图片照常导出。

## 工具 `web_crawl`

随本地工具合集 bundle 以组件行 `local-suite-web-crawler` 分发，旧工具 `x_bookmarks` 继续可用（固定 `site: 'x'`）。

| 参数 | 说明 |
|---|---|
| `action` | `crawl`（默认）/ `login` / `status` / `unstar` / `configure` / `close_browser` |
| `site` | `x`（默认）/ `zhihu` / `heybox` / `github`；`login` 与 `crawl` 用于指定站点 |
| `tab` | `bookmarks`（X 收藏，默认）/ `likes`（X 喜欢）/ `zhihu` / `heybox` / `github` |
| `id` | `unstar` 用：点星项目 id（`github_<owner>/<repo>`）或 `owner/repo` |
| `url` | `login` 时可指定登录页地址 |
| `mode` | `sync`（默认，全量同步并对齐远端）/ `incremental`（只增不删、遇已知尾部提前停）/ `full` |
| `limit` / `downloadImages` / `outputDir` / `headless` | 抓取与设置选项 |
| `background` | 是否使用离屏后台浏览器（默认 true，仅登录临时显示窗口） |
| `githubToken` / `backgroundIdleCloseMs` | `configure` 用：可选 GitHub PAT、后台浏览器空闲自动关闭毫秒数（默认 300000） |

`status` 返回四站点的独立登录态 `siteLoggedIn` 与各页签条数 `counts`。

## 独立命令行

```powershell
cd D:\DSH插件\dsh-local-plugins\packages\dsh-local-suite-web-crawler
node cli.mjs login                      # 首次登录 X（有头窗口）
node cli.mjs crawl                      # 增量抓 X 收藏 + 下载图片
node cli.mjs session_save               # 备份 X 登录 Cookie（文件含凭据，仅当前 Windows 用户可读）
node cli.mjs session_load               # 从备份恢复登录态
node cli.mjs status                     # 查看状态
node cli.mjs close                      # 关闭插件浏览器
```

## 输出与数据

以下路径均相对组件包目录：

- `output/x-bookmarks.md` / `.csv` / `.json`：X 收藏；
- `output/x-likes.md` / `.csv` / `.json`：X 喜欢（仅手动抓过 likes 时生成）；
- `output/zhihu/`、`output/heybox/`、`output/github/`：各站点 `.md` / `.csv` / `.json`；
- `output/images/`：下载的原图（`<帖子ID>_<哈希>.<扩展名>`，按 URL 去重）；
- `data/store.json`：各页签条目与顺序；`data/settings.json`：运行时设置；`data/uisettings.json`：界面偏好（左侧栏底部「收藏」入口按钮的显示开关）；`data/crawl-history.jsonl`：追加审计日志；`data/browser-profile/`：插件专属浏览器 profile（登录凭据）。

## 可扩展性与限制

- 站点解析逻辑集中在 `lib/crawler.mjs`（X）和 `lib/sites.mjs`（知乎 / 小黑盒 / GitHub），图片下载在 `lib/images.mjs`；新增站点只需新增配置与提取函数并复用同一浏览器与下载器。
- 站点改版更换 DOM / 接口结构时，需更新对应提取逻辑；请按需手动点「刷新」，避免频繁抓取。
