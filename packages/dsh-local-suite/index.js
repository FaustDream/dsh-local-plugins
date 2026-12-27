/**
 * dsh-local-suite — host half.
 *
 * One bundle, one plugin row, sixteen independent host modules. Each module
 * declares its own `inject` list; this entry mounts every module through its
 * own `ctx.inject(...)` scope so a missing optional service pauses only the
 * feature that needs it instead of blocking the whole bundle. A module that
 * throws while applying is logged and skipped without affecting its siblings.
 *
 * Client-side features live in client.js; see README.md for the full map.
 */
import * as sessionMove from './host-session-move.js'
import * as folderList from './host-folder-list.js'
import * as folderOps from './host-folder-ops.js'
import * as skillManager from './host-skill-manager.js'
import * as skillMarket from './host-skill-market.js'
import * as fileEditor from './host-file-editor.js'
import * as workspaceArchives from './host-archived-sessions.js'
import * as marketUpdater from './host-market-updater.js'
import * as marketExpand from './host-market-expand.js'
import * as archiveManager from './host-archive-manager.js'
import * as upstreamMonitor from './host-upstream-monitor.js'
import * as briefSidebar from './host-brief-sidebar.js'
import * as billionContext from './host-billion-context.js'
import * as billionContextGate from './host-billion-context-gate.js'
import * as promptRewriter from './host-prompt-rewriter.js'
import * as rewind from './host-rewind.js'
import { Config } from './suite-config.js'

export { Config }
export const name = 'dsh-local-suite'

const HOST_MODULES = [
  ['session-move', sessionMove],
  ['folder-list', folderList],
  ['folder-ops', folderOps],
  ['skill-manager', skillManager],
  ['skill-market', skillMarket],
  ['file-editor', fileEditor],
  ['workspace-archives', workspaceArchives],
  ['market-updater', marketUpdater],
  ['market-expand', marketExpand],
  ['archive-manager', archiveManager],
  ['upstream-monitor', upstreamMonitor],
  ['brief-sidebar', briefSidebar],
  ['billion-context', billionContext],
  ['billion-context-gate', billionContextGate],
  ['prompt-rewriter', promptRewriter],
  ['rewind', rewind],
]

function reportFailure(ctx, label, error) {
  const text = `[dsh-local-suite] ${label} host failed to apply`
  if (typeof ctx.logger?.warn === 'function') ctx.logger.warn(text, error)
  else console.error(text, error)
}

/**
 * Start one host module inside a scope that provides exactly its dependencies.
 * `ctx.inject` is Cordis' optional-dependency helper: the callback runs once
 * every listed service exists, and never runs (without failing the parent) if
 * one of them is absent from this DSH build.
 */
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
  if (deps.length === 0) {
    start(ctx)
    return
  }
  if (typeof ctx.inject === 'function') {
    ctx.inject(deps, start)
    return
  }
  // Hosts without `ctx.inject` (unit-test mocks, very old runtimes): fall back
  // to starting the module only when every dependency is already present.
  const available = deps.every((dep) => ctx[dep] !== undefined)
  if (available) start(ctx)
  else reportFailure(ctx, `${label} (missing: ${deps.filter((dep) => ctx[dep] === undefined).join(', ')})`, new Error('required services are unavailable'))
}

export function apply(ctx, config = {}) {
  for (const [label, module] of HOST_MODULES) mountModule(ctx, config, label, module)
}
