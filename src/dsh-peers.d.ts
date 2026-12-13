/**
 * 独立开发/校验用的宿主 peer 类型存根。
 *
 * 真实类型由 DSH 宿主工作区提供（原仓库用 link-peers.mjs 从相邻的
 * deepseek-harness 软链进来）。本仓库是独立项目，脱离该工作区时 tsc 找不到
 * 这些模块，因此在 standalone 校验时给出最小形状声明。
 *
 * 这些声明都是纯类型（构建的 purity gate 会把 import type 擦掉），
 * 不进入 lib/client.js，也不随包发布（files 只含 lib/ 与 cordis.patch.yml）。
 */

declare module '@deepseek-ai/cordis' {
  export interface Context {
    effect(fn: () => (() => void) | void, label?: string): void
    inject(names: string[], cb: (ctx: Context) => void): void
    locale: {
      register(ns: string, dict: Record<string, Record<string, string>>): void
      bind(ns: string): (key: string) => string
      subscribe(cb: () => void): () => void
    }
    slots: {
      inject(slot: string, factory: () => unknown): void
      register(meta: Record<string, unknown>, component: unknown): unknown
    }
  }
}

declare module '@deepseek-ai/dsh-client-locale/client' {}
declare module '@deepseek-ai/dsh-client-ui-renderer/client' {}
declare module '@deepseek-ai/dsh-client-ui-settings/client' {}
declare module '@deepseek-ai/dsh-client-ui-conversation/client' {}
declare module '@deepseek-ai/dsh-client-ui-session/client' {}

declare module '@deepseek-ai/dsh-client-ui-slots' {
  export interface LocaleNamespaceMap {}
  export type LocaleKeyOf<NS extends keyof LocaleNamespaceMap> = LocaleNamespaceMap[NS]
  export type PropsLocale<NS extends keyof LocaleNamespaceMap> = {
    t: (key: LocaleKeyOf<NS>) => string
  }
  export type PropsRuntime<_K extends string> = {
    sessionId: string
    useSession: <T>(selector: (snapshot: {
      running: boolean
      promptError: unknown
      lastAgentError: string | null
    }) => T) => T
    useSessionStatus: <T>(selector: (map: Map<string, { pendingInteraction?: unknown }>) => T) => T
  }
}

declare module '@deepseek-ai/dsh-client-ui-primitives' {
  import type { ReactElement } from 'react'
  export const Switch: (props: {
    checked: boolean
    label: string
    onChange: (next: boolean) => void
  }) => ReactElement | null
}
