# 消息提醒（dsh-local-suite-notify-me）

本地工具合集的第 14 个独立组件行，由上游 `dsh-notify-me` 1.28.19（MIT，chromoany/dsh-notify-me，https://github.com/chromoany/dsh-notify-me）整体迁入，原独立 bundle 不再使用。

## 功能

- 离开 DSH 页面、切到别的窗口或后台会话完成时发系统通知、标题标记与提示音。
- 通知内「同意 / 拒绝」快捷裁决待审批请求（Service Worker 转发按钮动作）。
- Windows 原生 Toast（审批带快捷按钮，离开页面时也能推送）、macOS 原生通知辅助程序；点击通知唤起 DSH 窗口。
- 左侧栏「待处理」面板、会话行静音按钮与右键菜单静音开关。
- 可选的宿主兜底推送与同源中转，用于无页面打开时推送或连接需要鉴权的外部通知网关。
- 通知语言、事件开关、音量、自动消失、闲置判定与提示音等全部设置并入「本地工具设置 → 消息提醒」；「通用 → 小功能一览 → 消息提醒」总开关可随时关闭本组件的全部界面与监听。

## 接线说明

- `index.js`：挂载上游宿主模块 `lib/index.js`，原路由 `/__dsh-notify-me/*`、原生提示脚本、图标与 macOS 辅助程序随包保留在 `lib/`、`assets/`、`macos/`。
- `client.js`：由 `scripts/build-client.mjs` 从上游 `lib/client.js` 生成，模块 id 改为 `dsh-local-suite-notify-me`，Service Worker 自注册同时识别新旧 id，原 `settings.section` 设置入口改为套件「通知提醒」标签，顶层按总开关即时挂载/卸载上游子插件。
- `locale/zh.json`、`locale/en.json`：插件列表标题与中文描述。

## 同步上游

```bash
node scripts/build-client.mjs [上游 lib/client.js 路径]
```

脚本对上游源码做四处精确替换，任一处匹配失败即报错停止，不会静默产出半成品。
