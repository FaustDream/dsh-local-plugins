# DSH 本地插件合集

本仓库集中维护本人自用的 DeepSeek Harness 插件，现已合并为单个 bundle。

## 包含的插件

| 目录 | 包名 | 作用 |
| --- | --- | --- |
| `packages/dsh-local-suite` | `dsh-local-suite` | 一个 bundle 包含九项本地工具：跨工作区移动会话、彩虹输入框边框、侧边栏折叠整理、文件夹与文件（目录浏览、文件操作、当前工作区归档对话、DSH 原生格式预览 + 手动进入编辑）、技能管理、对话标签页改名、更多菜单精简，以及统一的集成设置页。 |

原先的 `dsh-browser-hub`、`dsh-session-workspace-move`、`dsh-ui-composer-rainbow`、`dsh-sidebar-tidy` 已合并进 `dsh-local-suite` 并从本仓库和 profile 中移除，浏览器中心功能已整体停用。`dsh-file-add-to-chat` 因 DSH 新版已内置文件添加功能而移除，随它引入的 `dsh-better-sidebar` 也已卸载。

`dsh-local-suite` 的文件夹预览可浏览所选文件夹、新建文件与文件夹、重命名、删除，并把文件夹作为引用加入对话；右侧栏打开文件仍由 DSH 原生预览器按格式渲染（Markdown 渲染、CSV 表格、代码高亮、HTML / Office / PDF 等），工具栏的「编辑」按钮可切换到文件编辑状态并保存（带版本校验与 `.bak` 备份），点「返回预览」回到原格式预览；纯文本文件默认显示只读预览，点「编辑」进入编辑态。插件页提供「技能」标签管理本地技能，会话顶部提供标签改名，三个「更多」菜单可默认收起「浏览 / 创建更多插件」入口。

客户端九个子插件的工厂都在 `packages/dsh-local-suite/client.js`（其中彩虹工厂由上游打包产物内联），各自按自己的 `inject` 挂载为 Cordis 子插件。宿主半侧在 `index.js` 与五个 `host-*.js` 模块中，`index.js` 把每个模块挂进独立的 `ctx.inject(...)` 作用域，某一项缺依赖或挂载失败不会拖垮其余功能。详见 [`packages/dsh-local-suite/README.md`](packages/dsh-local-suite/README.md) 与 [`docs/DETAIL.md`](packages/dsh-local-suite/docs/DETAIL.md)。

三个原有 GitHub 仓库的提交历史作为 `legacy/dsh-browser-hub`、`legacy/dsh-session-workspace-move`、`legacy/dsh-ui-composer-rainbow` 分支保留在本仓库。

## 安装

在 DSH 的插件管理里选择“添加本地插件”，指向 `packages/dsh-local-suite` 目录；或者使用 `plugin_manager install_bundle` 指向同一路径。

公开分发（其他人可直接搜索安装）：

- **Plugins → Discover**：添加索引源 `https://cdn.jsdelivr.net/gh/FaustDream/dsh-local-plugins@main/site/index.json`，即可搜索 `dsh-local-suite` 并安装；若已收录进 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)，也可以直接使用其索引 `https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json` 或 `dshmarket` 插件市场搜索安装。
- **统一索引（所有自用插件共用一个源）**：上面的 `site/index.json` 是唯一的共享 Discover 索引，除本仓库插件外，也汇总 `index-sources.json` 里登记的其它插件仓库（当前含 `dsh-smart-model-router`），由 `scripts/sync-external-index.mjs` 与 `.github/workflows/sync-index.yml` 自动同步（每 20 分钟兜底，也可手动 `gh workflow run sync-index.yml -R FaustDream/dsh-local-plugins` 立即同步）。新插件要上架到 Discover，只需把它的仓库/目录加进 `index-sources.json`，不要另建 `site/index.json`。
- **命令行**：`dsh plugin --profile <profile> add github:FaustDream/dsh-local-plugins#path:packages/dsh-local-suite`，或安装 GitHub Release 预构建包 `dsh plugin --profile <profile> add https://github.com/FaustDream/dsh-local-plugins/releases/download/v<version>/dsh-local-suite-<version>.tgz`。
- 兼容范围由 `packages/dsh-local-suite/package.json` 的 `engines.dsh` 声明（当前 `>=0.2.2-rc.1 <0.4.0-0`），索引条目同步声明；Discover 会按运行中的 DSH 版本自动挑选兼容版本。

## 发布与更新（开发者）

只做开发即可，无需手工上架或改索引：

1. 修改 `packages/dsh-local-suite` 代码与文档，并把 `package.json` 的 `version` 升为新的 SemVer（例如 `1.15.0` → `1.16.0`）。
2. commit 并 push 到 `main`。`.github/workflows/release.yml` 会自动跑 `tests/*.mjs`、校验清单、`npm pack`、创建带 tarball 的 GitHub Release、追加 `site/index.json` 的新版本条目并推回 `main`；如果配置了仓库 secret `NPM_TOKEN`，还会同步 `npm publish --access public`。
3. 用户侧在 Discover / `dshmarket` 看到「Update available」后点更新即可；索引保留所有历史版本，旧版 DSH 仍可安装兼容版本。

> `dsh-browser-hub` 原先附带的宿主 main-view 补丁安装脚本不在本 bundle 内；浏览器中心已停用，无需再执行该补丁。

## 不包含的内容

- `dsh-skill-hub`、`dsh-skill-manager`：均为第三方上游项目，仅在当前 profile 本地安装，不是本人开发，不纳入本仓库。
- `_rainbow_src`：上游 `@kenz1117/dsh-ui-rainbowspeak` 源码，仅作为参考。
- `操控手机`：手机脚本和 APK/rootfs 资源，不是 DSH 插件。
