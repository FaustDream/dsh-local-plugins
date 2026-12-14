# dsh-ui-composer-rainbow

彩虹对话框边框 —— DeepSeek Harness (DSH) 聊天输入框的流动彩虹描边插件。

这是从 `dsh-ui-rainbowspeak` 中**独立出来的单一功能版**：只保留「彩虹边框」，
去掉了桌面宠物及其宿主侧边界服务。两个插件可以同时安装、互不干扰。

## 功能

- 沿输入框卡片边界持续流动的彩虹跑马灯（渐变只画一次，流动交给合成器，稳态零逐帧重绘）
- **流动光点**：两道白色高光以不同周期、相反方向沿边框掠过（透明→尾迹→白核→透明），解决均匀色环"看不出流动"的问题；可在设置里切换 关闭 / 单光点 / 双光点
- 会话状态联动光点速度：运行时加速、审批等待放慢、出错急闪
- 7 套配色：经典彩虹 / 极光青绿 / 日落橙紫 / 蜜桃粉金 / 海洋蓝紫 / 赛博霓虹 / 跟随主题
- 四边 / 仅顶边 / 仅底边，反向流动，呼吸明暗
- 柔光外溢：细线外一圈静态软光晕（默认关）
- 会话状态感知：运行时加速、等待审批琥珀提醒、出错红色警示、回合完成庆祝闪动
- 输入框聚焦提亮，`prefers-reduced-motion` 下停用全部动画
- 中英双语设置面板，偏好 localStorage 持久化

## 安装

```sh
dsh plugin add <仓库地址>
```

或在 DSH Market Pro 中按名称 `dsh-ui-composer-rainbow` 安装。

## 流动感是怎么做出来的

均匀分布的锥形渐变即使旋转，肉眼也难以定位色带位移，看起来像静态彩色描边。本插件在彩虹底环之上叠了两道"彗星"高光层：色标从透明渐变到尾迹再到白核，白核明显高于底色，位移立刻可辨；两道周期不同（1.6s / 2.6s）、方向相反，靠近时融合、分开时像水珠分流。

两层高光都是 200% 正方形渐变，**只动 `transform: rotate()`**，由合成器搬运、不逐帧重绘渐变；父层 `mask` 把它们裁成 2px 边带，所以 `side=top/bottom` 与柔光层自动跟随。不用 `@property` 逐帧插值角度（那样会每帧重绘整张渐变）。

## 隔离说明

所有 DOM 标记、CSS 变量、keyframes、localStorage 键、槽位 id、locale 命名空间
均使用 `crb` / `composer-rainbow` 前缀，与原插件的 `rs-*` / `data-rainbow-*`
完全分开。卸载任一插件不会影响另一个。

- 原插件 localStorage 键：`dsh-ui-rainbowspeak.prefs`
- 本插件 localStorage 键：`dsh-ui-composer-rainbow.prefs`

## 开发

```sh
npm install --legacy-peer-deps
npm run bundle       # 产出 lib/index.js + lib/client.js
npm run typecheck
```

`lib/` 已随仓库提交，安装后无需重新构建。

## 许可

MIT —— 保留原作者 KenZ (kenz1117) 的版权声明。
