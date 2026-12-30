/**
 * dsh-local-suite-web-crawler — host half (multi-site saved-posts crawler).
 *
 * Registers the agent-facing `web_crawl` tool (plus legacy `x_bookmarks`
 * alias) and the client UI routes. Data and outputs default to this package's
 * own `data/` and `output/` folders so the component is self-contained.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { json } from './host-common.js'
import { WebCrawler } from './lib/crawler.mjs'
import { collectSite, siteLogin, siteHasAuthCookie, unstarGitHub, SITES } from './lib/sites.mjs'

export const name = 'dsh-local-suite-web-crawler'
export const inject = ['tools', 'connection']

const HERE = path.dirname(fileURLToPath(import.meta.url))
const IMAGE_EXT = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.avif': 'image/avif' }

export function apply(ctx, config = {}) {
  const options = { ...(config && typeof config === 'object' ? config : {}) }
  if (!options.dataDir) options.dataDir = path.join(HERE, 'data')
  if (!options.outputDir) options.outputDir = path.join(HERE, 'output')
  const crawler = new WebCrawler(options)

  const execute = async (args = {}) => {
    const action = args.action || 'crawl'
    if (action === 'status') {
      const s = await crawler.status()
      s.siteLoggedIn = {
        x: s.loggedIn,
        zhihu: await siteHasAuthCookie(crawler, 'zhihu'),
        heybox: await siteHasAuthCookie(crawler, 'heybox'),
        github: await siteHasAuthCookie(crawler, 'github'),
      }
      return s
    }
    if (action === 'unstar') return await unstarGitHub(crawler, args)
    if (action === 'login') {
      if (args.site && SITES[args.site]) return await siteLogin(crawler, args.site)
      return await crawler.login({ startUrl: args.url || 'https://x.com/i/bookmarks' })
    }
    if (args.site && SITES[args.site]) return await collectSite(crawler, args.site, args)
    if (args.tab && SITES[args.tab]) return await collectSite(crawler, args.tab, args)
    if (action === 'close_browser') return await crawler.closeBrowser()
    if (action === 'configure') {
      const settings = crawler.updateSettings({
        downloadImages: args.downloadImages,
        mode: args.mode,
        background: args.background,
        backgroundIdleCloseMs: args.backgroundIdleCloseMs,
        githubToken: args.githubToken,
        ...(args.headless !== undefined ? { headless: args.headless } : {}),
      })
      return { ok: true, settings: { ...settings, githubToken: settings.githubToken ? '***' : '' } }
    }
    return await crawler.crawl({
      tab: args.tab || 'bookmarks',
      mode: args.mode || crawler.settings.mode || 'sync',
      limit: Number(args.limit ?? 0),
      headless: args.headless,
      background: args.background,
      downloadImages: args.downloadImages,
      outputDir: args.outputDir || undefined,
      interactiveLogin: true,
    })
  }

  const disposeTool = ctx.tools.register({
    name: 'web_crawl',
    description: '多站点收藏面板的人工抓取工具：X 收藏、知乎收藏夹、小黑盒收藏、GitHub 点星项目（含正文、原链接和原图下载），默认与站点远端全量对账（新增与取消的收藏都会同步），也支持取消 GitHub 点星。仅人工点击触发，不调用 AI；定时抓取可用 DSH 原生定时任务。导出 Markdown（内嵌本地图片）、Excel 友好 CSV（带 BOM）与 JSON。GitHub 走官方 REST API 无需浏览器；其它站点使用离屏后台浏览器（无弹窗、不抢焦点），登录态保存在插件独立浏览器目录，不触碰日常 Chrome。',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['crawl', 'login', 'status', 'unstar', 'configure', 'close_browser'],
          description: 'crawl=抓取当前站点收藏（默认 X）；login=弹出独立窗口登录对应站点；status=查看浏览器与登录态/统计；unstar=取消 GitHub 点星；configure=保存运行设置；close_browser=关闭后台浏览器释放内存。',
        },
        site: { type: 'string', enum: ['x', 'zhihu', 'heybox', 'github'], description: '站点类型，x=X（默认），zhihu=知乎收藏，heybox=小黑盒收藏，github=GitHub 点星。' },
        url: { type: 'string', description: 'login 时可指定登录页地址。' },
        tab: { type: 'string', enum: ['bookmarks', 'likes', 'zhihu', 'heybox', 'github'], description: 'crawl 的列表：bookmarks=X 收藏，likes=X 喜欢，zhihu=知乎收藏，heybox=小黑盒收藏，github=GitHub 点星。默认 bookmarks。' },
        id: { type: 'string', description: 'unstar 用：点星项目 id（github_<owner>/<repo>）或 fullName。' },
        mode: { type: 'string', enum: ['sync', 'incremental', 'full'], description: 'sync=全量同步并移除远端已取消的收藏（默认）；incremental=遇到连续已抓取内容即提前停止，只增不删；full=全量滚到底。' },
        limit: { type: 'number', description: 'crawl 最多抓取条数，0 表示不限制（增量模式会追上已保存记录后自动停）。' },
        downloadImages: { type: 'boolean', description: '是否把帖子中的图片下载到 output/images 并写入导出文件。默认 true。' },
        headless: { type: 'boolean', description: '是否使用真正无头模式。注意 X 对无头模式返回 403，默认 false（有头 Chromium 移到屏幕外后台运行，不弹窗、不抢焦点）。' },
        background: { type: 'boolean', description: '是否使用离屏后台浏览器（默认 true）；仅登录需要临时显示窗口。' },
        outputDir: { type: 'string', description: '可选：本次导出 Markdown/CSV/JSON 与图片的目录，默认插件 output 目录。' },
        githubToken: { type: 'string', description: 'configure 用：可选 GitHub Token，留空则自动用环境变量或本机 gh CLI 登录态。' },
        backgroundIdleCloseMs: { type: 'number', description: 'configure 用：后台浏览器空闲多少毫秒后自动关闭，默认 300000（5 分钟）。' },
      },
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    execute,
  })
  ctx.effect(() => disposeTool, 'web-crawler: tool')

  // Backward-compatible alias for the previous X-only tool name
  const disposeAlias = ctx.tools.register({
    name: 'x_bookmarks',
    description: '旧版 X 收藏抓取工具的兼容别名，固定 site=x，仅支持 X 收藏/喜欢（建议改用 web_crawl）。',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['crawl', 'login', 'status', 'configure', 'close_browser'], description: '同 web_crawl。' },
        tab: { type: 'string', enum: ['bookmarks', 'likes'], description: '书签或喜欢。' },
        mode: { type: 'string', enum: ['sync', 'incremental', 'full'], description: '同步或增量或全量。' },
        limit: { type: 'number', description: '最多条数，0 不限。' },
        downloadImages: { type: 'boolean', description: '是否下载图片，默认 true。' },
        headless: { type: 'boolean', description: '是否无头，默认 false。' },
        outputDir: { type: 'string', description: '导出目录。' },
      },
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    execute: async (args = {}) => execute({ ...args, site: 'x', action: args.action || 'crawl' }),
  })
  ctx.effect(() => disposeAlias, 'web-crawler: legacy alias')

  // ---- Client UI routes: persisted items, manual actions, local images ----
  const routeItems = ctx.connection.fetch.register({
    path: '/api/web-crawler/items',
    methods: ['GET'],
    fetch: async (request) => {
      const requested = new URL(request.url).searchParams.get('tab')
      const tab = ['bookmarks', 'likes', 'zhihu', 'heybox', 'github'].includes(requested) ? requested : 'bookmarks'
      const store = crawler.getStore()
      const tabStore = store.tabs?.[tab] || { items: {}, feedOrder: [] }
      const items = (tabStore.feedOrder || []).map(id => tabStore.items?.[id]).filter(Boolean)
      const counts = {}
      for (const [k, v] of Object.entries(store.tabs || {})) counts[k] = Object.keys(v.items || {}).length
      return json(200, {
        tab,
        items,
        counts,
        loggedIn: tab === 'zhihu' || tab === 'heybox' || tab === 'github' ? await siteHasAuthCookie(crawler, tab) : await crawler.hasAuthCookie(),
        siteLoggedIn: {
          x: await crawler.hasAuthCookie(),
          zhihu: await siteHasAuthCookie(crawler, 'zhihu'),
          heybox: await siteHasAuthCookie(crawler, 'heybox'),
          github: await siteHasAuthCookie(crawler, 'github'),
        },
        lastRun: crawler.lastRun,
        settings: {
          downloadImages: crawler.settings.downloadImages,
          mode: crawler.settings.mode,
          background: crawler.settings.background,
          githubTokenConfigured: Boolean(crawler.settings.githubToken || process.env.GITHUB_TOKEN || process.env.GH_TOKEN),
        },
        remoteCounts: crawler.remoteCounts,
      })
    },
  })
  ctx.effect(() => async () => { await routeItems() }, 'web-crawler: items route')

  // ---- UI preferences (client-side entry visibility), persisted next to the crawler data ----
  const uiSettingsPath = path.join(crawler.dataDir, 'uisettings.json')
  const readUiSettings = () => {
    try {
      const raw = JSON.parse(fs.readFileSync(uiSettingsPath, 'utf8'))
      return { showFooter: raw && raw.showFooter === false ? false : true }
    } catch { return { showFooter: true } }
  }
  const writeUiSettings = (next) => {
    fs.mkdirSync(path.dirname(uiSettingsPath), { recursive: true })
    fs.writeFileSync(uiSettingsPath, JSON.stringify(next, null, 2))
  }

  const routeAction = ctx.connection.fetch.register({
    path: '/api/web-crawler/action',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      let body
      try { body = await request.json() } catch { return json(400, { error: 'invalid JSON body' }) }
      if (!body || typeof body !== 'object') return json(400, { error: 'JSON body must be an object' })
      try {
        // UI preference actions stay on this route but never reach the agent-facing tool.
        if (body.action === 'getUi') return json(200, readUiSettings())
        if (body.action === 'configureUi') {
          const next = { showFooter: Boolean(body.showFooter) }
          writeUiSettings(next)
          return json(200, next)
        }
        const result = await execute(body)
        return json(200, result)
      } catch (err) {
        return json(500, { ok: false, message: err?.message || String(err) })
      }
    },
  })
  ctx.effect(() => async () => { await routeAction() }, 'web-crawler: action route')

  const routeImage = ctx.connection.fetch.register({
    path: '/api/web-crawler/image',
    methods: ['GET'],
    fetch: (request) => {
      const file = new URL(request.url).searchParams.get('file') || ''
      if (!/^images\/[A-Za-z0-9_.-]+$/.test(file) || file.includes('..')) {
        return new Response('forbidden', { status: 403 })
      }
      const full = path.resolve(crawler.outputDir, file)
      if (!full.startsWith(path.resolve(crawler.outputDir) + path.sep) || !fs.existsSync(full)) {
        return new Response('not found', { status: 404 })
      }
      const ext = path.extname(full).toLowerCase()
      const ct = IMAGE_EXT[ext] || 'application/octet-stream'
      const buf = fs.readFileSync(full)
      return new Response(buf, {
        status: 200,
        headers: { 'content-type': ct, 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' },
      })
    },
  })
  ctx.effect(() => async () => { await routeImage() }, 'web-crawler: image route')
}
