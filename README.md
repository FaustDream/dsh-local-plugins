# DSH 本地插件合集

本仓库集中维护本人自用的 DeepSeek Harness 插件，现以一个主 bundle 管理十四个可独立启停的组件行。

## 包含的插件

| 目录 | 包名 | 作用 |
| --- | --- | --- |
| `packages/dsh-local-suite` 及 `packages/dsh-local-suite-*` | `dsh-local-suite` + 十三个组件包 | 一个 bundle 包含十九项本地工具：跨工作区移动会话、彩虹输入框边框、侧边栏折叠整理、文件夹与文件（目录浏览、文件操作、当前工作区归档对话、DSH 原生格式预览 + 手动进入编辑）、技能管理、对话标签页改名、更多菜单精简、批量插件维护（批量更新与安全网、本地插件快照、DSH 本体更新兜底）、归档会话管理（DSH Archive Manager 1.12.4，含四个 Agent 归档工具与即时开关）、会话简报侧栏（dsh-brief-sidebar 0.9.91，右侧栏「概要」tab：进展 / 产物 / 引用，官方 todo 面板由 DSH 0.4 原生显示）、上下文压缩、提示词增强、会话回溯（宿主与原生检查点 0.30.2）、网络收藏（X / 知乎 / 小黑盒 / GitHub 点星的多站点收藏面板与抓取，含 `web_crawl` / `x_bookmarks` 工具与 Markdown / CSV / JSON 导出）、消息提醒（dsh-notify-me 1.28.19，系统通知、标题标记与提示音、审批快捷裁决、Windows 原生弹窗、各会话静音与外部推送），以及只提示上游有没有新版的「关于和更新」标签，另有统一的集成设置页。 |

原先的 `dsh-browser-hub`、`dsh-session-workspace-move`、`dsh-ui-composer-rainbow`、`dsh-sidebar-tidy` 已合并进 `dsh-local-suite` 并从本仓库和 profile 中移除，浏览器中心功能已整体停用。`dsh-file-add-to-chat` 因 DSH 新版已内置文件添加功能而移除，随它引入的 `dsh-better-sidebar` 也已卸载。第三方的 `dsh-market-expand`、`@michengai/dsh-archive-manager`（归档会话管理，上游 1.12.4，Apache-2.0，上游 LICENSE 保留在套件内）、`dsh-brief-sidebar`（会话简报侧栏 0.9.91，MIT，上游 LICENSE 保留在套件内）与 `dsh-codex-effort-slider`（推理等级滑条 2.0.6，连续滑条与外观设置，内置仅有离散推理等级行）已合并进本合集；原独立插件 `dsh-web-crawler`（多站点收藏面板与抓取，MIT）与 `dsh-notify-me`（消息提醒，1.28.19，MIT）也已分别并入网络收藏与消息提醒组件，原独立目录与独立 bundle 不再需要；`dshmarket-update-helper`、`dsh-market-peek` 因 DSH 0.4 已内置对应能力而从套件中移除，仅保留 `dshmarket_update` Agent 工具。「关于和更新」标签集中列出仍在追踪的合并来源，只对照合入基线提示上游有没有新版，不抓取也不展示更新日志；看到「有更新」后由用户自行去上游查看新版功能再决定是否合并。

`dsh-local-suite` 的文件夹预览可浏览所选文件夹、新建文件与文件夹、重命名、删除，并把文件夹作为引用加入对话；右侧栏打开文件仍由 DSH 原生预览器按格式渲染（Markdown 渲染、CSV 表格、代码高亮、HTML / Office / PDF 等），工具栏的「编辑」按钮可切换到文件编辑状态并保存（带版本校验与 `.bak` 备份），点「返回预览」回到原格式预览；纯文本文件默认显示只读预览，点「编辑」进入编辑态。插件页提供「技能」标签管理本地技能，会话框右下角提供「技能与连接」合并选择器（技能可多选并自动写入 `/技能名`，连接可直接启停，MCP 可隐藏或选中后写入调用要求），会话顶部提供标签改名，三个「更多」菜单可默认收起「浏览 / 创建更多插件」入口。

客户端十九个子插件分布在十四个组件行的 client.js：核心包 `packages/dsh-local-suite/client.js` 承载十七个子插件工厂（其中彩虹工厂由上游打包产物内联，推理等级滑条由 `dsh-codex-effort-slider` 2.0.6 内联，批量更新与本地插件维护由 `dsh-market-expand` 内联，归档会话管理由 `@michengai/dsh-archive-manager` 1.12.0 的客户端打包产物内联，会话简报侧栏由 `dsh-brief-sidebar` 0.9.91 的客户端打包产物内联），网络收藏组件 `packages/dsh-local-suite-web-crawler/client.js` 承载 `web-crawler`，消息提醒组件 `packages/dsh-local-suite-notify-me/client.js` 承载 `notify-me`；各自按自己的 `inject` 挂载为 Cordis 子插件；「关于和更新」标签由集成设置中枢渲染，数据来自 `host-upstream-monitor.js`。套件宿主半侧共十九个模块：核心包 `index.js` 与十六个 `host-*.js` 模块（`host-archive-tools-toggle.js` 提供归档工具开关的宿主侧状态与 `/api/local-suite/archive-tools` 路由；`host-archive-manager.js` 包装上游 25 个宿主模块；`host-brief-sidebar.js` 包装上游 `brief-sidebar/index.mjs`），`index.js` 把每个模块挂进独立的 `ctx.inject(...)` 作用域，某一项缺依赖或挂载失败不会拖垮其余功能；网络收藏组件独立提供 `host-web-crawler.js`，注册 `web_crawl` / `x_bookmarks` 工具与 `/api/web-crawler/*` 路由，数据与导出文件随包保存在 `data/` 与 `output/`；消息提醒组件挂载上游 `lib/index.js`，保留 `/__dsh-notify-me/*` 路由、Windows 原生 Toast 与 macOS 通知辅助。详见 [`packages/dsh-local-suite/README.md`](packages/dsh-local-suite/README.md)、[`docs/DETAIL.md`](packages/dsh-local-suite/docs/DETAIL.md) 与 [`docs/UPSTREAM-RECORDS.md`](packages/dsh-local-suite/docs/UPSTREAM-RECORDS.md)。

三个原有 GitHub 仓库的提交历史作为 `legacy/dsh-browser-hub`、`legacy/dsh-session-workspace-move`、`legacy/dsh-ui-composer-rainbow` 分支保留在本仓库。

## 安装

在 DSH 的插件管理里选择「添加本地插件」，指向 `packages/dsh-local-suite` 目录（十三个组件子包由 `scripts/link-local-suite-subpackages.mjs` 建目录链接到桌面 profile）；或者使用 `plugin_manager install_bundle` 指向同一路径。

公开分发（其他人可直接搜索安装）：

- **Plugins → Discover（统一索引源「FaustDream 插件库」）**：添加 `https://cdn.jsdelivr.net/gh/FaustDream/dsh-plugin-library@main/index.json` 即可搜索 `dsh-local-suite`、`dsh-smart-model-router` 等插件并安装；若已收录进 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)，也可直接使用 `dshmarket` 插件市场或 `https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json` 搜索安装。
- 统一索引文件维护在独立仓库 [`FaustDream/dsh-plugin-library`](https://github.com/FaustDream/dsh-plugin-library)，本仓库不再单独维护 `site/index.json`；发新版后索引由该仓库的定时同步脚本自动更新，也可本地执行 `gh workflow run sync-index.yml -R FaustDream/dsh-plugin-library` 立即同步。
- **命令行**：`dsh plugin --profile <profile> add github:FaustDream/dsh-local-plugins#path:packages/dsh-local-suite`，或安装 GitHub Release 预构建包 `dsh plugin --profile <profile> add https://github.com/FaustDream/dsh-local-plugins/releases/download/v<version>/dsh-local-suite-<version>.tgz`。
- 兼容范围由 `packages/dsh-local-suite/package.json` 的 `engines.dsh` 声明（当前 `>=0.2.2-rc.1 <0.5.0-0`，随归档管理上游范围放宽），索引条目同步声明；Discover 会按运行中的 DSH 版本自动挑选兼容版本。

## 发布与更新（开发者）

只做开发即可，无需手工上架或改索引：

1. 修改对应组件包代码与文档，并同步所有 `packages/dsh-local-suite*` 的 `package.json` 版本到新的 SemVer。
2. commit 并 push 到 `main`。`.github/workflows/release.yml` 会自动跑 `scripts/run-all-tests.mjs`、校验清单、打包并创建带 tarball 的 GitHub Release；统一索引由独立仓库同步。
3. 用户侧在 Discover / `dshmarket` 看到「Update available」后点更新即可；索引保留所有历史版本，旧版 DSH 仍可安装兼容版本。

> `dsh-browser-hub` 原先附带的宿主 main-view 补丁安装脚本不在本 bundle 内；浏览器中心已停用，无需再执行该补丁。

## 更新记录

`dsh-local-suite` 从外部抄进的功能与「原功能提示词」逐条记录在 [`packages/dsh-local-suite/docs/UPSTREAM-RECORDS.md`](packages/dsh-local-suite/docs/UPSTREAM-RECORDS.md)：评估新功能看原功能提示词，上游改了据此同步修改，合入验证后原插件可卸载。后续每抄一个功能，都把原功能的提示词原文追加到这份更新记录。

## 不包含的内容

- `dsh-skill-hub`、`dsh-skill-manager`：均为第三方上游项目，仅在当前 profile 本地安装，不是本人开发，不纳入本仓库。
- `_rainbow_src`：上游 `@kenz1117/dsh-ui-rainbowspeak` 源码，仅作为参考。
- `操控手机`：手机脚本和 APK/rootfs 资源，不是 DSH 插件。
