/**
 * dsh-local-suite-files — host half (local-suite-files).
 * Mounted as an independent Cordis row; each host module keeps its own
 * optional `inject` scope so a missing service pauses only this component.
 */
import * as folderList from './host-folder-list.js'
import * as folderOps from './host-folder-ops.js'
import * as archivedSessions from './host-archived-sessions.js'
import * as fileEditor from './host-file-editor.js'

export const name = 'dsh-local-suite-files'

const HOST_MODULES = [
  ['folder-list', folderList],
  ['folder-ops', folderOps],
  ['archived-sessions', archivedSessions],
  ['file-editor', fileEditor],
]

function reportFailure(ctx, label, error) {
  const text = `[dsh-local-suite-files] ${label} host failed to apply`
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
