window.__ModuleLoader__.load({
  id: 'dsh-browser-hub',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState } = React

    const NS = 'browser-hub'
    const PANEL_ID = 'browser-hub'
    const DEFAULT_HOMEPAGE = 'https://www.google.com/'
    const LAST_URL_KEY = 'browser-hub:last-url'
    const PROBE_TIMEOUT_MS = 1200

    function normalize(raw) {
      const value = String(raw ?? '').trim()
      if (value === '') return ''
      const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`
      try {
        const url = new URL(candidate)
        return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : ''
      } catch { return '' }
    }

    function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)) }

    async function waitFor(probe, timeout, cancelled) {
      const deadline = Date.now() + timeout
      for (;;) {
        if (cancelled()) return undefined
        const found = probe()
        if (found) return found
        if (Date.now() >= deadline) return undefined
        await delay(60)
      }
    }

    function errorText(error, fallback) {
      const code = error?.code ?? error?.data?.code
      return code ? `${fallback} (${code})` : fallback
    }

    function getMainViews(win = globalThis.window) {
      const api = win?.dshDesktop?.browser?.mainViews
      if (api?.protocolVersion !== 1) return undefined
      const required = ['acquire', 'navigate', 'setBounds', 'onOpenRequested', 'release']
      return required.every(name => typeof api[name] === 'function') ? api : undefined
    }

    async function getState() {
      const response = await fetch('/dsh-browser-hub/state', { credentials: 'same-origin', cache: 'no-store' })
      if (!response.ok) throw new Error(`state ${response.status}`)
      const body = await response.json()
      if (!body?.ok) throw new Error(body?.error ?? 'state failed')
      return body.state
    }

    async function postAction(payload) {
      const response = await fetch('/dsh-browser-hub/action', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok || !body?.ok) throw new Error(body?.error ?? `action ${response.status}`)
      return body.state
    }

    function currentSessionId(ctx) {
      const live = ctx.uiSession?.adapter?.current?.getSnapshot?.().key
      if (live !== undefined) return live
      return Object.values(ctx.sessions?.list?.getSnapshot?.().byId ?? {})
        .find(candidate => (candidate.retainedBy?.mainView ?? 0) > 0)?.id
    }

    function installBounds(bridge, lease, element, onError) {
      let frame = 0
      let disposed = false
      let last = ''
      const send = () => {
        frame = 0
        if (disposed || element == null || element.isConnected === false) return
        const rect = element.getBoundingClientRect()
        const bounds = {
          x: Math.max(0, rect.left),
          y: Math.max(0, rect.top),
          width: Math.max(0, rect.width),
          height: Math.max(0, rect.height),
        }
        const key = [bounds.x, bounds.y, bounds.width, bounds.height].join(',')
        if (key === last) return
        last = key
        try {
          const pending = bridge.setBounds(lease, bounds)
          if (pending && typeof pending.catch === 'function') pending.catch(onError)
        } catch (error) { onError(error) }
      }
      const queue = () => {
        if (disposed || frame !== 0) return
        frame = typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame(send)
          : setTimeout(() => { frame = 0; send() }, 0)
      }
      const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(queue) : undefined
      observer?.observe(element)
      globalThis.window?.addEventListener?.('resize', queue)
      globalThis.visualViewport?.addEventListener?.('resize', queue)
      globalThis.visualViewport?.addEventListener?.('scroll', queue)
      globalThis.document?.addEventListener?.('visibilitychange', queue)
      queue()
      return () => {
        if (disposed) return
        disposed = true
        if (frame !== 0 && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
        observer?.disconnect()
        globalThis.window?.removeEventListener?.('resize', queue)
        globalThis.visualViewport?.removeEventListener?.('resize', queue)
        globalThis.visualViewport?.removeEventListener?.('scroll', queue)
        globalThis.document?.removeEventListener?.('visibilitychange', queue)
      }
    }

    function Panel({ ctx, t }) {
      const [address, setAddress] = useState('')
      const [status, setStatus] = useState('')
      const [bookmarks, setBookmarks] = useState([])
      const [menuOpen, setMenuOpen] = useState(false)
      const [canBack, setCanBack] = useState(false)
      const [canForward, setCanForward] = useState(false)
      const viewportRef = useRef(null)
      const bridgeRef = useRef(null)
      const leaseRef = useRef(null)
      const historyRef = useRef([])
      const indexRef = useRef(-1)

      const syncNav = () => {
        setCanBack(indexRef.current > 0)
        setCanForward(indexRef.current >= 0 && indexRef.current < historyRef.current.length - 1)
      }

      const go = (raw, fromHistory = false) => {
        const url = normalize(raw)
        if (url === '') { setStatus(t('badUrl')); return }
        const bridge = bridgeRef.current
        const lease = leaseRef.current
        if (bridge === null || lease === null) { setStatus(t('opening')); return }
        try {
          const pending = bridge.navigate(lease, url)
          if (pending && typeof pending.catch === 'function') pending.catch(error => setStatus(errorText(error, t('navigateFailed'))))
        } catch (error) { setStatus(errorText(error, t('navigateFailed'))); return }
        setAddress(url)
        setStatus('')
        setMenuOpen(false)
        try { globalThis.localStorage?.setItem?.(LAST_URL_KEY, url) } catch {}
        if (!fromHistory) {
          historyRef.current.splice(indexRef.current + 1)
          historyRef.current.push(url)
          if (historyRef.current.length > 100) historyRef.current.shift()
          indexRef.current = historyRef.current.length - 1
        }
        syncNav()
      }

      const back = () => {
        if (indexRef.current <= 0) return
        indexRef.current -= 1
        go(historyRef.current[indexRef.current], true)
      }

      const forward = () => {
        if (indexRef.current < 0 || indexRef.current >= historyRef.current.length - 1) return
        indexRef.current += 1
        go(historyRef.current[indexRef.current], true)
      }

      const reload = () => {
        const current = historyRef.current[indexRef.current]
        if (current !== undefined) go(current, true)
      }

      const saveBookmark = async () => {
        const url = normalize(historyRef.current[indexRef.current] ?? address)
        if (url === '') { setStatus(t('badUrl')); return }
        let title = url
        try { title = new URL(url).hostname.replace(/^www\./, '') } catch {}
        try {
          const state = await postAction({ action: 'add-bookmark', title, url })
          setBookmarks(Array.isArray(state?.bookmarks) ? state.bookmarks : [])
          setStatus(t('saved'))
        } catch (error) { setStatus(errorText(error, t('bookmarkFailed'))) }
      }

      const removeBookmark = async id => {
        try {
          const state = await postAction({ action: 'remove-bookmark', id })
          setBookmarks(Array.isArray(state?.bookmarks) ? state.bookmarks : [])
          setStatus(t('removed'))
        } catch (error) { setStatus(errorText(error, t('bookmarkFailed'))) }
      }

      useEffect(() => {
        let cancelled = false
        let bridge
        let lease
        let disposeBounds
        let unsubscribe

        const run = async () => {
          bridge = await waitFor(() => getMainViews(), PROBE_TIMEOUT_MS, () => cancelled)
          if (cancelled) return
          if (bridge === undefined) { setStatus(t('unavailable')); return }

          const sessionId = currentSessionId(ctx)
          if (sessionId === undefined) { setStatus(t('noSession')); return }

          // State and lease acquisition are independent: start both immediately.
          const statePromise = getState().catch(() => null)
          const reservation = await bridge.acquire(`session:${sessionId}`)
          lease = reservation && typeof reservation === 'object' ? reservation.lease : reservation
          if (typeof lease !== 'string' || lease === '') { setStatus(t('acquireFailed')); return }
          if (cancelled) { void bridge.release(lease).catch(() => {}); return }
          bridgeRef.current = bridge
          leaseRef.current = lease

          unsubscribe = bridge.onOpenRequested(lease, url => {
            if (!cancelled && typeof url === 'string') go(url)
          })

          // Place the native view before the first navigation so the first frame
          // is already full-size; this removes the old 150px top-strip flash.
          disposeBounds = installBounds(
            bridge, lease, viewportRef.current,
            error => { if (!cancelled) setStatus(errorText(error, t('boundsFailed'))) },
          )

          const state = await statePromise
          if (!cancelled && state) setBookmarks(Array.isArray(state.bookmarks) ? state.bookmarks : [])
          const homepage = normalize(state?.homepage) || DEFAULT_HOMEPAGE
          const remembered = normalize(globalThis.localStorage?.getItem?.(LAST_URL_KEY))
          const initial = remembered || homepage
          historyRef.current = [initial]
          indexRef.current = 0
          syncNav()
          go(initial, true)
        }

        void run().catch(error => { if (!cancelled) setStatus(errorText(error, t('acquireFailed'))) })

        return () => {
          cancelled = true
          disposeBounds?.()
          unsubscribe?.()
          const held = leaseRef.current
          bridgeRef.current = null
          leaseRef.current = null
          if (held !== null && bridge !== undefined) void bridge.release(held).catch(() => {})
        }
      }, [ctx, t])

      return h('div', {
        className: 'bh-root',
        style: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 },
      },
        h('div', {
          className: 'bh-toolbar', role: 'toolbar', 'aria-label': t('toolbar'),
          style: { display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', flex: '0 0 auto' },
        },
          h('button', { type: 'button', onClick: back, disabled: !canBack, 'aria-label': t('back') }, '‹'),
          h('button', { type: 'button', onClick: forward, disabled: !canForward, 'aria-label': t('forward') }, '›'),
          h('button', { type: 'button', onClick: reload, 'aria-label': t('reload') }, '⟳'),
          h('form', {
            onSubmit: event => { event.preventDefault(); go(address) },
            style: { display: 'flex', flex: '1 1 auto', minWidth: 0 },
          },
            h('input', {
              value: address,
              onChange: event => setAddress(event.target.value),
              'aria-label': t('address'), placeholder: t('address'), spellCheck: false,
              style: { flex: '1 1 auto', minWidth: 0 },
            }),
          ),
          h('button', {
            type: 'button', 'aria-label': t('bookmarks'), 'aria-expanded': menuOpen,
            onClick: () => setMenuOpen(open => !open),
          }, '☆'),
          menuOpen
            ? h('div', { role: 'menu', style: { position: 'absolute', right: 12, top: 44, zIndex: 20, padding: 8 } },
                h('button', { type: 'button', role: 'menuitem', onClick: saveBookmark }, t('save')),
                bookmarks.map(bookmark => h('div', { key: bookmark.id, style: { display: 'flex' } },
                  h('button', { type: 'button', role: 'menuitem', onClick: () => go(bookmark.url) }, bookmark.title || bookmark.url),
                  h('button', { type: 'button', 'aria-label': t('remove'), onClick: () => removeBookmark(bookmark.id) }, '×'),
                )),
              )
            : null,
        ),
        status !== '' ? h('div', { role: 'status', style: { padding: '4px 10px', opacity: 0.75 } }, status) : null,
        h('div', {
          ref: viewportRef, 'data-browser-hub-viewport': PANEL_ID, role: 'region', 'aria-label': t('page'),
          style: { flex: '1 1 auto', minHeight: 0, position: 'relative' },
        },
          leaseRef.current === null ? h('div', { style: { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.6 } }, t('opening')) : null,
        ),
      )
    }

    function Icon({ size = 18 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, 'aria-hidden': 'true' },
        h('circle', { cx: 12, cy: 12, r: 9 }),
        h('path', { d: 'M3 12h18M12 3c2.6 2.5 4 5.6 4 9s-1.4 6.5-4 9c-2.6-2.5-4-5.6-4-9s1.4-6.5 4-9z' }),
      )
    }

    return {
      inject: ['slots', 'locale', 'uiSession', 'sessions'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          zh: {
            meta: { title: '浏览器中心', description: '主区域的宿主浏览器视图。', detail: 'docs/DETAIL.md' },
            panel: '浏览器中心', toolbar: '浏览器工具栏', back: '后退', forward: '前进',
            reload: '刷新', address: '地址栏', bookmarks: '收藏', save: '保存当前网页',
            remove: '删除收藏', page: '网页区域', opening: '正在打开网页…',
            unavailable: '当前 DSH 未安装主浏览器视图补丁。', noSession: '请先进入一个会话。',
            acquireFailed: '浏览器视图获取失败', navigateFailed: '网页打开失败',
            boundsFailed: '浏览器位置同步失败', badUrl: '请输入 http(s) 网址',
            bookmarkFailed: '收藏操作失败', saved: '已保存收藏', removed: '已删除收藏',
          },
          en: {
            meta: { title: 'Browser hub', description: 'A host-owned browser view in the main area.', detail: 'docs/DETAIL.md' },
            panel: 'Browser hub', toolbar: 'Browser toolbar', back: 'Back', forward: 'Forward',
            reload: 'Reload', address: 'Address', bookmarks: 'Bookmarks', save: 'Save current page',
            remove: 'Remove bookmark', page: 'Web page area', opening: 'Opening web page…',
            unavailable: 'This DSH does not have the main browser view patch.', noSession: 'Open a session first.',
            acquireFailed: 'Could not acquire browser view', navigateFailed: 'Could not open web page',
            boundsFailed: 'Could not sync browser bounds', badUrl: 'Enter an http(s) URL',
            bookmarkFailed: 'Bookmark operation failed', saved: 'Bookmark saved', removed: 'Bookmark removed',
          },
        }), 'browser-hub: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS }, props => h(Panel, { ...props, ctx, t })))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 8, label: () => t('panel'), locale: NS }, Icon))
      },
    }
  },
})
