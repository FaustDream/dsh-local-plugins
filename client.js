window.__ModuleLoader__.load({
  id: 'dsh-browser-hub',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React

    const NS = 'browser-hub'
    const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    const PANEL_ID = 'browser-hub'
    const LAST_URL_KEY = 'browser-hub:last-url'

    async function getState() {
      const response = await fetch('/dsh-browser-hub/state', { credentials: 'same-origin', cache: 'no-store' })
      if (!response.ok) throw new Error(`state ${response.status}`)
      const body = await response.json()
      if (!body?.ok) throw new Error(body?.error ?? 'state failed')
      return body.state
    }

    async function act(payload) {
      const response = await fetch('/dsh-browser-hub/action', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok || !body?.ok) throw new Error(body?.error ?? `action ${response.status}`)
      return body
    }

    function normalize(raw) {
      const value = String(raw ?? '').trim()
      if (value === '') return ''
      // Electron accepts about:blank, but not https://about:blank/ (ERR_INVALID_URL -300).
      if (/^about:blank(?:#.*)?$/i.test(value)) return 'about:blank'
      if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)) return ''
      const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`
      try {
        const parsed = new URL(candidate)
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
        if (!parsed.hostname) return ''
        return parsed.href
      } catch { return '' }
    }

    const DEFAULT_HOMEPAGE = 'https://www.google.com/'
    function homepageOf(state) {
      const value = normalize(state?.homepage)
      return value || DEFAULT_HOMEPAGE
    }

    function Icon({ size = 18 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        'aria-hidden': 'true', focusable: 'false',
      },
        h('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2.5, stroke: 'currentColor', 'strokeWidth': 1.6 }),
        h('path', { d: 'M3 9h18M8 4v5', stroke: 'currentColor', 'strokeWidth': 1.6, strokeLinecap: 'round' }),
        h('circle', { cx: 8.5, cy: 14, r: 1.4, fill: 'currentColor' }),
        h('circle', { cx: 14, cy: 14, r: 1.4, fill: 'currentColor' }),
      )
    }

    const styles = `
      .bh-shell{box-sizing:border-box;display:flex;flex-direction:column;position:fixed;left:0;top:0;width:100%;height:100%;min-height:0;overflow:hidden;color:var(--dsw-alias-label-primary,#e6e9ef);background:var(--dsw-alias-bg-body,transparent);font-family:inherit}
      .bh-shell *{box-sizing:border-box}
      .bh-bar{display:flex;align-items:center;gap:6px;flex:0 0 auto;padding:6px 10px;border-bottom:1px solid var(--dsw-alias-border-subtle,rgba(255,255,255,.1))}
      .bh-btn{appearance:none;border:0;border-radius:6px;background:transparent;color:inherit;font:inherit;font-size:16px;min-width:28px;height:28px;padding:0 6px;cursor:pointer;line-height:1}
      .bh-btn:hover{background:var(--dsw-alias-bg-hover,rgba(255,255,255,.08))}
      .bh-btn:focus-visible{outline:2px solid var(--dsw-alias-border-accent,#5b8cff);outline-offset:1px}
      .bh-url{flex:1 1 auto;min-width:80px;height:28px;padding:0 10px;border:0;border-radius:6px;background:var(--dsw-alias-bg-input,rgba(255,255,255,.06));color:inherit;font:inherit;font-size:13px}
      .bh-url:focus{outline:1px solid var(--dsw-alias-border-accent,#5b8cff)}
      .bh-wrap{position:relative;flex:1 1 auto;min-height:0}
      .bh-viewport{position:absolute;inset:0}
      .bh-viewport webview{display:block;width:100%;height:100%;border:0;background:#fff}
      .bh-menu{position:absolute;right:10px;top:4px;z-index:30;min-width:230px;max-height:70vh;overflow:auto;padding:5px;border-radius:9px;border:1px solid var(--dsw-alias-border-subtle,rgba(255,255,255,.14));background:var(--dsw-alias-bg-elevated,#1c2029);box-shadow:0 12px 30px rgba(0,0,0,.35)}
      .bh-item{display:block;width:100%;text-align:left;padding:7px 9px;border:0;border-radius:6px;background:transparent;color:inherit;font:inherit;font-size:13px;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .bh-item:hover{background:var(--dsw-alias-bg-hover,rgba(255,255,255,.08))}
      .bh-item[aria-selected="true"]{background:var(--dsw-alias-bg-selected,rgba(91,140,255,.16))}
      .bh-item small{opacity:.55}
      .bh-sep{height:1px;margin:5px 4px;background:var(--dsw-alias-border-subtle,rgba(255,255,255,.1))}
      .bh-hint{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-size:13px;color:var(--dsw-alias-label-secondary,#98a2b3)}
      .bh-toast{position:absolute;left:12px;bottom:12px;z-index:40;max-width:80%;padding:7px 11px;border-radius:7px;background:rgba(0,0,0,.75);color:#fff;font-size:12px}
    `

    function Panel({ t }) {
      const [state, setState] = useState(null)
      const [address, setAddress] = useState('')
      const [menu, setMenu] = useState(false)
      const [settings, setSettings] = useState(false)
      const [homeInput, setHomeInput] = useState('')
      const [error, setError] = useState('')
      const [bridge, setBridge] = useState(null)

      const hostRef = useRef(null)
      const shellRef = useRef(null)
      const boundsRef = useRef(null)
      const webviewRef = useRef(null)
      const guestObserverRef = useRef(null)
      const leaseRef = useRef(null)
      const urlRef = useRef('')
      const startedRef = useRef(false)
      const aliveRef = useRef(true)
      const pendingUrlRef = useRef('')

      useEffect(() => () => { aliveRef.current = false }, [])

      // Desktop API is injected by preload; poll briefly so HMR / late frames work.
      useEffect(() => {
        if (location.protocol !== 'dsh-app:') { setBridge(undefined); return }
        let tries = 0
        const timer = setInterval(() => {
          const api = window.dshDesktop?.browser
          tries += 1
          if (api?.acquire) { clearInterval(timer); setBridge(api) }
          else if (tries >= 20) { clearInterval(timer); setBridge(undefined) }
        }, 100)
        return () => clearInterval(timer)
      }, [])

      useEffect(() => { getState().then(s => aliveRef.current && setState(s)).catch(e => aliveRef.current && setError(String(e?.message ?? e))) }, [])

      useEffect(() => {
        if (!error) return
        const timer = setTimeout(() => aliveRef.current && setError(''), 4000)
        return () => clearTimeout(timer)
      }, [error])

      const releaseGuest = useCallback(() => {
        guestObserverRef.current?.disconnect()
        guestObserverRef.current = null
      if (boundsRef.current) window.removeEventListener('resize', boundsRef.current)
      boundsRef.current = null
        const webview = webviewRef.current
        webviewRef.current = null
        if (webview) { try { webview.remove() } catch {} }
        const lease = leaseRef.current
        leaseRef.current = null
        if (bridge && lease) void bridge.release(lease).catch(() => {})
        urlRef.current = ''
      }, [bridge])

      useEffect(() => () => releaseGuest(), [releaseGuest])

      const go = useCallback((webview, rawUrl) => {
        const url = normalize(rawUrl)
        if (!url) { setError(t('invalidUrl')); return }
        setMenu(false)
        // Guest starts life at about:blank; loading it again throws ERR_INVALID_URL (-300) in Electron.
        if (url === 'about:blank') {
          urlRef.current = ''
          setAddress('')
          return
        }
        urlRef.current = url
        setAddress(url)
        try { localStorage.setItem(LAST_URL_KEY, url) } catch {}
        void webview.loadURL(url).catch(e => setError(String(e?.message ?? e)))
      }, [t])

      const mountGuest = useCallback(async (profileId, rawUrl) => {
        releaseGuest()
        const host = hostRef.current
        if (!host || !bridge) return
        let reservation
        try {
          reservation = await bridge.acquire(`browser-hub:${profileId}`)
        } catch (e) { setError(String(e?.message ?? e)); return }
        if (!aliveRef.current || hostRef.current !== host) {
          void bridge.release(reservation.lease).catch(() => {})
          return
        }
        const webview = document.createElement('webview')
        webview.setAttribute('name', reservation.lease)
        webview.setAttribute('partition', reservation.partition)
        webview.setAttribute('src', `about:blank#${reservation.lease}`)
        webview.setAttribute('allowpopups', '')
        webview.setAttribute('useragent', CHROME_UA)
        webview.setAttribute('aria-label', t('viewportLabel'))
        // The native guest takes its bounds from the webview box when attached.
        // Give it explicit pixel dimensions and keep them in sync with the panel.
        const syncBounds = () => {
          const panel = host.closest('[data-global-panel]')
          const rect = panel?.getBoundingClientRect?.() ?? host.getBoundingClientRect()
          if (rect.width > 0 && rect.height > 0) {
            const shell = shellRef.current
            // The global main-panel node measures only its own content (~150px),
            // not the free space below it. Fill from its top edge to the viewport bottom.
            const height = Math.max(0, window.innerHeight - rect.top)
            if (shell) {
              shell.style.left = `${rect.left}px`
              shell.style.top = `${rect.top}px`
              shell.style.width = `${rect.width}px`
              shell.style.height = `${height}px`
            }
            webview.style.width = `${rect.width}px`
            webview.style.height = `${Math.max(0, height - 40)}px`
          }
        }
        boundsRef.current = syncBounds
        syncBounds()
        requestAnimationFrame(syncBounds)
        setTimeout(syncBounds, 80)
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(syncBounds) : null
        observer?.observe(host.closest('[data-global-panel]') ?? host)
        guestObserverRef.current = observer
        window.addEventListener('resize', syncBounds)
        let first = true
        // Host attaches the guest in its own dom-ready handler and closes it if the
        // URL already changed. Navigate only after that handler has run.
        const loadInitial = () => {
          if (webviewRef.current !== webview || !first || urlRef.current) return
          try { webview.setUserAgent?.(CHROME_UA) } catch {}
          syncBounds()
          requestAnimationFrame(syncBounds)
          first = false
          const target = pendingUrlRef.current || rawUrl
          pendingUrlRef.current = ''
          go(webview, target)
        }
        webview.addEventListener('dom-ready', () => setTimeout(loadInitial, 150))
        setTimeout(loadInitial, 900)
        webview.addEventListener('did-navigate', () => {
          if (webviewRef.current !== webview) return
          const url = webview.getURL?.() ?? ''
          if (url && !/^about:blank/i.test(url)) { urlRef.current = url; setAddress(url); try { localStorage.setItem(LAST_URL_KEY, url) } catch {} }
        })
        webview.addEventListener('did-navigate-in-page', event => {
          if (webviewRef.current !== webview || event?.isMainFrame !== true) return
          const url = webview.getURL?.() ?? ''
          if (url && !/^about:blank/i.test(url)) { urlRef.current = url; setAddress(url) }
        })
        webview.addEventListener('did-fail-load', event => {
          if (webviewRef.current !== webview || event?.isMainFrame !== true || event?.errorCode === -3) return
          setError(`${t('loadFailed')} ${event.errorCode}`)
        })
        host.appendChild(webview)
        webviewRef.current = webview
        leaseRef.current = reservation.lease
      }, [bridge, go, releaseGuest, t])

      const profiles = state?.profiles ?? []
      const bookmarks = state?.bookmarks ?? []
      const activeId = state?.activeProfileId ?? profiles[0]?.id ?? ''

      useEffect(() => {
        if (!state || !bridge || startedRef.current || !activeId) return
        startedRef.current = true
        void mountGuest(activeId, homepageOf(state))
      }, [state, bridge, activeId, mountGuest])

      const switchProfile = (profileId, nextUrl) => {
        setMenu(false)
        if (profileId === activeId) return
        pendingUrlRef.current = nextUrl || urlRef.current || 'about:blank'
        void act({ action: 'activate', profileId })
          .then(r => aliveRef.current && r.state && setState(r.state))
          .catch(e => setError(String(e?.message ?? e)))
        void mountGuest(profileId, pendingUrlRef.current)
      }

      const removeBookmark = id => {
        void act({ action: 'remove-bookmark', id })
          .then(r => aliveRef.current && r.state && setState(r.state))
          .catch(e => setError(String(e?.message ?? e)))
      }

      const submit = event => {
        event.preventDefault()
        const webview = webviewRef.current
        if (!webview) { setError(t('desktopOnly')); return }
        go(webview, address)
      }

      const command = name => {
        const webview = webviewRef.current
        if (webview && typeof webview[name] === 'function') webview[name]()
      }

      const saveCurrent = () => {
        const url = urlRef.current
        if (!url || url === 'about:blank') { setError(t('invalidUrl')); return }
        let title = ''
        try { title = new URL(url).hostname } catch { title = url }
        void act({ action: 'add-bookmark', title, url, profileId: activeId })
          .then(r => { if (aliveRef.current && r.state) setState(r.state); setMenu(false) })
          .catch(e => setError(String(e?.message ?? e)))
      }

      const addProfile = () => {
        void act({ action: 'add-profile' })
          .then(r => { if (aliveRef.current && r.state) setState(r.state) })
          .catch(e => setError(String(e?.message ?? e)))
      }

      const openExternal = () => {
        const url = urlRef.current
        if (!url || url === 'about:blank') { setError(t('invalidUrl')); return }
        setMenu(false)
        void act({ action: 'open', url, profileId: activeId }).catch(e => setError(String(e?.message ?? e)))
      }

      const goHome = () => {
        const webview = webviewRef.current
        if (!webview) { setError(t('desktopOnly')); return }
        go(webview, homepageOf(state))
      }

      const openSettings = () => {
        setHomeInput(homepageOf(state))
        setSettings(!settings)
        setMenu(false)
      }

      const saveHomepage = () => {
        const url = normalize(homeInput)
        if (!url) { setError(t('invalidUrl')); return }
        void act({ action: 'set-homepage', url })
          .then(r => { if (aliveRef.current && r.state) setState(r.state); setSettings(false) })
          .catch(e => setError(String(e?.message ?? e)))
      }

      const resetHomepage = () => {
        void act({ action: 'reset-homepage' })
          .then(r => { if (aliveRef.current && r.state) { setState(r.state); setHomeInput(homepageOf(r.state)) } })
          .catch(e => setError(String(e?.message ?? e)))
      }

      return h('div', { className: 'bh-shell', ref: shellRef },
        h('style', null, styles),
        h('div', { className: 'bh-bar' },
          h('button', { type: 'button', className: 'bh-btn', title: t('back'), 'aria-label': t('back'), onClick: () => command('goBack') }, '‹'),
          h('button', { type: 'button', className: 'bh-btn', title: t('forward'), 'aria-label': t('forward'), onClick: () => command('goForward') }, '›'),
          h('button', { type: 'button', className: 'bh-btn', title: t('reload'), 'aria-label': t('reload'), onClick: () => command('reload') }, '⟳'),
          h('button', { type: 'button', className: 'bh-btn', title: t('home'), 'aria-label': t('home'), onClick: goHome }, '⌂'),
          h('form', { style: { display: 'flex', flex: '1 1 auto', minWidth: 0 }, onSubmit: submit },
            h('input', {
              className: 'bh-url', type: 'text', inputMode: 'url', spellCheck: false,
              'aria-label': t('urlPlaceholder'), placeholder: t('urlPlaceholder'),
              value: address, onChange: e => setAddress(e.target.value),
            }),
          ),
          h('button', {
            type: 'button', className: 'bh-btn', title: t('bookmarks'), 'aria-label': t('bookmarks'),
            'aria-expanded': menu ? 'true' : 'false', onClick: () => { setMenu(!menu); setSettings(false) },
          }, '☆'),
          h('button', {
            type: 'button', className: 'bh-btn', title: t('settings'), 'aria-label': t('settings'),
            'aria-expanded': settings ? 'true' : 'false', onClick: openSettings,
          }, '⚙'),
        ),
        h('div', { className: 'bh-wrap' },
          h('div', { className: 'bh-viewport', ref: hostRef }),
          bridge === undefined ? h('div', { className: 'bh-hint' }, t('desktopOnly')) : null,
          settings ? h('div', { className: 'bh-menu', role: 'dialog', 'aria-label': t('settings') },
            h('div', { style: { padding: '5px 9px', opacity: .65, fontSize: 12 } }, t('homepage')),
            h('input', {
              className: 'bh-url', type: 'text', inputMode: 'url', spellCheck: false,
              'aria-label': t('homepage'), placeholder: DEFAULT_HOMEPAGE,
              value: homeInput, onChange: e => setHomeInput(e.target.value),
              onKeyDown: e => { if (e.key === 'Enter') saveHomepage() },
            }),
            h('div', { style: { display: 'flex', gap: 5, marginTop: 6 } },
              h('button', { type: 'button', className: 'bh-item', onClick: saveHomepage }, t('save')),
              h('button', { type: 'button', className: 'bh-item', onClick: resetHomepage }, t('reset')),
            ),
          ) : null,
          menu ? h('div', { className: 'bh-menu', role: 'menu' },
            h('button', { type: 'button', className: 'bh-item', role: 'menuitem', onClick: saveCurrent }, t('saveCurrent')),
            bookmarks.map(bm => h('div', { key: bm.id, style: { display: 'flex', alignItems: 'center' } },
              h('button', {
                type: 'button', className: 'bh-item', role: 'menuitem',
                onClick: () => {
                  if (bm.profileId !== activeId) switchProfile(bm.profileId, bm.url)
                  else if (webviewRef.current) go(webviewRef.current, bm.url)
                },
              }, `${bm.title} `, h('small', null, bm.url)),
              h('button', {
                type: 'button', className: 'bh-btn', title: t('remove'), 'aria-label': `${t('remove')} ${bm.title}`,
                style: { fontSize: 13, minWidth: 24, height: 24, opacity: .6 },
                onClick: () => removeBookmark(bm.id),
              }, '×'),
            )),
            bookmarks.length === 0 ? h('div', { className: 'bh-item', style: { cursor: 'default', opacity: .6 } }, t('noBookmarks')) : null,
            h('div', { className: 'bh-sep' }),
            profiles.map(p => h('button', {
              key: p.id, type: 'button', className: 'bh-item', role: 'menuitem',
              'aria-selected': p.id === activeId ? 'true' : 'false',
              onClick: () => switchProfile(p.id),
            }, `${p.id === activeId ? '● ' : '○ '}${p.name}`)),
            h('button', { type: 'button', className: 'bh-item', role: 'menuitem', onClick: addProfile }, `+ ${t('addAccount')}`),
            h('div', { className: 'bh-sep' }),
            h('button', { type: 'button', className: 'bh-item', role: 'menuitem', onClick: openExternal }, t('openExternal')),
          ) : null,
          error ? h('div', { className: 'bh-toast', role: 'alert' }, error) : null,
        ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          zh: {
            meta: { title: '浏览器中心', description: '左侧栏浏览器中心：整块主区域显示网页，内置书签，可切换账号环境。', detail: 'docs/DETAIL.md' },
            panel: '浏览器中心',
            bookmarks: '收藏', saveCurrent: '收藏当前网页', noBookmarks: '还没有书签', remove: '删除',
            addAccount: '新建账号', openExternal: '在系统 Chrome 打开（登录跨重启保留）', back: '后退', forward: '前进', reload: '刷新',
            urlPlaceholder: '输入网址，回车打开', viewportLabel: '浏览器中心网页视图',
            home: '主页', settings: '设置', homepage: '默认主页', save: '保存', reset: '恢复默认',
            loadFailed: '加载失败：', invalidUrl: '请输入有效网址',
            desktopOnly: '需要在桌面版 DSH 中使用网页视图。',
          },
          en: {
            meta: { title: 'Browser hub', description: 'Left-nav browser hub: the whole main area is the web page, with bookmarks and account switching.', detail: 'docs/DETAIL.md' },
            panel: 'Browser hub',
            bookmarks: 'Bookmarks', saveCurrent: 'Save current page', noBookmarks: 'No bookmarks yet', remove: 'Remove',
            addAccount: 'New account', openExternal: 'Open in system Chrome (sign-in survives restarts)', back: 'Back', forward: 'Forward', reload: 'Reload',
            urlPlaceholder: 'Type a URL and press Enter', viewportLabel: 'Browser hub web view',
            home: 'Home', settings: 'Settings', homepage: 'Homepage', save: 'Save', reset: 'Reset',
            loadFailed: 'Load failed: ', invalidUrl: 'Enter a valid URL',
            desktopOnly: 'Web views require the desktop build of DSH.',
          },
        }), 'browser-hub: dictionaries')

        const t = ctx.locale.bind(NS)

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL_ID, locale: NS,
        }, props => h(Panel, { ...props, t })))

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 8,
          label: () => t('panel'), locale: NS,
        }, Icon))
      },
    }
  },
})
