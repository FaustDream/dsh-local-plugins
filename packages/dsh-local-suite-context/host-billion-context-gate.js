/**
 * dsh-local-suite — billion-context `bili-compaction-gate` host adapter.
 *
 * Kept as a separate Cordis entry (matching upstream dsh.bundle.patch.yml):
 * the gate suppresses DSH's native auto-compaction inside agent presets while
 * bili holds the lane, so disabling bili's UI never bricks session creation.
 */
import { errorOf } from './host-common.js'
import { apply as upstreamApply } from './billion-context/dist/agent/dsh-compaction-gate.js'

export const inject = []

export function apply(ctx) {
  try {
    return upstreamApply(ctx)
  } catch (error) {
    ctx.logger?.warn?.(`[dsh-local-suite] bili-compaction-gate host apply failed: ${errorOf(error)}`)
    throw error
  }
}
