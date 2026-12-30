/**
 * dsh-local-suite-notify-me — host half (消息提醒).
 * 作为本地工具合集的独立 Cordis 组件行挂载，宿主模块保留自己的 inject 作用域：
 * 缺少 webServer 等服务只暂停本组件，不影响其余本地工具。
 */
import * as notifyMe from './lib/index.js'

export const name = 'dsh-local-suite-notify-me'

const HOST_MODULES = [
  ['notify-me', notifyMe],
]

function reportFailure(ctx, label, error) {
  const text = `[dsh-local-suite-notify-me] ${label} host failed to apply`
  if (typeof ctx.logger?.warn === 'function') ctx.logger.warn(text, error)
  else console.error(text, error)
}

function mountModule(ctx, config, label, module) {
  const start = (scope) => {
    const onCleanup = (cleanup) => {
      if (typeof cleanup !== 'function') return
      scope.effect(() => () => Promise.resolve(cleanup()).catch((error) => reportFailure(ctx, `${label} cleanup`, error)))
    }
    try {
      const result = module.apply(scope, config)
      if (result && typeof result.then === 'function') {
        result.then(onCleanup).catch((error) => reportFailure(ctx, label, error))
      } else {
        onCleanup(result)
      }
    } catch (error) {
      reportFailure(ctx, label, error)
    }
  }
  const deps = Array.isArray(module.inject) ? module.inject : []
  if (deps.length === 0) { start(ctx); return }
  if (typeof ctx.inject === 'function') { ctx.inject(deps, start); return }
  const available = deps.every((dep) => ctx[dep] !== undefined)
  if (available) start(ctx)
  else reportFailure(ctx, `${label} (missing: ${deps.filter((dep) => ctx[dep] === undefined).join(', ')})`, new Error('required services are unavailable'))
}

export function apply(ctx, config = {}) {
  for (const [label, module] of HOST_MODULES) mountModule(ctx, config, label, module)
}
