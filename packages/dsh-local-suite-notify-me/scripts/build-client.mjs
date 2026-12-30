/**
 * 从上游 dsh-notify-me 1.28.19 的 client.js 生成合入本地工具合集的客户端组件。
 *
 * 只做四处必要改造，其余提醒逻辑原样保留：
 *   1. 模块 id 改为 dsh-local-suite-notify-me；
 *   2. Service Worker 自注册同时识别新旧两个 id；
 *   3. 原 settings.section 设置页改挂套件「本地工具设置 → 通知提醒」标签，避免重复设置入口；
 *   4. 顶层 apply 按「通用 → 小功能一览 → 消息提醒」总开关即时挂载/卸载上游子插件。
 *
 * 用法：node scripts/build-client.mjs [上游 client.js 路径]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.resolve(HERE, '..', 'client.js')
const UPSTREAM = process.argv[2]
  || 'C:\\Users\\Lynn\\.dsh\\profiles\\desktop\\node_modules\\dsh-notify-me\\lib\\client.js'

if (!fs.existsSync(UPSTREAM)) {
  throw new Error(`[build-client] 找不到上游源文件：${UPSTREAM}\n已生成的 client.js 随组件包分发，无需重新生成；如需重生成，请先安装 dsh-notify-me@1.28.19 或传入其 lib/client.js 路径。`)
}
let src = fs.readFileSync(UPSTREAM, 'utf8').replace(/\r\n/g, '\n')
const replaceOnce = (from, to) => {
  const count = src.split(from).length - 1
  if (count !== 1) throw new Error(`expected exactly 1 occurrence, got ${count}: ${from.slice(0, 80)}`)
  src = src.replace(from, to)
}

const HEADER = `// dsh-local-suite-notify-me — client half (消息提醒)。
// 由 scripts/build-client.mjs 从上游 dsh-notify-me 1.28.19（MIT，chromoany/dsh-notify-me）
// 的 lib/client.js 生成：保留提醒核心、Service Worker 审批快捷裁决与全部通知文案，
// 仅把模块 id、自注册入口与设置页归属改到套件，并接入「消息提醒」总开关。
// ---- feature: notify-me ----
`

replaceOnce(
  '    root.__ModuleLoader__.load({\n      id: "dsh-notify-me",\n      factory: (require) => {\n',
  `    root.__ModuleLoader__.load({
      id: "dsh-local-suite-notify-me",
      factory: (require) => {
        var suiteHub = require('dsh-local-suite-hub');
        var suite = suiteHub.suite;
        var getSuiteSwitch = suiteHub.getSuiteSwitch;
        var subscribeSuiteSwitches = suiteHub.subscribeSuiteSwitches;
        function make_notify_me(require, suite) {
`
)

replaceOnce(
  'if (e && e.id === "dsh-notify-me" && typeof e.url === "string" && e.url) return e.url;',
  'if (e && (e.id === "dsh-notify-me" || e.id === "dsh-local-suite-notify-me") && typeof e.url === "string" && e.url) return e.url;'
)

replaceOnce(
  `          ctx.slots.inject("settings.section", function () {
            return ctx.slots.register({
              name: "settings.section",
              id: "dsh-notify-me",
              order: 45,
              label: function () { return t("nav"); },
              locale: NS,
              inject: function () { return { t: t }; }
            }, function (ownerProps) {
              return React.createElement(NotifySettingsView, { ctx: ctx, t: t });
            });
          });`,
  `          // 合入套件后不再注册独立的 settings.section，改挂「本地工具设置 → 通知提醒」标签。
          var disposeNotifyTab = suite.registerSettingsTab({
            id: "notify-me",
            order: 31,
            label: function () { return t("nav"); },
            render: function () { return React.createElement(NotifySettingsView, { ctx: ctx, t: t }); },
          });
          ctx.effect(function () { return disposeNotifyTab; }, "dsh-local-suite-notify-me: settings tab");`
)

replaceOnce(
  '            return installNavBell(function () { return t("nav"); });',
  '            return function () {};'
)

replaceOnce(
  `    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
      }
    });`,
  `    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
      }

      return {
        inject: [],
        apply(ctx) {
          var fork = null;
          var sync = function () {
            if (getSuiteSwitch("notifyMe")) {
              if (fork === null) {
                try { fork = ctx.plugin(make_notify_me(require, suite)); }
                catch (error) { console.error("[dsh-local-suite] feature failed: notify-me", error); }
              }
            } else if (fork !== null) {
              var old = fork;
              fork = null;
              Promise.resolve(old).then(function (instance) { try { instance && instance.dispose && instance.dispose(); } catch (e) {} }).catch(function () {});
            }
          };
          sync();
          ctx.effect(function () { return subscribeSuiteSwitches(sync); }, "dsh-local-suite-notify-me:gate:notify-me");
        },
      };
      }
    });`
)

fs.writeFileSync(OUT, HEADER + src, 'utf8')
console.log(`generated ${OUT} (${fs.statSync(OUT).size} bytes)`)
