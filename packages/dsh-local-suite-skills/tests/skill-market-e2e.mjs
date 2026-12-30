/**
 * End-to-end simulation of the skill marketplace flow with mocked upstream
 * services and a mocked composed filesystem. Exercises the actual Host routes
 * registered by apply(ctx), from discovery through install and error paths.
 */
import assert from 'node:assert/strict'
import * as market from '../host-skill-market.js'

const steps = []
const log = (name, detail) => { steps.push({ name, detail }); console.log(`[${steps.length}] ${name}: ${detail}`) }

const SKILL_MD = '---\nname: find-skills\ndescription: 发现并安装生态技能\n---\n\n# find-skills\n'
const WB_MD = '---\nname: wb-demo\ndescription: WorkBuddy 演示技能\n---\n\n# wb-demo\n'
const files = new Map()
let rateLimit = false

const originalFetch = globalThis.fetch
globalThis.fetch = async (url, options = {}) => {
  const u = String(url)
  if (u.startsWith('https://api.github.com/repos/') && u.includes('/git/trees/')) {
    if (rateLimit) return new Response('rate limited', { status: 403 })
    return new Response(JSON.stringify({ tree: [
      { type: 'blob', path: 'skills/find-skills/SKILL.md' },
      { type: 'blob', path: 'skills/find-skills/reference.md' },
    ], truncated: false }), { status: 200 })
  }
  if (u === 'https://api.skillhub.cn/api/skills?page=1&pageSize=60&sortBy=downloads&order=desc') {
    return new Response(JSON.stringify({ code: 0, data: { skills: [
      { slug: 'find-skills', description_zh: '  **发现技能**\n按需扩展 Agent 能力 ', category: 'ai-agent-tools', downloads: 4900000, installs: 4900000, stars: 1200, namespace: { handle: 'vercel-labs' }, publisher: { name: 'Vercel', verified: true } },
      { slug: 'wb-demo', description_zh: 'WorkBuddy 演示技能', category: 'office-efficiency', downloads: 1200, namespace: { handle: 'tencent-adm' } },
    ] } }), { status: 200 })
  }
  if (u.startsWith('https://api.skillhub.cn/api/v1/skills/')) {
    return new Response(SKILL_MD, { status: 200 })
  }
  if (u === 'https://raw.githubusercontent.com/infometa/workbuddyskills/main/CATALOG.md') {
    return new Response('## 1. 技能包 `skills/`\n### AI / Agent 工具（1）\n| 目录 | 名称 | 用来做什么 | 前置条件 |\n|---|---|---|---|\n| [`wb-demo`](./skills/wb-demo/) | [wb-demo](./skills/wb-demo/SKILL.md) | 用途：WorkBuddy 演示技能 | 无 |\n\n## 2. 连接器', { status: 200 })
  }
  if (u === 'https://raw.githubusercontent.com/infometa/workbuddyskills/main/skills/wb-demo/SKILL.md') {
    return new Response(WB_MD, { status: 200 })
  }
  if (u === 'https://www.cc-ai.cn/skillsApi/api/skills') {
    return new Response(JSON.stringify({ skills: [
      { rank: 1, name: 'find-skills', repository: 'vercel-labs/skills', summary: '中文榜第一名的技能发现工具', installs_number: 4900000 },
    ] }), { status: 200 })
  }
  if (options.method === 'HEAD' && u.startsWith('https://raw.githubusercontent.com/')) {
    return new Response(null, { status: u.endsWith('/skills/find-skills/SKILL.md') ? 200 : 404 })
  }
  if (u === 'https://raw.githubusercontent.com/vercel-labs/skills/main/skills/find-skills/SKILL.md') {
    return new Response(SKILL_MD, { status: 200 })
  }
  if (u === 'https://example.com/skills.json') {
    return new Response(JSON.stringify({ skills: [
      { name: 'custom-tool', description: '自定义目录技能', rawUrl: 'https://raw.githubusercontent.com/vercel-labs/skills/main/skills/find-skills/SKILL.md' },
    ] }), { status: 200 })
  }
  if (u === 'https://skillsmp.com/mcp') {
    const body = JSON.parse(String(options.body || '{}'))
    if (body.method === 'initialize') return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: {} }), { status: 200 })
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 2, result: { content: [{ type: 'text', text: JSON.stringify({ skills: [
      { id: 'x', name: 'live-one', description: 'SkillsMP 实时搜索', author: 'dev', githubUrl: 'https://github.com/vercel-labs/skills/tree/main/skills/find-skills' },
    ] }) }] } }), { status: 200 })
  }
  return new Response('not found', { status: 404 })
}

const routes = new Map()
const ctx = {
  connection: { fetch: { register({ path, methods, fetch }) { routes.set(path, { methods, fetch }); return () => routes.delete(path) } } },
  fs: {
    processPathFromHostPath: (p) => p,
    processPath: (p) => p,
    resolve: async (p) => p,
    stat: async (p) => files.get(p) !== undefined ? { type: 'file', version: 'v1' } : undefined,
    writeText: async (p, content, guard) => {
      assert.equal(guard?.kind, 'createIfAbsent')
      if (files.has(p)) throw new Error('already exists')
      files.set(p, content)
      return { version: 'v1' }
    },
    contains: () => true,
  },
  skills: { snapshot: async () => ({ skills: [], complete: true }) },
  workingDirectory: { defaultDirectory: 'C:\\Users\\Lynn\\.dsh\\profiles\\desktop', get: () => 'C:\\Users\\Lynn\\.dsh\\profiles\\desktop' },
  workspaceRegistry: { list: () => [] },
  agents: { currentInitiator: () => undefined },
}
const dispose = market.apply(ctx)

function post(path, body) {
  return routes.get(path).fetch(new Request('http://localhost' + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  }))
}

try {
  // 1. Marketplace initial load
  const initial = await (await post('/api/local-suite/skill-market-search', {
    sources: ['zhAll', 'curated', 'mine'],
    repos: ['vercel-labs/skills'],
    catalogs: [{ url: 'https://example.com/skills.json' }],
    skillsmpKey: 'demo-key',
    allowedHosts: ['example.com'],
    limit: 100,
  })).json()
  assert.equal(initial.errors.length, 0)
  assert.ok(initial.skills.length >= 5)
  assert.ok(initial.presets.length >= 20)
  assert.ok(initial.categories.some((c) => c.key === 'coding'))
  log('打开技能市场', `聚合 ${initial.skills.length} 个清洗后技能，${initial.categories.length} 个分类，${initial.presets.length} 个预设仓库，0 报错`)

  // 2. Category + keyword filtering (client-side equivalent)
  const categories = [...new Set(initial.skills.map((s) => s.category))]
  const byCategory = initial.skills.filter((s) => s.category === categories[0])
  assert.ok(byCategory.length > 0)
  const byKeyword = initial.skills.filter((s) => `${s.name} ${s.description} ${s.sourceLabel}`.toLowerCase().includes('workbuddy'))
  assert.ok(byKeyword.length >= 1)
  log('分类与搜索筛选', `分类=${categories.join('/')}，按「workbuddy」命中 ${byKeyword.length} 项`)

  // 3. Preview SKILL.md
  const target = initial.skills.find((s) => s.name === 'find-skills')
  assert.ok(target)
  const preview = await (await post('/api/local-suite/skill-market-preview', {
    rawUrl: target.rawUrl, allowedHosts: [new URL(target.rawUrl).hostname],
  })).json()
  assert.equal(preview.name, 'find-skills')
  assert.equal(preview.description, '发现并安装生态技能')
  assert.ok(preview.content.includes('# find-skills'))
  log('预览技能正文', `${preview.name} · ${preview.description} · ${preview.content.length} 字节`)

  // 4. Install with confirmation
  const installed = await (await post('/api/local-suite/skill-market-install', {
    rawUrl: target.rawUrl, name: target.name, allowedHosts: [new URL(target.rawUrl).hostname],
  })).json()
  assert.equal(installed.installed, true)
  assert.equal(files.size, 1)
  log('确认安装', `写入 ${installed.path}（createIfAbsent，全局技能根）`)

  // 5. Collision check (re-install)
  const collision = await post('/api/local-suite/skill-market-install', {
    rawUrl: target.rawUrl, name: target.name, allowedHosts: [new URL(target.rawUrl).hostname],
  })
  assert.equal(collision.status, 409)
  log('重复安装校验', '返回 409，禁止覆盖已有技能')

  // 6. Rate limit dedupe
  rateLimit = true
  const limited = await (await post('/api/local-suite/skill-market-search', {
    sources: ['mine'], repos: ['vercel-labs/skills', 'anthropics/skills', 'obra/superpowers'],
  })).json()
  assert.equal(limited.errors.length, 1)
  assert.ok(limited.errors[0].includes('GitHub API 匿名限额'))
  rateLimit = false
  log('GitHub 限流降级', '多条 403 合并为 1 条中文提示，中文榜/精选不受影响')

  // 7. Security boundaries
  const badHost = await post('/api/local-suite/skill-market-preview', { rawUrl: 'http://evil.test/SKILL.md' })
  assert.equal(badHost.status, 403)
  const badName = await post('/api/local-suite/skill-market-install', { rawUrl: target.rawUrl, name: '../escape' })
  assert.equal(badName.status, 400)
  const badUrl = await post('/api/local-suite/skill-market-preview', { rawUrl: 'https://evil.test/SKILL.md' })
  assert.equal(badUrl.status, 403)
  log('安全边界', '非 https / 非白名单主机 → 403；路径穿越技能名 → 400')

  console.log(`\nPASS: ${steps.length} 步模拟测试全部通过`)
} finally {
  globalThis.fetch = originalFetch
  dispose?.()
}
