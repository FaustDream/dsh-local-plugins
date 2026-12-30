import assert from 'node:assert/strict'
import * as market from '../host-skill-market.js'

const routes = new Map()
let writes = []

const SKILL = '---\nname: alpha\ndescription: Demo skill\n---\n\n# alpha\n'
const originalFetch = globalThis.fetch

globalThis.fetch = async (url, options = {}) => {
  const text = String(url)
  if (text.startsWith('https://api.github.com/repos/owner/repo/git/trees/main')) {
    return new Response(JSON.stringify({
      tree: [
        { type: 'blob', path: 'skills/alpha/SKILL.md' },
        { type: 'blob', path: 'skills/alpha/reference.md' },
        { type: 'blob', path: '.system/ignored/SKILL.md' },
      ],
    }), { status: 200 })
  }
  if (text === 'https://raw.githubusercontent.com/owner/repo/main/skills/alpha/SKILL.md') {
    return new Response(SKILL, { status: 200 })
  }
  if (options.method === 'HEAD' && text.startsWith('https://raw.githubusercontent.com/')) {
    return new Response(null, { status: text.endsWith('/skills/alpha/SKILL.md') ? 200 : 404 })
  }
  if (text === 'https://raw.githubusercontent.com/infometa/workbuddyskills/main/CATALOG.md') {
    return new Response('# 清单\n## 1. 技能包 `skills/`\n### AI / Agent 工具（1）\n| 目录 | 名称 | 用来做什么 | 前置条件 |\n|------|------|------------|----------|\n| [`wb-demo`](./skills/wb-demo/) | [wb-demo](./skills/wb-demo/SKILL.md) | 用途：WorkBuddy 演示技能 | 无 |\n\n## 2. 连接器', { status: 200 })
  }
  if (text === 'https://example.com/catalog.json') {
    return new Response(JSON.stringify([
      { name: 'beta', description: 'From catalog', rawUrl: 'https://raw.githubusercontent.com/owner/repo/main/skills/alpha/SKILL.md' },
    ]), { status: 200 })
  }
  if (text === 'https://www.cc-ai.cn/skillsApi/api/skills') {
    return new Response(JSON.stringify({
      total: 1,
      skills: [{ rank: 1, name: 'alpha', repository: 'owner/repo', summary: '中文说明', installs_number: 4900000 }],
    }), { status: 200 })
  }
  if (text.startsWith('https://api.skillhub.cn/api/skills?')) {
    return new Response(JSON.stringify({
      code: 0,
      data: {
        skills: [
          {
            slug: 'tencent-docs', name: '腾讯文档', description_zh: '  **腾讯文档**\n在线云文档处理  ',
            category: 'office-efficiency', downloads: 3287527, installs: 8107, stars: 344,
            namespace: { handle: 'tencent-adm' }, publisher: { name: '腾讯文档团队', verified: true },
          },
          {
            slug: 'alpha', name: 'Alpha', description_zh: '中文技能说明', category: 'software-development',
            downloads: 1000, namespace: { handle: 'tencent-adm' },
          },
        ],
      },
    }), { status: 200 })
  }
  if (text === 'https://skillsmp.com/mcp') {
    const body = JSON.parse(String(options.body || '{}'))
    if (body.method === 'initialize') return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: {} }), { status: 200 })
    return new Response(JSON.stringify({
      jsonrpc: '2.0', id: 2,
      result: { content: [{ type: 'text', text: JSON.stringify({ skills: [{ name: 'gamma', description: 'From SkillsMP', author: 'someone', githubUrl: 'https://github.com/owner/repo/tree/main/skills/gamma' }] }) }] },
    }), { status: 200 })
  }
  return new Response('forbidden', { status: 403 })
}

const ctx = {
  connection: {
    fetch: {
      register({ path, methods, fetch }) {
        routes.set(path, { methods, fetch })
        return () => routes.delete(path)
      },
    },
  },
  fs: {
    processPathFromHostPath: (p) => p,
    processPath: (p) => p,
    resolve: async (p) => p,
    stat: async () => undefined,
    writeText: async (p, content, guard) => { writes.push({ p, content, guard }); return { version: 'v1' } },
    contains: () => true,
  },
  skills: { snapshot: async () => ({ skills: [], complete: true }) },
  workingDirectory: { defaultDirectory: 'C:\\Users\\Lynn\\.dsh\\profiles\\desktop', get: () => 'C:\\Users\\Lynn\\.dsh\\profiles\\desktop' },
  workspaceRegistry: { list: () => [] },
  agents: { currentInitiator: () => undefined },
}

const dispose = market.apply(ctx)

function post(path, body) {
  const route = routes.get(path)
  assert.ok(route, `route ${path} registered`)
  return route.fetch(new Request('http://localhost' + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))
}

try {
  assert.equal(routes.size, 3, 'registers search, preview and install routes')
  assert.ok(routes.get('/api/local-suite/skill-market-search').methods.includes('POST'))

  const curated = await (await post('/api/local-suite/skill-market-search', {
    sources: ['curated'], query: 'frontend', limit: 10,
  })).json()
  assert.ok(curated.skills.length >= 2, `curated catalog has frontend skills: ${curated.skills.length}`)
  assert.ok(curated.skills.every((s) => s.rawUrl.startsWith('https://raw.githubusercontent.com/')))
  assert.ok(Array.isArray(curated.presets) && curated.presets.length >= 10, 'returns popular preset repos')
  assert.ok(Array.isArray(curated.categories) && curated.categories.length >= 7, 'returns normalized categories')

  const zh = await (await post('/api/local-suite/skill-market-search', {
    sources: ['zh'],
  })).json()
  assert.equal(zh.skills.length, 1, 'Chinese TOP 100 resolves SKILL.md from repository tree')
  assert.equal(zh.skills[0].description, '中文说明')
  assert.equal(zh.skills[0].installs, 4900000)
  assert.equal(zh.skills[0].source, 'zh')

  const zhAll = await (await post('/api/local-suite/skill-market-search', {
    sources: ['zhAll'], limit: 50,
  })).json()
  assert.equal(zhAll.errors.length, 0, 'zhAll aggregates SkillHub and Chinese TOP 100 cleanly')
  assert.equal(zhAll.skills.filter((s) => s.name === 'alpha').length, 1, 'deduplicates by skill name')
  assert.equal(zhAll.skills.filter((s) => s.name === 'alpha')[0].source, 'skillhub', 'prefers SkillHub metadata when deduplicating')
  const docs = zhAll.skills.find((s) => s.name === 'tencent-docs')
  assert.ok(docs, 'includes SkillHub skill')
  assert.equal(docs.description, '腾讯文档 在线云文档处理', 'cleans markdown and whitespace from description')
  assert.equal(docs.categoryKey, 'data', 'normalizes category')
  assert.equal(docs.category, '数据与文档')
  assert.ok(docs.rawUrl.startsWith('https://api.skillhub.cn/api/v1/skills/tencent-docs/file?'))
  const wb = zhAll.skills.find((s) => s.name === 'wb-demo')
  assert.ok(wb, 'includes WorkBuddy market skill')
  assert.equal(wb.description, 'WorkBuddy 演示技能')
  assert.equal(wb.source, 'workbuddy')
  assert.equal(wb.rawUrl, 'https://raw.githubusercontent.com/infometa/workbuddyskills/main/skills/wb-demo/SKILL.md')

  const github = await (await post('/api/local-suite/skill-market-search', {
    sources: ['github'], repos: ['owner/repo'],
  })).json()
  assert.equal(github.skills.length, 1, 'scans only skill directories, skips .system')
  assert.equal(github.skills[0].name, 'alpha')
  assert.equal(github.skills[0].rawUrl, 'https://raw.githubusercontent.com/owner/repo/main/skills/alpha/SKILL.md')

  const custom = await (await post('/api/local-suite/skill-market-search', {
    sources: ['catalog'],
    catalogs: [{ url: 'https://example.com/catalog.json' }],
    allowedHosts: ['example.com'],
  })).json()
  assert.equal(custom.skills.length, 1)
  assert.equal(custom.skills[0].name, 'beta')

  const live = await (await post('/api/local-suite/skill-market-search', {
    sources: ['skillsmp'], query: 'gamma', skillsmpKey: 'test-key',
  })).json()
  assert.equal(live.skills.length, 1)
  assert.equal(live.skills[0].name, 'gamma')

  const preview = await (await post('/api/local-suite/skill-market-preview', {
    rawUrl: 'https://raw.githubusercontent.com/owner/repo/main/skills/alpha/SKILL.md',
  })).json()
  assert.equal(preview.name, 'alpha')
  assert.equal(preview.description, 'Demo skill')
  assert.ok(preview.content.includes('# alpha'))

  const denied = await post('/api/local-suite/skill-market-preview', { rawUrl: 'http://example.com/SKILL.md' })
  assert.equal(denied.status, 403, 'rejects http and non-allowlisted hosts')

  const installResponse = await post('/api/local-suite/skill-market-install', {
    rawUrl: 'https://raw.githubusercontent.com/owner/repo/main/skills/alpha/SKILL.md',
    name: 'alpha',
  })
  const install = await installResponse.json()
  assert.equal(install.installed, true, JSON.stringify(install))
  assert.equal(install.name, 'alpha')
  assert.match(install.path, /\.dsh[/\\]skills[/\\]alpha[/\\]SKILL\.md$/)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].guard.kind, 'createIfAbsent')

  const badName = await post('/api/local-suite/skill-market-install', {
    rawUrl: 'https://raw.githubusercontent.com/owner/repo/main/skills/alpha/SKILL.md',
    name: '../escape',
  })
  assert.equal(badName.status, 400, 'rejects invalid skill names')

  console.log('PASS skill market host routes, sources, preview and install')
} finally {
  globalThis.fetch = originalFetch
  dispose?.()
}
