/**
 * dsh-local-suite — dsh-rewind-plugin 0.30.2 host adapter.
 *
 * The upstream host code (./rewind/lib/index.js) owns the native checkpoint
 * store, first-touch capture and `/api/dsh-rewind/*` contract routes. Its
 * settings fields were folded into host-suite-config.js so they persist under
 * `local-suite`; upstream expects schemastery-style `.get()` accessors for the
 * three volatile fields, so this adapter wraps plain values accordingly.
 */
import { errorOf } from './host-common.js'
import { liveConfigOf } from './suite-config.js'
import { apply as upstreamApply } from './rewind/lib/index.js'

export const inject = ['tools', 'settings']

const field = (value, fallback) => ({
  get: () => (value === undefined ? fallback : value),
})

export function apply(ctx, config = {}) {
  const live = liveConfigOf(ctx, config)
  const adapted = {
    ...live,
    fileCheckpointingEnabled: field(live.fileCheckpointingEnabled, true),
    autoCleanupEnabled: field(live.autoCleanupEnabled, false),
    autoCleanupMaxAgeDays: field(live.autoCleanupMaxAgeDays, 30),
  }
  try {
    return upstreamApply(ctx, adapted)
  } catch (error) {
    ctx.logger?.warn?.(`[dsh-local-suite] rewind host apply failed: ${errorOf(error)}`)
    throw error
  }
}
