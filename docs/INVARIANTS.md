# 不变量与回归对应

本文件把 `dsh-browser-hub` 的隐式约束写成可检查命题。所有命题都由
`tests/property.mjs`、`tests/client.mjs`、`tests/host-patch.mjs` 或
`tests/routes.mjs` 机械检查。这里说的是**当前代码库范围内的证明**，不是对
Electron/Chromium/DSH 未来版本的全局定理。

| ID | 不变量（形式化） | 为什么成立 / 反例 | 检查 |
|---|---|---|---|
| I1 | 对任意宿主对象 `w`，若 `w.dshDesktop.browser.mainViews` 不是 `protocolVersion === 1` 或缺少五个必需方法，`getMainViews(w) = undefined`。 | 失败关闭：只接受完整能力集，避免调用半实现宿主。曾经的反例是旧宿主只有 `{protocolVersion:1}`，客户端误以为可用。 | `tests/client.mjs` 结构断言 + 能力探测代码 |
| I2 | 对一个面板生命周期内每次成功 `acquire(workspace)`，最终至多调用一次 `release(lease)`；若 acquire 返回后组件已卸载，也必须立即 release。 | `useEffect` cleanup 保存 lease 并在取消时释放；已修复 acquire 与卸载竞态泄漏。 | `tests/client.mjs`、`tests/property.mjs` |
| I3 | `setBounds` 接受的输入满足 `x,y,width,height ∈ ℝ finite ∧ |value| ≤ 1e5 ∧ width ≥ 0 ∧ height ≥ 0`，输出为四舍五入整数。 | `normalizeMainViewBounds` 显式拒绝 NaN/Infinity/越界/负尺寸；宿主侧再校验一次，不信渲染进程。 | `tests/property.mjs` 400 组随机值 |
| I4 | `isSafeUrl(u) ⇒ scheme(u) ∈ {http, https}`；`safeUrl(u)` 返回值要么是这个集合中的合法绝对 URL，要么是默认主页。 | `javascript:`、`file:`、`ftp:`、`data:` 曾导致 `ERR_INVALID_URL (-300)`；现在先校验再交给 Electron。 | `tests/property.mjs` 400 组 URL，`tests/routes.mjs` |
| I5 | 对任意 N 个并发 `StateStore.update`，提交后状态包含全部 N 个写入，且不出现重复 id。 | 读—改—写整体进入 `this.writing` 队列；曾经的反例是 6 个并发书签只落 1 个。 | `tests/property.mjs` N=60，`tests/routes.mjs` N=20 |
| I6 | `normalizeState(s)` 的输出满足：homepage 安全；每个 bookmark 有非空 id 且 URL 安全；activeProfileId 属于 profiles；version 固定为 1。 | 归一化函数过滤坏数据并补默认值；防止损坏的 state.json 把插件带进非法状态。 | `tests/property.mjs` 200 组畸形状态 |
| I7 | 宿主补丁注入点在每个目标文件中恰好出现一次；出现 0 次或 >1 次时补丁拒绝执行。 | `replaceOnce` 计数后替换，避免半补丁和重复注入；已验证幂等。 | `tests/host-patch.mjs`、`tests/property.mjs` |
| I8 | 补丁后的主进程在第一次 `loadURL` 之前执行 `setUserAgent(Chrome UA)`。 | Google 弹窗由非 Chrome UA 触发；把 UA 注入放在 `acquire` 创建 view 时、导航之前。 | `tests/host-patch.mjs`、`tests/property.mjs` |
| I9 | 客户端不再创建 DOM `<webview>`，也不再调用 `openTabIn` / `toggleFullscreen` / `selectPanel(null)`。 | 这三种载体都无法让网页铺满 main 面板；对应反例分别是 150px 高、无 mounted session、目标失效。 | `tests/client.mjs`、`tests/property.mjs` |
| I10 | 首次布局 bounds 在首次 `go(initial)` 之前安装。 | 旧顺序让原生视图先以 0×0 导航，出现顶部窄条；现在先定位再导航。 | `tests/property.mjs` |
| I11 | 状态读取与 lease 获取并行启动，且状态读取失败不阻断 acquire/navigate。 | 旧串行路径把网络/磁盘延迟加在每次打开上；现在 homepage 有默认值。 | `tests/property.mjs`、客户端代码顺序断言 |
| I12 | 安装器遇到旧版补丁会先还原 stock 布局，再安装 1.1.0；watcher 只在版本已为 1.1.0 时退出。 | 旧版 marker 存在但缺少 UA；升级路径必须覆盖它。 | `tests/host-patch.mjs` 版本断言 + 安装器代码路径 |

## 已知边界（未声称证明）

- 我们无法从当前会话证明所有 Electron/Chromium 版本的 Google 反爬逻辑都只依赖 UA；只验证了本机 Chrome 158 UA 与当前 Google 页面。
- `npm test` 的 route 子测试在 DSH Web 服务未响应时明确 `SKIP`，不会把跳过伪装成通过。
- 形式化在这里是“命题 + 随机/穷举属性断言 + 代码路径断言”，不是 Coq/Lean 级别的机器证明。
