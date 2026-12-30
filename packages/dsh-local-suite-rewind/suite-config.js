/**
 * dsh-local-suite-rewind — rewind row config schema.
 */
import z from '@deepseek-ai/schemastery'

export const Config = z.object({
  // dsh-rewind-plugin (0.29.0)
  fileCheckpointingEnabled: z.boolean().volatile().description({ zh: '文件检查点', en: 'File checkpointing' }),
  autoCleanupEnabled: z.boolean().volatile().description({ zh: '自动清理快照', en: 'Automatic snapshot cleanup' }),
  autoCleanupMaxAgeDays: z.number().step(1).min(1).volatile().description({ zh: '快照保留天数', en: 'Snapshot retention days' }),
})


/** Read the live plain config object of this entry, unwrapping schemastery values. */
export function liveConfigOf(ctx, config = {}) {
  const live = ctx?.fiber?.entry?.options?.config
  const source = { ...(config && typeof config === 'object' ? config : {}), ...(live && typeof live === 'object' ? live : {}) }
  const out = {}
  for (const [key, value] of Object.entries(source)) {
    const plain = value !== null && typeof value === 'object' && typeof value.get === 'function' ? value.get() : value
    // Volatile schema keys are present as `undefined` before the user sets them;
    // spreading those would erase personal defaults supplied by the host adapter.
    if (plain !== undefined) out[key] = plain
  }
  return out
}
