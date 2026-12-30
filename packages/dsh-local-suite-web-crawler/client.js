// dsh-local-suite-web-crawler — client half (web-crawler).
window.__ModuleLoader__.load({
  id: 'dsh-local-suite-web-crawler',
  factory(require) {
    const { suite, suiteReact, SuiteSwitch, getSuiteSwitch, subscribeSuiteSwitches } = require('dsh-local-suite-hub')

    // ---- feature: web-crawler ----
    function make_web_crawler(require, suite) {
    const React = suiteReact
    const h = React.createElement
    const { useState, useEffect, useMemo, useCallback } = React
    const NS = 'dsh-web-crawler'

    const dict = {
      zh: {
        tabTitle: '收藏',
        bookmarks: 'X',
        zhihu: '知乎',
        heybox: '小黑盒',
        github: 'GitHub 点星',
        refresh: '刷新',
        sync: '同步',
        incremental: '增量',
        closeBg: '关闭后台',
        bgClosed: '后台浏览器已关闭，下次抓取会在后台自动启动。',
        login: '登录 X',
        loginZhihu: '登录知乎',
        loginHeybox: '登录小黑盒',
        loginGithub: '登录 GitHub',
        unstar: '取消点星',
        unstarDone: '已取消点星',
        search: '搜索已保存内容…',
        openPost: '在新标签打开原链接',
        viewOnX: '查看原链接',
        image: '图片',
        empty: '还没有收藏内容，点「刷新」抓取一次即可（登录态已保存，无需重复登录）。',
        emptyNeedLogin: '还没有收藏内容，请先点「{login}」在弹出的独立 Edge 窗口登录，再点「刷新」抓取。',
        loadMore: '加载更多',
        loading: '正在读取…',
        crawling: '正在抓取当前站点的收藏与图片…',
        loggingIn: '请在弹出的独立 Edge 窗口里登录 {site}（不是日常 Chrome），登录后自动继续…',
        counts: '条已保存',
        totalSuffix: '共',
        loggedIn: '已登录',
        needLogin: '未登录',
        close: '关闭',
        sidebarGuide: 'X、知乎、小黑盒与 GitHub 收藏',
        addedNotice: '抓取完成：新增 {added} 条，新图片 {images} 张，当前共 {total} 条',
        syncNotice: '同步完成：新增 {added} 条，移除 {removed} 条，更新 {updated} 条，新图片 {images} 张，当前共 {total} 条（远端 {remote} 条）',
        skipPruneNotice: '已同步远端数据：本地仍保留 {total} 条（远端本次读到 {remote} 条；因单次删除数量过大，为保护本地库未自动移除 {skipped} 条）',
        syncHint: ' · 远端 {remote} 条，点「同步」对齐',
        loginNeeded: '{site} 登录态已失效，请点「登录」续期一次。',
        errorPrefix: '操作失败：',
        settingsTitle: '入口显示',
        settingsFooterLabel: '在左侧栏底部显示「收藏」按钮',
        settingsFooterHint: '关闭后，右侧栏「收藏」页签与全局收藏面板不受影响，随时可以重新打开。',
      },
      en: {
        tabTitle: 'Saved',
        bookmarks: 'X',
        zhihu: 'Zhihu',
        heybox: 'Heybox',
        github: 'GitHub Stars',
        refresh: 'Refresh',
        sync: 'Sync',
        incremental: 'Incremental',
        closeBg: 'Close background',
        bgClosed: 'Background browser closed. It starts hidden on the next fetch.',
        login: 'Sign in',
        loginZhihu: 'Sign in to Zhihu',
        loginHeybox: 'Sign in to Heybox',
        loginGithub: 'Sign in to GitHub',
        unstar: 'Remove star',
        unstarDone: 'Star removed',
        search: 'Search saved items...',
        openPost: 'Open original link in a new tab',
        viewOnX: 'View original',
        image: 'Image',
        empty: 'No saved items yet. Click Refresh to fetch once (your sign-in is remembered).',
        emptyNeedLogin: 'No saved items yet. Click "{login}" to sign in, then click Refresh.',
        loadMore: 'Load more',
        loading: 'Loading...',
        crawling: 'Fetching saved items and images for this site...',
        loggingIn: 'Sign in to {site} in the separate Edge window that opened (not your daily Chrome)...',
        counts: 'saved posts',
        totalSuffix: 'total',
        loggedIn: 'Signed in',
        needLogin: 'Not signed in',
        close: 'Close',
        sidebarGuide: 'Saved posts from X, Zhihu, Heybox and GitHub',
        addedNotice: 'Done: +{added} items, +{images} images, {total} total',
        syncNotice: 'Synced: +{added}, -{removed}, ~{updated}, +{images} images, {total} total (remote {remote})',
        syncHint: ' · remote {remote}, click Sync to align',
        loginNeeded: '{site} sign-in expired. Click Sign in to renew once.',
        errorPrefix: 'Error: ',
        settingsTitle: 'Entries',
        settingsFooterLabel: 'Show the "Saved" button at the bottom of the left sidebar',
        settingsFooterHint: 'When off, the rightbar Saved tab and the global bookmarks panel keep working.',
      },
    }

    // Glass themes (e.g. wallpaper-engine glass mode) set --dsw-alias-bg-base to transparent and
    // make bg-layer-* translucent, so the panel paints its own opaque surface variables.
    const CSS = [
      '.wc-root{--wc-bg:#ffffff;--wc-surface:#f3f4f6;--wc-surface-hover:#e6e8ec;display:flex;flex-direction:column;width:100%;height:100%;min-height:0;background:var(--wc-bg);color:var(--dsw-alias-label-primary);font-size:13px;box-sizing:border-box}',
      '.wc-root *{box-sizing:border-box}',
      '.wc-head{position:sticky;top:0;z-index:2;background:var(--wc-bg);border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.wc-titleRow{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:8px 14px 8px}',
      '.wc-title{font-size:15px;font-weight:600;letter-spacing:-.01em}',
      '.wc-sub{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:2px}',
      '.wc-actions{display:flex;align-items:center;flex-wrap:wrap;gap:6px;flex-shrink:0}',
      '.wc-btn{border:1px solid var(--dsw-alias-border-l2);background:var(--wc-surface);color:var(--dsw-alias-label-primary);border-radius:9999px;padding:5px 11px;font-size:12px;font-weight:400;cursor:pointer;font-family:inherit;white-space:nowrap}',
      '.wc-btn:not(.wc-btnPrimary):hover:not(:disabled){background:var(--wc-surface-hover)}',
      '.wc-btn:disabled{opacity:.55;cursor:default}',
      '.wc-btnPrimary{background:#1d4ed8;border-color:#1d4ed8;color:#ffffff}',
      '.wc-btnPrimary:hover:not(:disabled){background:#1d4ed8;border-color:#1d4ed8;color:#ffffff}',
      '.wc-btnPrimary:active:not(:disabled){background:#1e40af;border-color:#1e40af;color:#ffffff}',
      '.wc-tabs{display:flex;gap:0;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--dsw-alias-border-l1);margin-top:0;padding:0 4px}',
      '.wc-tabs::-webkit-scrollbar{display:none}',
      '.wc-tab{flex:0 0 auto;position:relative;display:flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap;border:0;background:transparent;color:var(--dsw-alias-label-secondary);padding:10px 8px;font-size:12px;font-weight:400;cursor:pointer;font-family:inherit}',
      '.wc-tab:hover{background:var(--wc-surface-hover)}',
      '.wc-tabActive{color:var(--dsw-alias-label-primary);font-weight:600}',
      '.wc-tabActive:after{content:"";position:absolute;left:50%;transform:translateX(-50%);bottom:0;width:56px;height:3px;border-radius:3px;background:var(--dsw-alias-label-primary)}',
      '.wc-dot{width:6px;height:6px;border-radius:50%;display:inline-block;flex-shrink:0}',
      '.wc-dotOn{background:#16a34a}',
      '.wc-dotOff{background:#dc2626}',
      '.wc-dotUnknown{background:var(--dsw-alias-border-l2)}',
      '.wc-searchRow{padding:8px 12px;border-top:1px solid var(--dsw-alias-border-l1)}',
      '.wc-search{width:100%;border:1px solid var(--dsw-alias-border-l1);background:var(--wc-surface);color:var(--dsw-alias-label-primary);border-radius:9999px;padding:7px 12px;font-size:12px;font-family:inherit;outline:none}',
      '.wc-search::placeholder{color:var(--dsw-alias-label-secondary);opacity:1}',
      '.wc-search:focus{border-color:var(--dsw-alias-label-primary)}',
      '.wc-bar{height:3px;background:var(--wc-surface);overflow:hidden;position:relative}',
      '.wc-barFill{position:absolute;left:-35%;width:35%;height:100%;background:var(--dsw-alias-label-primary);border-radius:3px;animation:wcSlide 1.2s ease-in-out infinite}',
      '@keyframes wcSlide{0%{left:-35%}100%{left:100%}}',
      '.wc-notice{padding:7px 12px;background:var(--wc-surface);color:var(--dsw-alias-label-secondary);font-size:11px;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.wc-syncHint{color:#b45309;font-size:11px}',
      '.wc-error{padding:9px 12px;color:var(--dsw-alias-state-error-primary,#dc2626);background:var(--wc-surface);font-size:12px;display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.wc-feed{flex:1;overflow-y:auto;min-height:0}',
      '.wc-post{padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);transition:background .12s}',
      '.wc-post:hover{background:var(--wc-surface)}',
      '.wc-row{display:flex;gap:10px;align-items:flex-start}',
      '.wc-avatar{flex:0 0 32px;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:13px;background:var(--wc-surface);border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);user-select:none}',
      '.wc-main{flex:1;min-width:0}',
      '.wc-meta{display:flex;align-items:center;gap:5px;flex-wrap:wrap;line-height:1.3}',
      '.wc-name{font-weight:600;color:var(--dsw-alias-label-primary);font-size:13px}',
      '.wc-handle,.wc-dot,.wc-time{color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.wc-ext{margin-left:auto;color:var(--dsw-alias-label-secondary);text-decoration:none;font-size:14px;padding:0 2px}',
      '.wc-ext:hover{color:var(--dsw-alias-brand-primary)}',
      '.wc-text{margin-top:5px;white-space:pre-wrap;word-break:break-word;line-height:1.55;font-size:13px;color:var(--dsw-alias-label-primary)}',
      '.wc-images{margin-top:9px;display:grid;gap:3px;border-radius:12px;overflow:hidden;border:1px solid var(--dsw-alias-border-l1)}',
      '.wc-img1{grid-template-columns:1fr}',
      '.wc-img2{grid-template-columns:1fr 1fr}',
      '.wc-img3{grid-template-columns:repeat(3,1fr)}',
      '.wc-imgbox{display:block;background:var(--wc-surface);overflow:hidden}',
      '.wc-imgbox img{display:block;width:100%;height:auto;max-height:420px;object-fit:cover}',
      '.wc-img1 .wc-imgbox img{max-height:520px;object-fit:contain;background:var(--wc-surface)}',
      '.wc-foot{margin-top:8px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--dsw-alias-label-secondary)}',
      '.wc-link{color:var(--dsw-alias-brand-primary);text-decoration:none;font-weight:600}',
      '.wc-link:hover{text-decoration:underline}',
      '.wc-empty{padding:32px 20px;text-align:center;color:var(--dsw-alias-label-secondary);line-height:1.7}',
      '.wc-more{display:block;width:calc(100% - 28px);margin:12px 14px 20px}',
      '.wc-launcher{display:inline-flex;align-items:center;justify-content:center;min-height:24px;padding:2px 9px;margin-left:auto;border:0;border-radius:5px;background:var(--dsw-alias-border-l1)!important;color:var(--dsw-alias-label-primary);cursor:pointer;font-size:12px;font-weight:400;font-family:inherit;white-space:nowrap}',
      '.wc-launcher:hover{background:var(--dsw-alias-border-l2)!important}',
      'body[data-ds-dark-theme] .wc-root{--wc-bg:#161a23;--wc-surface:#202632;--wc-surface-hover:#2a3242}',
      'body[data-ds-dark-theme] .wc-btnPrimary{background:#e8eaef;border-color:#e8eaef;color:#1f2328}',
      'body[data-ds-dark-theme] .wc-btnPrimary:hover:not(:disabled){background:#f3f4f6;border-color:#f3f4f6;color:#1f2328}',
      'body[data-ds-dark-theme] .wc-btnPrimary:active:not(:disabled){background:#d5d8df;border-color:#d5d8df;color:#1f2328}',
      'body[data-ds-dark-theme] .wc-syncHint{color:#f59e0b}',
      'body[data-ds-dark-theme] .wc-dotOff{background:#ef4444}',
      '.wc-setWrap{padding:8px 16px 16px}',
      '.wc-setTitle{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary);margin:8px 0 0}',
      '.wc-setRow{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-top:8px}',
      '.wc-setLabel{font-size:13px;font-weight:400;color:var(--dsw-alias-label-primary)}',
      '.wc-setHint{font-size:12px;font-weight:400;color:var(--dsw-alias-label-secondary);line-height:1.6;margin-top:4px;max-width:320px}',
      '.wc-switch{position:relative;flex:none;width:44px;height:24px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2);background:var(--wc-surface);cursor:pointer;padding:0;transition:background .18s ease,border-color .18s ease}',
      '.wc-switch .wc-switchKnob{position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:8px;background:var(--dsw-alias-label-secondary);transition:transform .18s ease,background .18s ease}',
      '.wc-switch.on{background:#1d4ed8;border-color:#1d4ed8}',
      '.wc-switch.on .wc-switchKnob{transform:translateX(20px);background:#ffffff}',
      '.wc-switch:disabled{opacity:.6;cursor:default}',
    ].join('')

    const SIDEBAR_ID = 'dsh-web-crawler/bookmarks'
    const SIDEBAR_KIND = 'dsh-web-crawler'

    // Native rightbar tab state; the footer launcher switches back to the session view when needed.
    let rightbarCtrl = null
    let shellLayout = null
    const panelListeners = new Set()
    const subscribePanel = (fn) => { panelListeners.add(fn); return () => panelListeners.delete(fn) }
    const notifyPanel = () => { for (const fn of [...panelListeners]) fn() }
    const isRightbarActive = () => {
      if (!rightbarCtrl) return false
      try { return Boolean(rightbarCtrl.isExpanded?.() && rightbarCtrl.active?.()?.kind === SIDEBAR_KIND) }
      catch { return false }
    }
    const getPanelOpen = isRightbarActive
    const openRightbarTab = (attempt = 0) => {
      if (!rightbarCtrl) return
      try {
        if (rightbarCtrl.mounted?.getSnapshot?.() === undefined) {
          // Global pages (plugin market, skills...) have no session rightbar mounted: return to conversation first.
          shellLayout?.selectPanel?.(null)
          if (attempt < 3) setTimeout(() => openRightbarTab(attempt + 1), 120)
          return
        }
        // Resolve the live session target dynamically: cached controller.openTab() uses
        // mounted.getSnapshot() and can act on a stale session after a session switch.
        const target = rightbarCtrl.commandTarget?.(null)
        if (target && rightbarCtrl.openTabFromTarget) rightbarCtrl.openTabFromTarget(SIDEBAR_KIND, target)
        else rightbarCtrl.openTab(SIDEBAR_KIND)
        notifyPanel()
      } catch {
        if (attempt < 3) setTimeout(() => openRightbarTab(attempt + 1), 150)
      }
    }
    const setPanelOpen = (v) => {
      if (v) openRightbarTab()
      else if (isRightbarActive()) {
        try { rightbarCtrl.toggleExpanded?.() } catch { /* ignore */ }
        notifyPanel()
      }
    }
    const togglePanel = () => setPanelOpen(!isRightbarActive())

    // UI preferences (footer launcher visibility), persisted by the host half via the action route.
    const uiListeners = new Set()
    let uiSettings = { showFooter: true }
    const subscribeUi = (fn) => { uiListeners.add(fn); return () => uiListeners.delete(fn) }
    const getFooterShown = () => uiSettings.showFooter
    const emitUi = () => { for (const fn of [...uiListeners]) { try { fn() } catch { /* ignore */ } } }
    const setFooterShown = (v) => { uiSettings.showFooter = v; emitUi() }
    const saveFooterShown = (v) => {
      setFooterShown(v)
      try {
        api('/api/web-crawler/action', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'configureUi', showFooter: v }),
        }).then(d => { if (d && typeof d.showFooter === 'boolean') setFooterShown(d.showFooter) }).catch(() => {})
      } catch { /* ignore */ }
    }
    const loadUiSettings = () => {
      try {
        api('/api/web-crawler/action', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'getUi' }),
        }).then(d => { if (d && typeof d.showFooter === 'boolean') setFooterShown(d.showFooter) }).catch(() => {})
      } catch { /* ignore */ }
    }

    class SlotErrorProbe extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }
      static getDerivedStateFromError(error) { return { error } }
      componentDidCatch(error) {
        console.error('[dsh-web-crawler] panel render error:', error)
      }
      render() {
        if (this.state.error) {
          return h('div', { className: 'wc-error', style: { margin: 12 } },
            '面板渲染出错：' + String(this.state.error.message || this.state.error),
            h('button', {
              type: 'button', className: 'wc-btn', style: { marginLeft: 8 },
              onClick: () => this.setState({ error: null }),
            }, '重试')
          )
        }
        return this.props.children
      }
    }

    function GuideIcon({ size = 22 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true',
      }, h('path', { d: 'M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5v16l-6-4-6 4z' }))
    }

    async function api(p, options) {
      const res = await fetch(p, options)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.message || data.error || ('HTTP ' + res.status))
      return data
    }

    function imageUrl(file) {
      return '/api/web-crawler/image?file=' + encodeURIComponent(file)
    }

    function PostCard({ item, t, onUnstar }) {
      const files = item.imageFiles || []
      const imgs = item.images || []
      const gridClass = files.length === 1 ? 'wc-img1' : files.length <= 4 ? 'wc-img2' : 'wc-img3'
      const initial = (item.displayName || item.handle || '?').slice(0, 1).toUpperCase()
      return h('article', { className: 'wc-post' },
        h('div', { className: 'wc-row' },
          h('div', { className: 'wc-avatar', 'aria-hidden': 'true' }, initial),
          h('div', { className: 'wc-main' },
            h('div', { className: 'wc-meta' },
              h('span', { className: 'wc-name' }, item.displayName || item.handle),
              h('span', { className: 'wc-handle' }, '@' + (item.handle || '')),
              h('span', null, '·'),
              h('time', { className: 'wc-time', dateTime: item.datetime || '' }, item.datetime || item.timeText || ''),
              h('a', { className: 'wc-ext', href: item.url, target: '_blank', rel: 'noopener noreferrer', title: t('openPost') }, '↗')
            ),
            item.text ? h('div', { className: 'wc-text' }, item.text) : null,
            files.length ? h('div', { className: 'wc-images ' + gridClass },
              files.map((f, i) => h('a', {
                key: f, className: 'wc-imgbox',
                href: imgs[i] || imageUrl(f), target: '_blank', rel: 'noopener noreferrer',
              }, h('img', { src: imageUrl(f), alt: (item.text || t('image')).slice(0, 60), loading: 'lazy' })))
            ) : null,
            h('div', { className: 'wc-foot' },
              h('span', { className: 'wc-metrics' }, item.metrics || ''),
              h('div', { className: 'wc-actions' },
                item.fullName && onUnstar ? h('button', {
                  type: 'button', className: 'wc-btn', onClick: () => onUnstar(item),
                }, t('unstar')) : null,
                h('a', { className: 'wc-link', href: item.url, target: '_blank', rel: 'noopener noreferrer' }, t('viewOnX'))
              )
            )
          )
        )
      )
    }

    function BookmarksPanel({ ctx, t }) {
      const [tab, setTab] = useState('bookmarks')
      const [items, setItems] = useState([])
      const [counts, setCounts] = useState({})
      const [remoteCounts, setRemoteCounts] = useState({})
      const [siteStates, setSiteStates] = useState({})
      const [loggedIn, setLoggedIn] = useState(null)
      const [query, setQuery] = useState('')
      const [visible, setVisible] = useState(40)
      const [loading, setLoading] = useState(true)
      const [busy, setBusy] = useState(false)
      const [progress, setProgress] = useState('')
      const [notice, setNotice] = useState('')
      const [error, setError] = useState('')

      const load = useCallback(async (which) => {
        setLoading(true)
        setError('')
        try {
          const data = await api('/api/web-crawler/items?tab=' + encodeURIComponent(which))
          setItems(data.items || [])
          setCounts(data.counts || {})
          setRemoteCounts(data.remoteCounts || {})
          setSiteStates(data.siteLoggedIn || {})
          const siteKey = which === 'bookmarks' ? 'x' : which
          setLoggedIn(data.siteLoggedIn?.[siteKey] ?? data.loggedIn)
        } catch (e) {
          setError(e.message)
        } finally {
          setLoading(false)
        }
      }, [])

      useEffect(() => { load(tab) }, [tab, load])

      const runAction = async (body, progressText) => {
        if (busy) return
        setBusy(true)
        setProgress(progressText)
        setError('')
        setNotice('')
        try {
          const res = await api('/api/web-crawler/action', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          })
          if (res.ok === false) {
            if (res.code === 'LOGIN_REQUIRED') setError(t('loginNeeded').replace('{site}', siteLabel()))
            else setError(res.message || t('errorPrefix') + (res.code || ''))
          } else if (res.action === 'login') {
            setNotice(res.message || '')
          } else if (res.action === 'close_browser') {
            setNotice(t('bgClosed'))
          } else {
            const imagesText = (res.downloadedImages ?? 0) + (res.failedImages ? ' (' + res.failedImages + ' failed)' : '')
            if (res.skippedPrune) {
              setNotice(t('skipPruneNotice').replace('{total}', res.totalInStore ?? 0).replace('{remote}', res.remoteCount ?? 0).replace('{skipped}', res.skippedPrune))
            } else if (res.reconciled || (res.remoteCount !== null && res.remoteCount !== undefined)) {
              setNotice(t('syncNotice')
                .replace('{added}', res.added ?? 0)
                .replace('{removed}', res.removed ?? 0)
                .replace('{updated}', res.updated ?? 0)
                .replace('{images}', imagesText)
                .replace('{total}', res.totalInStore ?? 0)
                .replace('{remote}', res.remoteCount ?? res.totalInStore ?? 0))
            } else {
              setNotice(t('addedNotice').replace('{added}', res.added ?? 0).replace('{images}', imagesText).replace('{total}', res.totalInStore ?? 0))
            }
          }
          await load(tab)
        } catch (e) {
          setError(e.message)
        } finally {
          setBusy(false)
          setProgress('')
        }
      }

      const filtered = useMemo(() => {
        const q = query.trim().toLowerCase()
        if (!q) return items
        return items.filter(it => [it.text, it.displayName, it.handle, it.datetime].some(v => String(v || '').toLowerCase().includes(q)))
      }, [items, query])

      const shown = filtered.slice(0, visible)
      const siteKey = tab === 'bookmarks' ? 'x' : tab
      const siteLabel = () => t(siteKey === 'x' ? 'bookmarks' : siteKey)
      const remoteCount = Number(remoteCounts[tab]?.count)
      const localCount = counts[tab] || 0
      const outOfSync = Number.isFinite(remoteCount) && remoteCount !== localCount
      const loginButtonText = () => siteKey === 'zhihu' ? t('loginZhihu') : siteKey === 'heybox' ? t('loginHeybox') : siteKey === 'github' ? t('loginGithub') : t('login')
      const doLogin = () => runAction({ action: 'login', site: siteKey }, t('loggingIn').replace('{site}', siteLabel()))
      const doUnstar = async (item) => {
        if (busy) return
        setBusy(true); setError(''); setNotice('')
        try {
          const res = await api('/api/web-crawler/action', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'unstar', site: 'github', id: item.id }),
          })
          if (res.ok === false) {
            if (res.code === 'LOGIN_REQUIRED' || res.code === 'UNSTAR_FAILED') setError(t('loginNeeded').replace('{site}', siteLabel()))
            else setError(res.message || t('errorPrefix') + (res.code || ''))
          } else {
            setItems(prev => prev.filter(x => x.id !== item.id))
            setCounts(prev => ({ ...prev, github: Math.max(0, (prev.github || 1) - 1) }))
            setRemoteCounts(prev => prev.github ? { ...prev, github: { ...prev.github, count: Math.max(0, (Number(prev.github.count) || 1) - 1) } } : prev)
            setNotice(t('unstarDone') + '：' + (res.removed || item.fullName || ''))
          }
        } catch (e) { setError(e.message) } finally { setBusy(false) }
      }

      return h('div', { className: 'wc-root' },
        h('div', { className: 'wc-head' },
          h('div', { className: 'wc-tabs', role: 'tablist' },
            ['bookmarks', 'zhihu', 'heybox', 'github'].map(k => {
              const key = k === 'bookmarks' ? 'x' : k
              const st = siteStates[key]
              return h('button', {
                key: k, type: 'button', role: 'tab',
                'aria-selected': tab === k,
                className: 'wc-tab' + (tab === k ? ' wc-tabActive' : ''),
                onClick: () => { setTab(k); setVisible(40); setNotice('') },
              },
                h('span', { className: 'wc-dot ' + (st === true ? 'wc-dotOn' : st === false ? 'wc-dotOff' : 'wc-dotUnknown') }),
                t(k) + (counts[k] ? ' (' + counts[k] + ')' : '')
              )
            })
          ),
          h('div', { className: 'wc-titleRow' },
            h('div', null,
              h('div', { className: 'wc-title' }, t('tabTitle')),
              h('div', { className: 'wc-sub' },
                siteLabel() + ' · ' + localCount + ' ' + t('counts'),
                outOfSync ? h('span', { className: 'wc-syncHint' }, t('syncHint').replace('{remote}', remoteCount)) : null)
            ),
            h('div', { className: 'wc-actions' },
              loggedIn === true ? h('span', { className: 'wc-sub' }, t('loggedIn')) : h('button', {
                type: 'button', className: 'wc-btn', disabled: busy,
                onClick: doLogin,
              }, loginButtonText()),
              h('button', {
                type: 'button', className: 'wc-btn wc-btnPrimary', disabled: busy,
                onClick: () => runAction({ action: 'crawl', tab, mode: 'sync' }, t('crawling')),
              }, t('sync')),
              (tab === 'bookmarks' || tab === 'likes') ? h('button', {
                type: 'button', className: 'wc-btn', disabled: busy,
                onClick: () => runAction({ action: 'crawl', tab, mode: 'incremental' }, t('crawling')),
              }, t('incremental')) : null,
              h('button', {
                type: 'button', className: 'wc-btn', disabled: busy,
                onClick: () => runAction({ action: 'close_browser' }, ''),
                title: t('closeBg'),
              }, t('closeBg'))
            )
          ),
          h('div', { className: 'wc-searchRow' },
            h('input', {
              className: 'wc-search', type: 'search', value: query,
              placeholder: t('search'), onChange: e => { setQuery(e.target.value); setVisible(40) },
            })
          ),
          busy ? h('div', { className: 'wc-bar', role: 'progressbar' }, h('div', { className: 'wc-barFill' })) : null
        ),
        notice ? h('div', { className: 'wc-notice' }, notice) : null,
        error ? h('div', { className: 'wc-error' },
          h('span', null, error),
          h('button', { type: 'button', className: 'wc-btn', onClick: doLogin }, loginButtonText())
        ) : null,
        h('div', { className: 'wc-feed' },
          loading ? h('div', { className: 'wc-empty' }, t('loading')) : null,
          !loading && !filtered.length ? h('div', { className: 'wc-empty' }, loggedIn === false ? t('emptyNeedLogin').replace('{login}', loginButtonText()) : t('empty')) : null,
          shown.map(item => h(PostCard, { key: item.id || item.url, item, t, onUnstar: tab === 'github' ? doUnstar : null })),
          filtered.length > visible ? h('button', {
            type: 'button', className: 'wc-btn wc-more',
            onClick: () => setVisible(v => v + 40),
          }, t('loadMore') + ' (' + (filtered.length - visible) + ')') : null
        ),
        progress ? h('div', { className: 'wc-notice' }, progress) : null
      )
    }

    function Launcher({ ctx, t }) {
      const open = React.useSyncExternalStore(subscribePanel, getPanelOpen)
      return h('button', {
        type: 'button', className: 'wc-launcher', title: t('tabTitle'),
        'aria-label': t('tabTitle'),
        'aria-expanded': open,
        onClick: togglePanel,
      }, t('tabTitle'))
    }

    // The footer launcher is the optional entry; the rightbar tab stays available regardless.
    function FooterGate({ ctx, t }) {
      const shown = React.useSyncExternalStore(subscribeUi, getFooterShown)
      return shown ? h(Launcher, { ctx, t }) : null
    }

    function WebCrawlerSettings({ t }) {
      const [on, setOn] = useState(getFooterShown)
      const [busy, setBusy] = useState(false)
      useEffect(() => {
        let alive = true
        api('/api/web-crawler/action', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'getUi' }),
        }).then(d => {
          if (alive && d && typeof d.showFooter === 'boolean') setOn(d.showFooter)
        }).catch(() => {})
        return () => { alive = false }
      }, [])
      const flip = (nextArg) => {
        if (busy) return
        const next = typeof nextArg === 'boolean' ? nextArg : !on
        saveFooterShown(next)
        setOn(next)
        setBusy(true)
        api('/api/web-crawler/action', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'configureUi', showFooter: next }),
        }).then(d => {
          if (d && typeof d.showFooter === 'boolean') setOn(d.showFooter)
        }).catch(() => { setOn(on); saveFooterShown(on) }).finally(() => setBusy(false))
      }
      return h('div', { className: 'wc-setWrap', 'data-local-suite-web-crawler-settings': '' },
        h('div', { className: 'wc-setTitle' }, t('settingsTitle')),
        h('div', { className: 'wc-setRow' },
          h('div', null,
            h('div', { className: 'wc-setLabel' }, t('settingsFooterLabel')),
            h('div', { className: 'wc-setHint' }, t('settingsFooterHint')),
          ),
          h(SuiteSwitch, {
            switchKey: 'webCrawlerFooter',
            setting: 'showFooter',
            checked: on,
            title: busy ? '正在保存…' : (on ? '点击隐藏左侧栏入口' : '点击显示左侧栏入口'),
            onChange: flip,
          }),
        ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          const el = document.createElement('style')
          el.dataset.plugin = 'dsh-web-crawler'
          el.textContent = CSS
          document.head.appendChild(el)
          return () => el.remove()
        }, 'web-crawler: stylesheet')
        ctx.effect(() => {
          try { return ctx.locale.register(NS, dict) }
          catch (e) { if (!/already has locale/.test(String(e))) throw e; return () => {} }
        }, 'web-crawler: locale')
        const t = ctx.locale.bind(NS)
        loadUiSettings()

        // Native rightbar tab: register the type and its slots. `ctx.inject(['sidebarRightTabs'], cb)`
        // was observed staying pending in the desktop host even though the registry was already
        // resolvable via ctx.get, which leaves the tab type (and its body slot) unregistered and a
        // click on 收藏 lands on an empty rightbar. Resolve the registry through ctx.get and poll
        // until it is available (same pattern as rightbarCtrl below); only fall back to ctx.inject
        // when ctx.get does not exist.
        const registerRightbarTab = (tabsSvc) => {
          if (!tabsSvc || typeof tabsSvc.register !== 'function') return null
          const BodySlot = () => h(SlotErrorProbe, { label: 'body' }, h(BookmarksPanel, { ctx, t }))
          const TitleSlot = () => h(SlotErrorProbe, { label: 'title' }, h('span', null, t('tabTitle')))
          const disposers = []
          disposers.push(tabsSvc.register({
            id: SIDEBAR_ID,
            kind: SIDEBAR_KIND,
            title: () => t('tabTitle'),
            guide: [{
              id: SIDEBAR_ID,
              order: 100,
              title: () => t('tabTitle'),
              description: () => t('sidebarGuide'),
              icon: GuideIcon,
            }],
          }))
          disposers.push(ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
            { name: 'sidebar.right.pane.tab', key: SIDEBAR_ID, locale: NS },
            BodySlot,
          )))
          disposers.push(ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register(
            { name: 'sidebar.right.pane.tab.title', key: SIDEBAR_ID },
            TitleSlot,
          )))
          return () => { for (const fn of disposers.reverse()) { try { fn() } catch { /* ignore */ } } }
        }
        let tabPollTimer = null
        let tabPollAttempts = 0
        let disposeRightbarTab = null
        let tabsSvc = null
        const acquireTabsSvc = () => {
          if (!tabsSvc) {
            try { tabsSvc = typeof ctx.get === 'function' ? ctx.get('sidebarRightTabs') : null } catch { tabsSvc = null }
          }
          if (tabsSvc && typeof tabsSvc.register === 'function' && !disposeRightbarTab) {
            try { disposeRightbarTab = registerRightbarTab(tabsSvc); notifyPanel() } catch { disposeRightbarTab = null }
          }
          if (!disposeRightbarTab && tabPollAttempts < 120) {
            tabPollAttempts += 1
            tabPollTimer = setTimeout(acquireTabsSvc, 250)
          }
        }
        if (typeof ctx.get === 'function') acquireTabsSvc()
        else ctx.inject(['sidebarRightTabs'], (scope) => registerRightbarTab(scope.sidebarRightTabs))
        ctx.effect(() => () => {
          if (tabPollTimer) { clearTimeout(tabPollTimer); tabPollTimer = null }
          try { disposeRightbarTab?.() } catch { /* ignore */ }
          disposeRightbarTab = null
          tabsSvc = null
        }, 'web-crawler: release rightbar tab')

        // `layout` and `sidebarRight` are session-scoped services: injecting them from the
        // plugin root scope silently never runs (same trap as wallpaper-engine's poll note),
        // so acquire them through ctx.get with a short poll instead.
        let pollTimer = null
        let unsubscribeController = null
        const acquireController = () => {
          try {
            if (!rightbarCtrl) rightbarCtrl = typeof ctx.get === 'function' ? ctx.get('sidebarRight') : null
            if (!shellLayout) shellLayout = typeof ctx.get === 'function' ? ctx.get('layout') : null
          } catch { rightbarCtrl = null; shellLayout = null }
          if (rightbarCtrl && unsubscribeController === null) {
            try { unsubscribeController = rightbarCtrl.mounted?.subscribe?.(notifyPanel) } catch { unsubscribeController = null }
            notifyPanel()
          }
          if (!rightbarCtrl || !shellLayout) pollTimer = setTimeout(acquireController, 250)
        }
        acquireController()
        ctx.effect(() => () => {
          if (pollTimer) { clearTimeout(pollTimer); pollTimer = null }
          try { unsubscribeController?.() } catch { /* ignore */ }
          unsubscribeController = null
          rightbarCtrl = null
          shellLayout = null
          notifyPanel()
        }, 'web-crawler: release rightbar controller')

        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register(
          { name: 'sidebar.footer.action', id: 'web-crawler', order: 55, label: () => t('tabTitle') },
          () => h(FooterGate, { ctx, t })
        ))

        // 设置并入「本地工具设置 → 网络收藏」：这里只保留左侧栏底部入口开关；
        // 右侧栏「收藏」页签与收藏面板始终可用。
        const disposeSettingsTab = suite.registerSettingsTab({
          id: 'web-crawler',
          order: 25,
          label: () => '网络收藏',
          render: () => h(WebCrawlerSettings, { t }),
        })
        ctx.effect(() => disposeSettingsTab, 'web-crawler: settings tab')
      },
    }
    }

    return {
      inject: [],
      apply(ctx) {
        const mountGated = (id, make, key) => {
          let fork
          const sync = () => {
            if (getSuiteSwitch(key)) {
              if (fork === undefined) {
                try { fork = ctx.plugin(make(require, suite)) }
                catch (error) { console.error('[dsh-local-suite] feature failed: ' + id, error) }
              }
            } else if (fork !== undefined) {
              const old = fork
              fork = undefined
              Promise.resolve(old).then((instance) => { try { instance?.dispose?.() } catch {} }).catch(() => {})
            }
          }
          sync()
          ctx.effect(() => subscribeSuiteSwitches(sync), 'dsh-local-suite-web-crawler:gate:' + id)
        }
        mountGated('web-crawler', make_web_crawler, 'webCrawler')
      },
    }
  },
})
