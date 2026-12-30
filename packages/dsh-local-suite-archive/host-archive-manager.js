/**
 * dsh-local-suite — Archive Manager host adapter.
 *
 * Wraps the merged @michengai/dsh-archive-manager host entry (Apache-2.0, source in
 * ./archive-manager/) and rethrows with readable diagnostics. Its async disposer is
 * bound to the mounting scope by host index.js mountModule.
 *
 * The archive chat tools toggle lives in host-archive-tools-toggle.js: the suite is
 * a different bundle from upstream, so it exposes its own route + state file and
 * hands upstream a live getter. Toggling emits the config-reload event upstream
 * already listens to, so the four tools mount/unmount immediately without a restart.
 */
import { errorOf } from './host-common.js'
import { createArchiveToolsToggle } from './host-archive-tools-toggle.js'
import { apply as upstreamApply, inject as upstreamInject, Config } from './archive-manager/index.js'

export { Config }
export const inject = [...upstreamInject, 'connection']

export async function apply(ctx, config = {}) {
  const toggle = createArchiveToolsToggle(ctx)
  try {
    const cleanup = await upstreamApply(ctx, { ...config, archiveToolsEnabled: toggle.config })
    if (typeof cleanup !== 'function') {
      toggle.dispose()
      return undefined
    }
    return async () => {
      try {
        await cleanup()
      } finally {
        toggle.dispose()
      }
    }
  } catch (error) {
    toggle.dispose()
    ctx.logger?.warn?.(`[dsh-local-suite] archive-manager host apply failed: ${errorOf(error)}`)
    throw error
  }
}
