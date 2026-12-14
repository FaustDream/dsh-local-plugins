window.__ModuleLoader__.load({
  id: 'dsh-browser-hub',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState } = React

    const NS = 'browser-hub'
    const PANEL_ID = 'browser-hub'
    const DEFAULT_HOMEPAGE = 'https://www.google.com/'

    function normalize(raw) {
      const value = String(raw ?? '').trim()
      if (value === '') return ''
      if (/^about:blank(?:#.*)?$/i.test(value)) return 'about:blank'
      if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)) return ''
      const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`
      try {
        const parsed = new URL(candidate)
        return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : ''
      } catch { return '' }
    }

    async function getState() {
      const response = await fetch('/dsh-browser-hub/state', { credentials: 'same-origin', cache: 'no-store' })
      if (!response.ok) throw new Error(`state ${response.status}`)
      const body = await response.json()
      if (!body?.ok) throw new Error(body?.error ?? 'state failed')
      return body.state
    }

    function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)) }

    function Panel({ ctx, t }) {
      const [message, setMessage] = useState('')
      const started = useRef(false)

      useEffect(() => {
        if (started.current) return
        started.current = true
        let cancelled = false
        const timers = []
        const waitFor = async (probe, timeout = 2500) => {
          const deadline = Date.now() + timeout
          for (;;) {
            if (cancelled) return undefined
            const found = probe()
            if (found) return found
            if (Date.now() >= deadline) return undefined
            await delay(60)
          }
        }

        const run = async () => {
          try {
            let remembered = ''
            try { remembered = localStorage.getItem('browser-hub:last-url') ?? '' } catch {}
            const url = normalize(remembered) || DEFAULT_HOMEPAGE
            const sidebar = ctx.sidebarRight
            const layout = ctx.layout
            if (sidebar === undefined || layout === undefined) {
              setMessage(t('unavailable'))
              return
            }
            // A global main panel hides the Session from sidebarRight. Read the
            // Session id from uiSession first; commandTarget() is not available
            // until the Conversation is shown again.
            const currentKey = ctx.uiSession?.adapter?.current?.getSnapshot?.().key
            const byMain = Object.values(ctx.sessions?.list?.getSnapshot?.().byId ?? {})
              .find(candidate => (candidate.retainedBy?.mainView ?? 0) > 0)?.id
            const sessionId = currentKey ?? byMain
            if (sessionId === undefined) {
              setMessage(t('noSession'))
              return
            }
            // openTabIn uses the stored Session surface, not the mounted one,
            // so it must happen before selectPanel(null) unmounts this panel.
            if (typeof sidebar.openTabIn !== 'function' || typeof sidebar.tabsIn !== 'function') {
              setMessage(t('noBrowser'))
              return
            }
            sidebar.openTabIn(sessionId, 'browser', { params: { url }, revealIfOpened: false })
            const tab = await waitFor(() => {
              try {
                const open = Array.from(sidebar.tabsIn(sessionId)).filter(entry => entry.kind === 'browser')
                return open[open.length - 1]
              } catch { return undefined }
            }, 3000)
            if (cancelled || tab === undefined) {
              setMessage(t('noBrowser'))
              return
            }
            // Now return to the Conversation so this Session's rightbar is
            // mounted, then reveal and focus the browser tab.
            layout.selectPanel(null)
            let ready = await waitFor(() => {
              try {
                const candidate = sidebar.commandTarget(document.body)
                return candidate?.sessionId === sessionId ? candidate : undefined
              } catch { return undefined }
            }, 3000)
            if (cancelled || ready === undefined) return
            try {
              if (sidebar.isExpanded?.() === false) sidebar.toggleExpanded()
              sidebar.focus(tab.id)
            } catch {}
            ready = await waitFor(() => {
              try {
                for (const element of [document.activeElement, document.body]) {
                  const candidate = sidebar.commandTarget(element)
                  if (candidate?.sessionId === sessionId && candidate.tabId === tab.id) return candidate
                }
                const fallback = sidebar.commandTarget(document.body)
                return fallback?.sessionId === sessionId ? fallback : undefined
              } catch { return undefined }
            }, 3000) ?? ready
            // Make the frame itself full first; the sidebar's own syncPresentation
            // can then report the same state instead of collapsing it again.
            try { layout.openRightbar?.(true, true) } catch {}
            // The authoritative per-Session mode must also be fullscreen.
            // Capture the target after focusing (before focusing it is stale).
            const ensureFullscreen = async () => {
              for (let attempt = 0; attempt < 6; attempt++) {
                let mode = sidebar.mountedSurface?.()?.layout?.mode
                if (mode === 'fullscreen') return true
                let target
                try {
                  target = sidebar.commandTarget?.(document.activeElement ?? document.body)
                    ?? sidebar.commandTarget?.(document.body)
                } catch {}
                if (target === undefined || sidebar.isTargetCurrent?.(target) === false) {
                  await new Promise(resolve => setTimeout(resolve, 100))
                  continue
                }
                try { sidebar.toggleFullscreen(target) } catch {}
                mode = sidebar.mountedSurface?.()?.layout?.mode
                if (mode === 'fullscreen') return true
                try { layout.openRightbar?.(true, true) } catch {}
                await new Promise(resolve => setTimeout(resolve, 100))
              }
              return false
            }
            await ensureFullscreen()

          } catch (error) {
            if (!cancelled) setMessage(String(error?.message ?? error))
          }
        }
        void run()
        return () => {
          cancelled = true
          timers.forEach(clearTimeout)
        }
      }, [ctx, t])

      return h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', opacity: .7 } },
        h('span', null, message || t('opening')))
    }

    function Icon({ size = 18 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, 'aria-hidden': 'true' },
        h('circle', { cx: 12, cy: 12, r: 9 }),
        h('path', { d: 'M3 12h18M12 3c2.6 2.5 4 5.6 4 9s-1.4 6.5-4 9c-2.6-2.5-4-5.6-4-9s1.4-6.5 4-9z' }))
    }

    return {
      inject: ['slots', 'locale', 'layout', 'sidebarRight', 'uiSession', 'sessions'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          zh: {
            meta: { title: '浏览器中心', description: '左侧栏入口：调用内置浏览器，在主区域全屏显示网页。', detail: 'docs/DETAIL.md' },
            panel: '浏览器中心', opening: '正在打开网页…', noSession: '没有可打开的会话，请先进入一个会话。',
            unavailable: '当前环境不支持内置浏览器，请使用桌面版 DSH。',
            noBrowser: '内置浏览器不可用，请先在插件市场安装并启用 dsh-builtin-browser。',
          },
          en: {
            meta: { title: 'Browser hub', description: 'Left-nav entry that opens the built-in browser fullscreen in the main area.', detail: 'docs/DETAIL.md' },
            panel: 'Browser hub', opening: 'Opening web page…', noSession: 'Open a session first, then use the browser hub.',
            unavailable: 'The built-in browser is unavailable; use the desktop build of DSH.',
            noBrowser: 'Install and enable dsh-builtin-browser first.',
          },
        }), 'browser-hub: dictionaries')

        const t = ctx.locale.bind(NS)
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL_ID, locale: NS,
        }, props => h(Panel, { ...props, ctx, t })))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 8,
          label: () => t('panel'), locale: NS,
        }, Icon))
      },
    }
  },
})
