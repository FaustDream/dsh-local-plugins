window.__ModuleLoader__.load({
  id: 'dsh-browser-hub',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'browser-hub'
    const PANEL_ID = 'browser-hub'
    const STATE_ROUTE = '/dsh-browser-hub/state'
    const ACTION_ROUTE = '/dsh-browser-hub/action'

    async function getState() {
      const response = await fetch(STATE_ROUTE, { credentials: 'same-origin', cache: 'no-store' })
      if (!response.ok) throw new Error(`state ${response.status}`)
      const body = await response.json()
      if (!body?.ok) throw new Error(body?.error ?? 'state failed')
      return body.state
    }

    async function act(payload) {
      const response = await fetch(ACTION_ROUTE, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok || !body?.ok) throw new Error(body?.error ?? `action ${response.status}`)
      return body
    }

    function Icon({ size = 18 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        'aria-hidden': 'true', focusable: 'false',
      },
        h('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2.5, stroke: 'currentColor', 'stroke-width': 1.6 }),
        h('path', { d: 'M3 9h18M8 4v5', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
        h('circle', { cx: 8.5, cy: 14, r: 1.4, fill: 'currentColor' }),
        h('circle', { cx: 14, cy: 14, r: 1.4, fill: 'currentColor' }),
      )
    }

    const styles = `
      .bh-shell { box-sizing: border-box; display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; overflow: hidden; color: var(--dsw-alias-label-primary, #e6e9ef); background: var(--dsw-alias-bg-body, transparent); font-family: inherit; }
      .bh-shell * { box-sizing: border-box; }
      .bh-bar { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; padding: 8px 12px; border-bottom: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,.1)); flex-wrap: wrap; }
      .bh-btn { appearance: none; border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,.12)); border-radius: 7px; background: var(--dsw-alias-bg-elevated, rgba(255,255,255,.04)); color: inherit; font: inherit; font-size: 13px; min-width: 30px; height: 30px; padding: 0 9px; cursor: pointer; }
      .bh-btn:hover { background: var(--dsw-alias-bg-hover, rgba(255,255,255,.08)); }
      .bh-btn:focus-visible { outline: 2px solid var(--dsw-alias-border-accent, #5b8cff); outline-offset: 2px; }
      .bh-btn:disabled { opacity: .45; cursor: not-allowed; }
      .bh-nav { display: inline-flex; gap: 4px; }
      .bh-address { flex: 1 1 320px; min-width: 120px; height: 30px; padding: 0 11px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,.12)); background: var(--dsw-alias-bg-input, rgba(0,0,0,.18)); color: inherit; font: inherit; font-size: 13px; }
      .bh-address:focus-visible { outline: 2px solid var(--dsw-alias-border-accent, #5b8cff); outline-offset: 1px; }
      .bh-chips { display: inline-flex; gap: 5px; align-items: center; }
      .bh-chip { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,.12)); background: transparent; color: inherit; font: inherit; font-size: 12.5px; cursor: pointer; white-space: nowrap; }
      .bh-chip[aria-selected="true"] { background: var(--dsw-alias-bg-selected, rgba(91,140,255,.16)); border-color: var(--dsw-alias-border-accent, #5b8cff); }
      .bh-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-label-tertiary, #667085); }
      .bh-dot.on { background: #22c55e; }
      .bh-wrap { position: relative; flex: 1 1 auto; min-height: 0; }
      .bh-viewport { position: absolute; inset: 0; }
      .bh-viewport webview, .bh-viewport iframe { display: block; width: 100%; height: 100%; border: 0; background: #fff; }
      .bh-status { position: absolute; left: 0; right: 0; top: 0; height: 2px; background: transparent; pointer-events: none; }
      .bh-status.on { background: linear-gradient(90deg, #5b8cff, #22c55e); animation: bh-load 1.1s ease-in-out infinite; }
      @keyframes bh-load { 0% { opacity: .3; } 50% { opacity: 1; } 100% { opacity: .3; } }
      .bh-menu { position: absolute; right: 12px; top: 44px; z-index: 30; min-width: 240px; max-height: 60vh; overflow: auto; padding: 6px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,.14)); background: var(--dsw-alias-bg-elevated, #1c2029); box-shadow: 0 12px 34px rgba(0,0,0,.35); }
      .bh-menu-item { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; padding: 8px 9px; border: 0; border-radius: 7px; background: transparent; color: inherit; font: inherit; font-size: 13px; cursor: pointer; }
      .bh-menu-item:hover { background: var(--dsw-alias-bg-hover, rgba(255,255,255,.08)); }
      .bh-menu-item span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .bh-menu-item small { color: var(--dsw-alias-label-tertiary, #667085); }
      .bh-hint { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; text-align: center; padding: 24px; color: var(--dsw-alias-label-secondary, #98a2b3); }
      .bh-hint h2 { margin: 0; font-size: 16px; color: inherit; }
      .bh-hint p { margin: 0; font-size: 13px; max-width: 420px; line-height: 1.6; }
      .bh-toast { position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); max-width: 90%; padding: 8px 14px; border-radius: 8px; background: rgba(0,0,0,.72); color: #fff; font-size: 12.5px; z-index: 40; }
      @media (prefers-reduced-motion: reduce) { .bh-status.on { animation: none; } }
    `

    function normalize(raw) {
      const value = String(raw ?? '').trim()
      if (value === '') return ''
      if (/^https?:\/\//i.test(value)) return value
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return ''
      return `https://${value}`
    }

    function Panel({ t, ctx }) {
      const [state, setState] = useState(null)
      const [error, setError] = useState('')
      const [address, setAddress] = useState('')
      const [pageTitle, setPageTitle] = useState('')
      const [loading, setLoading] = useState(false)
      const [menu, setMenu] = useState('')
      const viewportRef = useRef(null)
      const webviewRef = useRef(null)
      const leaseRef = useRef(null)
      const urlRef = useRef('')
      const mounted = useRef(true)

      const bridge = useMemo(() => {
        const desktop = typeof window !== 'undefined' ? window.dshDesktop : undefined
        return desktop?.protocolVersion === 1 ? desktop.browser : undefined
      }, [])

      useEffect(() => () => { mounted.current = false }, [])

      const refresh = useCallback(async () => {
        try {
          const next = await getState()
          if (mounted.current) { setState(next); setError('') }
        } catch (e) {
          if (mounted.current) setError(String(e?.message ?? e))
        }
      }, [])

      useEffect(() => { void refresh() }, [refresh])

      const releaseGuest = useCallback(() => {
        const webview = webviewRef.current
        if (webview !== null) {
          try { webview.remove() } catch {}
          webviewRef.current = null
        }
        const lease = leaseRef.current
        leaseRef.current = null
        if (bridge !== undefined && lease !== null) {
          void bridge.release(lease).catch(() => {})
        }
        urlRef.current = ''
        if (mounted.current) { setPageTitle(''); setLoading(false) }
      }, [bridge])

      useEffect(() => () => { releaseGuest() }, [releaseGuest])

      const loadInto = useCallback((webview, rawUrl) => {
        const url = normalize(rawUrl)
        if (url === '') { if (mounted.current) setError(t('invalidUrl')); return }
        urlRef.current = url
        if (mounted.current) { setAddress(url); setLoading(true); setError('') }
        void webview.loadURL(url).catch(e => {
          if (mounted.current) { setLoading(false); setError(String(e?.message ?? e)) }
        })
      }, [t])

      const mountGuest = useCallback(async (profileId, rawUrl) => {
        releaseGuest()
        const host = viewportRef.current
        if (host === null) return
        if (bridge === undefined) {
          if (mounted.current) setError(t('desktopOnly'))
          return
        }
        try {
          const reservation = await bridge.acquire(`browser-hub:profile:${profileId}`)
          if (!mounted.current || viewportRef.current !== host) {
            void bridge.release(reservation.lease).catch(() => {})
            return
          }
          const webview = document.createElement('webview')
          webview.setAttribute('name', reservation.lease)
          webview.setAttribute('partition', reservation.partition)
          webview.setAttribute('allowpopups', '')
          webview.setAttribute('src', `about:blank#${reservation.lease}`)
          webview.setAttribute('aria-label', t('viewportLabel'))

          let firstReady = true
          webview.addEventListener('dom-ready', () => {
            if (webviewRef.current !== webview) return
            if (mounted.current) setPageTitle(webview.getTitle?.() ?? '')
            if (firstReady) { firstReady = false; loadInto(webview, rawUrl) }
          })
          webview.addEventListener('did-navigate', () => {
            if (webviewRef.current !== webview || !mounted.current) return
            const current = webview.getURL?.() ?? ''
            if (current !== '') { urlRef.current = current; setAddress(current) }
          })
          webview.addEventListener('did-navigate-in-page', event => {
            if (webviewRef.current !== webview || !mounted.current || event?.isMainFrame !== true) return
            const current = webview.getURL?.() ?? ''
            if (current !== '') { urlRef.current = current; setAddress(current) }
          })
          webview.addEventListener('page-title-updated', () => {
            if (webviewRef.current === webview && mounted.current) setPageTitle(webview.getTitle?.() ?? '')
          })
          webview.addEventListener('did-start-loading', () => {
            if (webviewRef.current === webview && mounted.current) setLoading(true)
          })
          webview.addEventListener('did-stop-loading', () => {
            if (webviewRef.current === webview && mounted.current) setLoading(false)
          })
          webview.addEventListener('did-fail-load', event => {
            if (webviewRef.current !== webview || !mounted.current) return
            if (event?.isMainFrame === true && event?.errorCode !== -3) {
              setLoading(false)
              setError(`${t('loadFailed')} ${event.errorCode}`)
            }
          })
          webview.addEventListener('destroyed', () => {
            if (webviewRef.current === webview && mounted.current) setLoading(false)
          })

          host.appendChild(webview)
          webviewRef.current = webview
          leaseRef.current = reservation.lease
        } catch (e) {
          if (mounted.current) setError(String(e?.message ?? e))
        }
      }, [bridge, loadInto, releaseGuest, t])

      const profiles = state?.profiles ?? []
      const bookmarks = state?.bookmarks ?? []
      const activeId = state?.activeProfileId ?? profiles[0]?.id ?? ''
      const activeProfile = profiles.find(p => p.id === activeId)

      const initialUrl = useRef(null)
      useEffect(() => {
        if (state === null || activeId === '') return
        if (initialUrl.current === null) {
          initialUrl.current = bookmarks.find(b => b.profileId === activeId)?.url ?? 'https://www.google.com'
          void mountGuest(activeId, initialUrl.current)
        }
      }, [state, activeId, bookmarks, mountGuest])

      const switchProfile = (profileId, url) => {
        if (profileId === activeId) return
        initialUrl.current = url ?? bookmarks.find(b => b.profileId === profileId)?.url ?? 'https://www.google.com'
        void act({ action: 'activate', profileId }).then(result => {
          if (result?.state && mounted.current) setState(result.state)
        }).catch(e => { if (mounted.current) setError(String(e?.message ?? e)) })
        void mountGuest(profileId, initialUrl.current)
      }

      const submitAddress = event => {
        event.preventDefault()
        const webview = webviewRef.current
        if (webview === null) { setError(t('desktopOnly')); return }
        loadInto(webview, address)
      }

      const navigate = command => {
        const webview = webviewRef.current
        if (webview === null || typeof webview[command] !== 'function') return
        try { webview[command]() } catch (e) { setError(String(e?.message ?? e)) }
      }

      const openExternal = async () => {
        try {
          const result = await act({ action: 'open', url: urlRef.current || address, profileId: activeId })
          if (result?.state && mounted.current) setState(result.state)
        } catch (e) { if (mounted.current) setError(String(e?.message ?? e)) }
      }

      const saveBookmark = async () => {
        const url = urlRef.current
        if (url === '') { setError(t('invalidUrl')); return }
        try {
          const result = await act({
            action: 'add-bookmark',
            title: pageTitle || new URL(url).hostname,
            url,
            profileId: activeId,
          })
          if (result?.state && mounted.current) setState(result.state)
          setMenu('')
          setError('')
        } catch (e) { if (mounted.current) setError(String(e?.message ?? e)) }
      }

      return h('div', { className: 'bh-shell' },
        h('style', null, styles),
        h('div', { className: 'bh-bar' },
          h('div', { className: 'bh-nav' },
            h('button', { type: 'button', className: 'bh-btn', title: t('back'), 'aria-label': t('back'), onClick: () => navigate('goBack') }, '‹'),
            h('button', { type: 'button', className: 'bh-btn', title: t('forward'), 'aria-label': t('forward'), onClick: () => navigate('goForward') }, '›'),
            h('button', { type: 'button', className: 'bh-btn', title: t('reload'), 'aria-label': t('reload'), onClick: () => navigate('reload') }, '⟳'),
          ),
          h('form', { className: 'bh-bar', style: { flex: '1 1 360px', padding: 0, border: 0, gap: 6 }, onSubmit: submitAddress },
            h('input', {
              className: 'bh-address', type: 'text', inputMode: 'url',
              'aria-label': t('urlPlaceholder'), placeholder: t('urlPlaceholder'),
              value: address, onChange: e => setAddress(e.target.value),
            }),
          ),
          h('div', { className: 'bh-chips', role: 'tablist', 'aria-label': t('accounts') },
            profiles.map(profile => h('button', {
              key: profile.id, type: 'button', className: 'bh-chip', role: 'tab',
              'aria-selected': profile.id === activeId ? 'true' : 'false',
              onClick: () => switchProfile(profile.id),
            },
              h('span', { className: `bh-dot ${profile.running ? 'on' : ''}` }),
              profile.name,
            )),
          ),
          h('button', {
            type: 'button', className: 'bh-btn', 'aria-label': t('addAccount'), title: t('addAccount'),
            onClick: () => void act({ action: 'add-profile' }).then(r => { if (r?.state && mounted.current) setState(r.state) }).catch(e => setError(String(e?.message ?? e))),
          }, '+'),
          h('button', {
            type: 'button', className: 'bh-btn', 'aria-label': t('bookmarks'), title: t('bookmarks'),
            'aria-expanded': menu === 'bookmarks' ? 'true' : 'false',
            onClick: () => setMenu(menu === 'bookmarks' ? '' : 'bookmarks'),
          }, '☆'),
          h('button', {
            type: 'button', className: 'bh-btn', 'aria-label': t('newWindow'), title: t('newWindow'),
            onClick: () => void openExternal(),
          }, '↗'),
        ),

        h('div', { className: 'bh-wrap' },
          h('div', { className: `bh-status ${loading ? 'on' : ''}` }),
          h('div', { className: 'bh-viewport', ref: viewportRef }),
          bridge === undefined
            ? h('div', { className: 'bh-hint' },
              h('h2', null, t('desktopOnlyTitle')),
              h('p', null, t('desktopOnly')),
            )
            : null,

          menu === 'bookmarks' ? h('div', { className: 'bh-menu', role: 'menu' },
            h('button', { type: 'button', className: 'bh-menu-item', role: 'menuitem', onClick: () => void saveBookmark() },
              h('span', null, '☆'), h('span', null, t('saveCurrent'))),
            bookmarks.map(bm => h('button', {
              key: bm.id, type: 'button', className: 'bh-menu-item', role: 'menuitem',
              onClick: () => {
                const webview = webviewRef.current
                setMenu('')
                if (bm.profileId !== activeId) switchProfile(bm.profileId, bm.url)
                else if (webview !== null) loadInto(webview, bm.url)
              },
            },
              h('span', null, '🌐'),
              h('span', null,
                bm.title,
                h('small', null, ` · ${bm.url}`),
              ),
            )),
            bookmarks.length === 0 ? h('p', { style: { padding: '8px', fontSize: '12px', opacity: .7 } }, t('noBookmarks')) : null,
          ) : null,

          error !== '' ? h('div', { className: 'bh-toast', role: 'alert' }, error) : null,
        ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          zh: {
            meta: {
              title: '浏览器中心',
              description: '左侧栏浏览器中心：整块主区域显示网页，内置书签与按账号隔离的独立环境。',
              detail: 'docs/DETAIL.md',
            },
            panel: '浏览器中心',
            accounts: '账号环境',
            addAccount: '新建账号',
            bookmarks: '收藏',
            saveCurrent: '收藏当前网页',
            noBookmarks: '还没有书签，打开网页后点「收藏当前网页」。',
            back: '后退', forward: '前进', reload: '刷新',
            urlPlaceholder: '输入网址或搜索内容',
            newWindow: '在系统 Chrome 中打开（持久登录）',
            viewportLabel: '浏览器中心网页视图',
            loadFailed: '加载失败：',
            invalidUrl: '请输入有效的网址',
            desktopOnly: '只有桌面端才能嵌入网页视图。请在桌面版 DSH 中打开浏览器中心。',
            desktopOnlyTitle: '需要桌面版 DSH',
          },
          en: {
            meta: {
              title: 'Browser hub',
              description: 'Left-nav browser hub: the whole main area is the web page, with bookmarks and isolated per-account environments.',
              detail: 'docs/DETAIL.md',
            },
            panel: 'Browser hub',
            accounts: 'Accounts',
            addAccount: 'New account',
            bookmarks: 'Bookmarks',
            saveCurrent: 'Save current page',
            noBookmarks: 'No bookmarks yet. Open a page and choose “Save current page”.',
            back: 'Back', forward: 'Forward', reload: 'Reload',
            urlPlaceholder: 'Type a URL or search',
            newWindow: 'Open in system Chrome (persistent sign-in)',
            viewportLabel: 'Browser hub web view',
            loadFailed: 'Load failed: ',
            invalidUrl: 'Enter a valid URL',
            desktopOnly: 'Embedded web views require the desktop build of DSH. Open Browser hub in the desktop app.',
            desktopOnlyTitle: 'Desktop DSH required',
          },
        }), 'browser-hub: dictionaries')

        const t = ctx.locale.bind(NS)

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, props => h(Panel, { ...props, t, ctx })))

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 8,
          label: () => t('panel'),
          locale: NS,
        }, Icon))
      },
    }
  },
})
