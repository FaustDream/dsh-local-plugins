# 消息提醒组件详情

组件行 `local-suite-notify-me` → 包 `dsh-local-suite-notify-me`，由上游 `dsh-notify-me` 1.28.19（MIT）迁入。

## 界面与入口

- 设置：**本地工具设置 → 消息提醒**（原独立插件的「通知提醒」设置页整体迁入）。
- 总开关：**本地工具设置 → 通用 → 小功能一览 → 消息提醒**，关闭后客户端子插件立即 dispose，宿主路由随组件行停用时一并卸载。
- 侧边栏「待处理」面板、会话行静音按钮与右键菜单静音开关保持原行为。
- 通知内容、语言与提示音沿用上游 localStorage 键 `dshNotifyMe.config`，升级后无需重新配置。

## 宿主配置

默认配置与上游 `cordis.patch.yml` 一致（`allowedOrigins: []`、`gateway.target: ''`、`hostFallback.enabled: false`、`relay.enabled: false`、`winToast.enabled: true`）。组件行不单独在 profile 中写敏感配置；需要外部网关时按上游说明在 profile 的 `local-suite-notify-me` 行覆盖 `config`，凭据保存在独立的 mode-0600 JSON 文件，不写进 patch。

## 与上游的差异

| 项目 | 上游 | 合入后 |
| --- | --- | --- |
| 组件行 | `notify-me` → `dsh-notify-me` | `local-suite-notify-me` → `dsh-local-suite-notify-me` |
| 客户端模块 id | `dsh-notify-me` | `dsh-local-suite-notify-me`（Service Worker 同时识别旧 id） |
| 设置入口 | 独立 `settings.section`「通知提醒」 | 「本地工具设置 → 通知提醒」标签 |
| 总开关 | 设置页内 `enabled` | 设置页内 `enabled` + 套件「小功能一览」`notifyMe` |
| 路由与资产 | `/__dsh-notify-me/*`、`assets/`、`macos/` | 原样保留 |
