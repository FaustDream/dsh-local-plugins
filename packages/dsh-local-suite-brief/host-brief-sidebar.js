/**
 * dsh-local-suite — brief-sidebar host adapter.
 *
 * Wraps the merged dsh-brief-sidebar host bundle (MIT, source in
 * ./brief-sidebar/index.mjs) so it mounts as one more suite host module.
 * The upstream bundle owns its own ctx.inject(...) scopes: deliverables,
 * skill-usage, search-ref and plan-files projections plus the
 * /dsh-brief-sidebar/plan route.
 */
import { errorOf } from './host-common.js'
import { apply as upstreamApply } from './brief-sidebar/index.mjs'

export const inject = []

export function apply(ctx, config = {}) {
  try {
    return upstreamApply(ctx, config)
  } catch (error) {
    ctx.logger?.warn?.(`[dsh-local-suite] brief-sidebar host apply failed: ${errorOf(error)}`)
    throw error
  }
}
