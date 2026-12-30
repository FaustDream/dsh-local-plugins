/**
 * dsh-local-suite — dsh-prompt-rewriter 1.14.0 host adapter.
 *
 * The upstream host code (./prompt-rewriter/index.js) owns the
 * `/api/prompt-enhance*` routes and the DSH Go bridge. Its own Config schema
 * was folded into host-suite-config.js so settings persist under `local-suite`;
 * this adapter merges the user's personal defaults (magpie / group/workbuddy /
 * workbuddy rule set) with the live suite config before calling upstream apply.
 */
import { errorOf } from './host-common.js'
import { PROMPT_REWRITER_DEFAULTS, liveConfigOf } from './suite-config.js'
import { apply as upstreamApply } from './prompt-rewriter/index.js'

export const inject = ['connection']

/**
 * Upstream `readPreferences` / `liveConfig` spread `ctx.fiber.entry.options.config`
 * directly over the resolved defaults. When the suite owns the Config schema,
 * that object is a schemastery Dict whose values are `.get()` wrappers (and
 * unset volatile keys read as `undefined`), which would overwrite the personal
 * defaults with wrapper objects. Shadow just that one property with plain
 * unwrapped values while leaving every other ctx service untouched.
 */
function withPlainEntryConfig(ctx, config) {
  const fiber = ctx?.fiber
  const options = fiber?.entry?.options
  if (!options) return ctx
  return new Proxy(ctx, {
    get(target, prop, receiver) {
      if (prop !== 'fiber') return Reflect.get(target, prop, target)
      return {
        ...fiber,
        entry: { ...fiber.entry, options: { ...options, config } },
      }
    },
  })
}

export function apply(ctx, config = {}) {
  const merged = { ...PROMPT_REWRITER_DEFAULTS, ...liveConfigOf(ctx, config) }
  try {
    return upstreamApply(withPlainEntryConfig(ctx, merged), merged)
  } catch (error) {
    ctx.logger?.warn?.(`[dsh-local-suite] prompt-rewriter host apply failed: ${errorOf(error)}`)
    throw error
  }
}
