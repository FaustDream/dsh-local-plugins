/**
 * dsh-local-suite-prompt — prompt row config schema.
 */
import z from '@deepseek-ai/schemastery'

export const Config = z.object({
  // dsh-prompt-rewriter (1.14.0)
  useCustomModel: z.boolean().volatile().description({ zh: '用哪个模型改写', en: 'Which model rewrites' }),
  enhanceProvider: z.string().volatile().description({ zh: '改写服务商', en: 'Rewrite provider' }),
  enhanceModel: z.string().volatile().description({ zh: '改写模型', en: 'Rewrite model' }),
  referenceImages: z.boolean().volatile().description({ zh: '参考输入框里的图片', en: 'Use images in the composer' }),
  referenceFiles: z.boolean().volatile().description({ zh: '参考附件内容', en: 'Use attachment content' }),
  referenceContext: z.boolean().volatile().description({ zh: '参考之前的对话', en: 'Use earlier messages' }),
  shortcutEnabled: z.boolean().volatile().description({ zh: '增强快捷键', en: 'Enhance shortcut' }),
  ruleShortcut: z.string().volatile().description({ zh: '规则集快捷键', en: 'Rule-set shortcut' }),
  ruleShortcutEnabled: z.boolean().volatile().description({ zh: '规则集快捷键开关', en: 'Rule-set shortcut switch' }),
  ruleSet: z.string().volatile().description({ zh: '增强规则版本', en: 'Enhancement rule set' }),
  customRules: z.string().volatile().description({ zh: '自定义规则', en: 'Custom rules' }),
  predictEnabled: z.boolean().volatile().description({ zh: '启用输入预测', en: 'Enable next-prompt prediction' }),
  predictUseCustomModel: z.boolean().volatile().description({ zh: '预测使用自定义模型', en: 'Predict with custom model' }),
  predictProvider: z.string().volatile().description({ zh: '预测服务商', en: 'Predict provider' }),
  predictModel: z.string().volatile().description({ zh: '预测模型', en: 'Predict model' }),
})

/** Personal defaults carried over from the desktop profile's dsh-prompt-rewriter row. */
export const PROMPT_REWRITER_DEFAULTS = Object.freeze({
  useCustomModel: true,
  enhanceProvider: 'magpie',
  enhanceModel: 'group/workbuddy',
  ruleSet: 'workbuddy',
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
