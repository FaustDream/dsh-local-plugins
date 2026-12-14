# DSH 本地插件合集

本仓库集中维护本人自用的 DeepSeek Harness 插件，替代原先分散的多个仓库和本地目录。

## 包含的插件

| 目录 | 包名 | 作用 |
| --- | --- | --- |
| `packages/dsh-browser-hub` | `dsh-browser-hub` | 把侧栏右侧主区域变成网页浏览器，带书签、账号隔离存储；包含宿主 main-view 补丁脚本。 |
| `packages/dsh-session-workspace-move` | `dsh-session-workspace-move` | 跨工作区移动会话，改写持久化会话头和存储路径，支持虚拟分组。 |
| `packages/dsh-ui-composer-rainbow` | `dsh-ui-composer-rainbow` | 输入框彩虹边框，7 套配色，会话状态感知。 |
| `packages/dsh-file-add-to-chat` | `@local/dsh-file-add-to-chat` | 在 better-sidebar 文件树右键添加“添加到对话”。 |
| `packages/dsh-sidebar-tidy` | `dsh-sidebar-tidy` | 折叠侧栏工作区、插件行和对话标签，支持拖拽排序。 |

每个 `packages/*` 目录都是独立的 DSH bundle，保留原有包名、版本号和插件行 id，避免影响已保存的设置和本地状态。

三个原有 GitHub 仓库的提交历史已作为 `legacy/dsh-browser-hub`、`legacy/dsh-session-workspace-move`、`legacy/dsh-ui-composer-rainbow` 分支保存在本仓库。

## 安装

在 DSH 的插件管理里选择“添加本地插件”，分别指向对应的 `packages/<name>` 目录；或者使用 `plugin_manager install_bundle` 指向同一路径。

> `dsh-browser-hub` 的 `host/` 目录包含可选的宿主 main-view 补丁安装脚本，它会在需要时修改 DSH 安装文件；请按该插件 README 的说明单独执行和验证。

## 不包含的内容

- `dsh-skill-hub`、`dsh-skill-manager`：均为第三方上游项目，仅在当前 profile 本地安装，不是本人开发，不纳入本仓库。
- `_rainbow_src`：上游 `@kenz1117/dsh-ui-rainbowspeak` 源码，仅作为参考。
- `操控手机`：手机脚本和 APK/rootfs 资源，不是 DSH 插件。
