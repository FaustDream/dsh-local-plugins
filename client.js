window.__ModuleLoader__.load({
  id: 'dsh-browser-hub',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useRef, useState } = React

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
      .bh-panel { box-sizing: border-box; width: 100%; height: 100%; overflow: auto; padding: 20px 22px 40px; color: var(--dsw-alias-label-primary, #e6e9ef); background: var(--dsw-alias-bg-body, transparent); font-family: inherit; }
      .bh-panel * { box-sizing: border-box; }
      .bh-head { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; flex-wrap: wrap; }
      .bh-title { margin: 0; font-size: 19px; font-weight: 650; letter-spacing: .01em; }
      .bh-sub { margin: 4px 0 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary, #98a2b3); }
      .bh-spacer { flex: 1 1 auto; }
      .bh-btn { appearance: none; border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,.12)); border-radius: 8px; background: var(--dsw-alias-bg-elevated, rgba(255,255,255,.04)); color: inherit; font: inherit; font-size: 13px; padding: 7px 12px; cursor: pointer; transition: background .12s ease, border-color .12s ease; }
      .bh-btn:hover { background: var(--dsw-alias-bg-hover, rgba(255,255,255,.08)); }
      .bh-btn:focus-visible { outline: 2px solid var(--dsw-alias-border-accent, #5b8cff); outline-offset: 2px; }
      .bh-btn:disabled { opacity: .5; cursor: not-allowed; }
      .bh-primary { background: var(--dsw-alias-bg-accent, #3b6fe0); border-color: var(--dsw-alias-bg-accent, #3b6fe0); color: var(--dsw-alias-label-on-accent, #fff); }
      .bh-primary:hover { background: var(--dsw-alias-bg-accent-hover, #4c7ee8); }
      .bh-section { margin-top: 18px; }
      .bh-section-title { margin: 0 0 10px; font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-secondary, #98a2b3); }
      .bh-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
      .bh-tab { display: inline-flex; align-items: center; gap: 7px; padding: 7px 12px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,.12)); background: transparent; color: inherit; font: inherit; font-size: 13px; cursor: pointer; }
      .bh-tab[aria-selected="true"] { background: var(--dsw-alias-bg-selected, rgba(91,140,255,.16)); border-color: var(--dsw-alias-border-accent, #5b8cff); }
      .bh-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-label-tertiary, #667085); }
      .bh-dot.on { background: #22c55e; box-shadow: 0 0 0 3px rgba(34,197,94,.18); }
      .bh-bar { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
      .bh-input { flex: 1 1 320px; min-width: 0; padding: 9px 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,.12)); background: var(--dsw-alias-bg-input, rgba(0,0,0,.18)); color: inherit; font: inherit; font-size: 13px; }
      .bh-input:focus-visible { outline: 2px solid var(--dsw-alias-border-accent, #5b8cff); outline-offset: 1px; }
      .bh-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
      .bh-card { position: relative; display: flex; flex-direction: column; gap: 5px; padding: 13px 14px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,.1)); background: var(--dsw-alias-bg-elevated, rgba(255,255,255,.035)); }
      .bh-card-main { appearance: none; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; padding: 0; cursor: pointer; }
      .bh-card-main:focus-visible { outline: 2px solid var(--dsw-alias-border-accent, #5b8cff); outline-offset: 3px; border-radius: 3px; }
      .bh-card-title { font-size: 14px; font-weight: 600; }
      .bh-card-url { font-size: 11.5px; color: var(--dsw-alias-label-secondary, #98a2b3); word-break: break-all; }
      .bh-card-account { font-size: 11px; color: var(--dsw-alias-label-tertiary, #667085); }
      .bh-del { position: absolute; top: 8px; right: 8px; appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-tertiary, #667085); cursor: pointer; font-size: 16px; line-height: 1; padding: 3px 6px; border-radius: 6px; }
      .bh-del:hover { color: #f87171; background: var(--dsw-alias-bg-hover, rgba(255,255,255,.08)); }
      .bh-empty { padding: 22px; text-align: center; font-size: 13px; color: var(--dsw-alias-label-secondary, #98a2b3); border: 1px dashed var(--dsw-alias-border-subtle, rgba(255,255,255,.14)); border-radius: 10px; }
      .bh-note { margin-top: 18px; padding: 11px 13px; border-radius: 8px; border-left: 3px solid var(--dsw-alias-border-accent, #5b8cff); background: var(--dsw-alias-bg-subtle, rgba(255,255,255,.03)); font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-secondary, #98a2b3); }
      .bh-err { color: #f87171; font-size: 12px; margin-top: 8px; }
      .bh-form { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
      @media (prefers-reduced-motion: reduce) { .bh-btn { transition: none; } }
    `

    function Panel({ t, ctx }) {
      const [state, setState] = useState(null)
      const [error, setError] = useState('')
      const [busy, setBusy] = useState(false)
      const [url, setUrl] = useState('')
      const [title, setTitle] = useState('')
      const mounted = useRef(true)

      useEffect(() => () => { mounted.current = false }, [])

      const refresh = async () => {
        try {
          const next = await getState()
          if (mounted.current) { setState(next); setError('') }
        } catch (e) {
          if (mounted.current) setError(String(e?.message ?? e))
        }
      }

      useEffect(() => { void refresh() }, [])

      const run = async (payload, after) => {
        setBusy(true)
        setError('')
        try {
          const result = await act(payload)
          if (result?.state && mounted.current) setState(result.state)
          if (after) after()
          await refresh()
        } catch (e) {
          if (mounted.current) setError(String(e?.message ?? e))
        } finally {
          if (mounted.current) setBusy(false)
        }
      }

      const profiles = state?.profiles ?? []
      const bookmarks = state?.bookmarks ?? []
      const activeId = state?.activeProfileId ?? profiles[0]?.id ?? ''
      const activeProfile = profiles.find(p => p.id === activeId)
      const accountLabel = useMemo(() => {
        const map = {}
        for (const p of profiles) map[p.id] = p.name
        return map
      }, [profiles])

      const openUrl = (target) => {
        if (!/^https?:\/\//i.test(target)) {
          setError(t('invalidUrl'))
          return
        }
        void run({ action: 'open', url: target, profileId: activeId }, () => setUrl(''))
      }

      const openInRight = (target) => {
        if (!/^https?:\/\//i.test(target)) {
          setError(t('invalidUrl'))
          return
        }
        const sidebar = typeof ctx.get === 'function' ? ctx.get('sidebarRight') : ctx.sidebarRight
        if (typeof sidebar?.openTab !== 'function') {
          setError(t('rightUnavailable'))
          return
        }
        try {
          sidebar.openTab('browser', { params: { url: target } })
          setError('')
        } catch (e) {
          setError(String(e?.message ?? e))
        }
      }

      return h('div', { className: 'bh-panel' },
        h('style', null, styles),
        h('div', { className: 'bh-head' },
          h('div', null,
            h('h1', { className: 'bh-title' }, t('title')),
            h('p', { className: 'bh-sub' }, t('subtitle')),
          ),
          h('span', { className: 'bh-spacer' }),
          h('button', {
            type: 'button', className: 'bh-btn', onClick: () => void refresh(), disabled: busy,
            'aria-label': t('refresh'),
          }, t('refresh')),
        ),

        error !== '' ? h('p', { className: 'bh-err', role: 'alert' }, error) : null,

        h('section', { className: 'bh-section' },
          h('h2', { className: 'bh-section-title' }, t('accounts')),
          h('div', { className: 'bh-tabs', role: 'tablist', 'aria-label': t('accounts') },
            profiles.map(profile => h('button', {
              key: profile.id,
              type: 'button',
              className: 'bh-tab',
              role: 'tab',
              'aria-selected': profile.id === activeId ? 'true' : 'false',
              onClick: () => void run({ action: 'activate', profileId: profile.id }),
              disabled: busy,
            },
              h('span', { className: `bh-dot ${profile.running ? 'on' : ''}` }),
              profile.name,
            )),
            h('button', {
              type: 'button', className: 'bh-btn', disabled: busy,
              onClick: () => void run({ action: 'add-profile' }),
              'aria-label': t('addAccount'),
            }, `+ ${t('addAccount')}`),
          ),
          h('form', {
            className: 'bh-bar',
            onSubmit: (event) => { event.preventDefault(); openUrl(url) },
          },
            h('input', {
              className: 'bh-input', type: 'url', inputMode: 'url',
              placeholder: t('urlPlaceholder'), 'aria-label': t('urlPlaceholder'),
              value: url, onChange: (event) => setUrl(event.target.value),
            }),
            h('button', {
              type: 'submit', className: 'bh-btn bh-primary', disabled: busy || profiles.length === 0,
            }, t('open')),
            h('button', {
              type: 'button', className: 'bh-btn', disabled: busy,
              onClick: () => openInRight(url),
            }, t('openRight')),
          ),
          activeProfile ? h('p', { className: 'bh-card-account' },
            `${t('activeProfile')}: ${activeProfile.name} · ${t('profileDir')}: ${activeProfile.userDataDir}`,
          ) : null,
        ),

        h('section', { className: 'bh-section' },
          h('h2', { className: 'bh-section-title' }, t('bookmarks')),
          bookmarks.length === 0
            ? h('div', { className: 'bh-empty' }, t('noBookmarks'))
            : h('div', { className: 'bh-grid' }, bookmarks.map(bm => h('div', { className: 'bh-card', key: bm.id },
              h('button', {
                type: 'button', className: 'bh-del', 'aria-label': `${t('remove')} ${bm.title}`,
                onClick: () => void run({ action: 'remove-bookmark', id: bm.id }), disabled: busy,
              }, '×'),
              h('button', {
                type: 'button', className: 'bh-card-main',
                onClick: () => openUrl(bm.url), disabled: busy,
              },
                h('span', { className: 'bh-card-title' }, bm.title),
                h('span', { className: 'bh-card-url' }, bm.url),
              ),
              h('span', { className: 'bh-card-account' }, accountLabel[bm.profileId] ?? bm.profileId),
            ))),
          h('form', {
            className: 'bh-form',
            onSubmit: (event) => {
              event.preventDefault()
              if (title.trim() === '' || !/^https?:\/\//i.test(url)) { setError(t('invalidUrl')); return }
              void run({ action: 'add-bookmark', title: title.trim(), url, profileId: activeId }, () => {
                setTitle(''); setUrl('')
              })
            },
          },
            h('input', {
              className: 'bh-input', style: { flex: '1 1 140px' }, type: 'text',
              placeholder: t('bookmarkTitle'), 'aria-label': t('bookmarkTitle'),
              value: title, onChange: (event) => setTitle(event.target.value),
            }),
            h('input', {
              className: 'bh-input', style: { flex: '2 1 260px' }, type: 'url',
              placeholder: t('urlPlaceholder'), 'aria-label': t('urlPlaceholder'),
              value: url, onChange: (event) => setUrl(event.target.value),
            }),
            h('button', { type: 'submit', className: 'bh-btn', disabled: busy }, t('addBookmark')),
          ),
        ),

        h('div', { className: 'bh-note' }, t('note')),
      )
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          zh: {
            meta: {
              title: '浏览器中心',
              description: '左侧栏浏览器中心：内置书签、按账号隔离的持久化浏览器环境，可登录 Google 并保持登录态。',
              detail: 'docs/DETAIL.md',
            },
            panel: '浏览器中心',
            title: '浏览器中心',
            subtitle: '书签与账号环境都保存在本机；每个账号有独立的 Chrome 用户目录，登录态不会丢失。',
            accounts: '账号环境',
            addAccount: '新建账号',
            activeProfile: '当前账号',
            profileDir: '用户目录',
            refresh: '刷新',
            open: '打开网址',
            openRight: '在右侧栏打开',
            rightUnavailable: '当前会话没有可用的右侧栏浏览器（需要安装浏览器插件）。',
            urlPlaceholder: 'https://example.com',
            bookmarks: '常用网站',
            noBookmarks: '还没有书签。在下方添加一个，或让助手添加。',
            bookmarkTitle: '书签名称',
            addBookmark: '添加书签',
            remove: '删除',
            invalidUrl: '请输入以 http:// 或 https:// 开头的网址',
            note: '网页在独立的 Chrome/Edge 窗口打开，不会占用你日常浏览器的登录与缓存。关闭窗口不会清除该账号的登录态；在上方切换账号即可使用另一套环境。',
          },
          en: {
            meta: {
              title: 'Browser hub',
              description: 'Left-nav browser hub with bookmarks and isolated persistent browser environments per account, including Google sign-in.',
              detail: 'docs/DETAIL.md',
            },
            panel: 'Browser hub',
            title: 'Browser hub',
            subtitle: 'Bookmarks and accounts stay on this machine. Each account owns a separate Chrome profile, so sign-in persists.',
            accounts: 'Accounts',
            addAccount: 'New account',
            activeProfile: 'Active account',
            profileDir: 'Profile directory',
            refresh: 'Refresh',
            open: 'Open URL',
            openRight: 'Open in right bar',
            rightUnavailable: 'No right-sidebar browser is available in this session (a browser plugin is required).',
            urlPlaceholder: 'https://example.com',
            bookmarks: 'Saved sites',
            noBookmarks: 'No bookmarks yet. Add one below or ask the assistant.',
            bookmarkTitle: 'Bookmark title',
            addBookmark: 'Add bookmark',
            remove: 'Remove',
            invalidUrl: 'Enter a URL starting with http:// or https://',
            note: 'Pages open in a separate Chrome/Edge window and never touch your everyday browser profile. Closing the window keeps each account’s sign-in; switch accounts above for another environment.',
          },
        }), 'browser-hub: dictionaries')

        const t = ctx.locale.bind(NS)

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, (props) => h(Panel, { ...props, t, ctx })))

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
