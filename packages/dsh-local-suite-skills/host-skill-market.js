/**
 * Host half of the skill marketplace / skill repositories.
 *
 * Adds three authenticated routes on top of the existing skill manager:
 *  - POST /api/local-suite/skill-market-search   aggregate catalog entries
 *  - POST /api/local-suite/skill-market-preview  read a SKILL.md before install
 *  - POST /api/local-suite/skill-market-install  install one SKILL.md into ~/.dsh/skills
 *
 * Sources: the bundled curated catalog (from SkillsMP), user-added GitHub
 * repositories, user-added JSON catalog URLs, and optional live SkillsMP MCP
 * search when the user supplies an API key. Every outbound request is https,
 * host-restricted, size-capped and timed out; installs go through the composed
 * filesystem and the allowed editable skill roots from host-skill-manager.js.
 */
import { readFileSync, existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { collectSkills, errorStatus, httpError, isValidSkillName } from './host-skill-manager.js'
import { json } from './host-common.js'
import { readJsonObject as readBody } from './host-common.js'

export const name = 'dsh-local-suite-skill-market'
export const inject = ['connection', 'fs']

const SEARCH_PATH = '/api/local-suite/skill-market-search'
const PREVIEW_PATH = '/api/local-suite/skill-market-preview'
const INSTALL_PATH = '/api/local-suite/skill-market-install'

const MAX_SKILL_BYTES = 512 * 1024
const MAX_CATALOG_BYTES = 2 * 1024 * 1024
const MAX_TREE_BYTES = 24 * 1024 * 1024
const FETCH_TIMEOUT_MS = 12000
const MAX_RESULTS = 600
const BASE_ALLOWED_HOSTS = ['api.github.com', 'raw.githubusercontent.com', 'github.com', 'skillsmp.com', 'www.cc-ai.cn', 'api.skillhub.cn']
const TREE_CACHE_TTL_MS = 30 * 60 * 1000
const ZH_RANKING_URL = 'https://www.cc-ai.cn/skillsApi/api/skills'
const SKILLHUB_URL = 'https://api.skillhub.cn/api/skills'
const WORKBUDDY_CATALOG_URL = 'https://raw.githubusercontent.com/infometa/workbuddyskills/main/CATALOG.md'

const CATEGORIES = [
  { key: 'coding', label: '编程开发', keywords: ['code', 'coding', 'react', 'frontend', 'backend', 'api', 'git', 'typescript', 'python', 'javascript', 'engineer', 'refactor', 'debug', 'test', 'review', 'dev', 'program', 'software', '编程', '代码', '开发', '前端', '后端', '程序', '重构', '测试', '软件'] },
  { key: 'security', label: '安全审计', keywords: ['security', 'audit', 'vulnerability', 'auth', 'secret', 'firewall', 'triage', '安全', '审计', '漏洞', '加密', '权限'] },
  { key: 'data', label: '数据与文档', keywords: ['data', 'doc', 'document', 'writing', 'paper', 'pdf', 'excel', 'office', 'sheet', 'translate', '笔记', '文档', '数据', '论文', '写作', '翻译', '表格', '办公'] },
  { key: 'automation', label: '自动化与工作流', keywords: ['workflow', 'automation', 'agent', 'loop', 'task', 'browser', 'cli', 'shell', 'schedule', 'deploy', 'install', 'discover', 'search', 'setup', 'config', '自动化', '工作流', '浏览器', '脚本', '部署', '定时任务', '爬虫', '安装', '发现', '搜索', '配置'] },
  { key: 'design', label: '设计与界面', keywords: ['design', 'ui', 'ux', 'layout', 'typography', 'taste', 'visual', 'video', 'animation', 'image', 'media', '设计', '界面', '排版', '视觉', '配色', '视频', '图片', '动画', '音频'] },
  { key: 'integration', label: '集成与协作', keywords: ['github', 'feishu', 'slack', 'discord', 'jira', 'mcp', 'plugin', 'integration', 'collab', '飞书', '企微', '钉钉', '协作', '集成', '插件'] },
  { key: 'knowledge', label: '知识与思维', keywords: ['learning', 'perspective', 'reasoning', 'research', 'prompt', 'distill', 'mindset', 'knowledge', '思维', '知识', '提示词', '蒸馏', '学习', '研究'] },
]

function categorize(text) {
  const value = String(text || '').toLowerCase()
  for (const category of CATEGORIES) {
    if (category.keywords.some((word) => value.includes(word))) return category
  }
  return { key: 'other', label: '其他' }
}

function cleanDescription(text) {
  return String(text || '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240)
}

const SOURCE_PRIORITY = { skillhub: 8, workbuddy: 7, zh: 6, curated: 5, github: 4, catalog: 3, skillsmp: 2 }

function cleanSkillRows(rows) {
  const byName = new Map()
  for (const row of rows) {
    const name = String(row.name || '').trim().toLowerCase()
    if (!isValidSkillName(name)) continue
    const current = byName.get(name)
    const priority = SOURCE_PRIORITY[row.source] || 1
    if (!current) {
      byName.set(name, { ...row, name })
      continue
    }
    const currentPriority = SOURCE_PRIORITY[current.source] || 1
    if (priority > currentPriority || (priority === currentPriority
      && (Number(row.installs) || 0) + (Number(row.stars) || 0) * 10
        > (Number(current.installs) || 0) + (Number(current.stars) || 0) * 10)) {
      byName.set(name, {
        ...row,
        name,
        installs: Math.max(Number(row.installs) || 0, Number(current.installs) || 0),
        stars: Math.max(Number(row.stars) || 0, Number(current.stars) || 0),
        description: cleanDescription(row.description) || cleanDescription(current.description),
      })
    } else {
      current.installs = Math.max(Number(row.installs) || 0, Number(current.installs) || 0)
      current.stars = Math.max(Number(row.stars) || 0, Number(current.stars) || 0)
    }
  }
  return [...byName.values()].map((item) => {
    const cat = categorize(`${item.name} ${item.category || ''}`)
    const finalCat = cat.key === 'other' ? categorize(item.description || '') : cat
    return {
      id: item.id,
      name: item.name,
      description: cleanDescription(item.description),
      source: item.source,
      sourceLabel: item.sourceLabel || '',
      rawUrl: item.rawUrl,
      githubUrl: item.githubUrl || '',
      stars: Number(item.stars) || 0,
      installs: Number(item.installs) || 0,
      language: item.language || '',
      categoryKey: finalCat.key,
      category: finalCat.label,
      verified: item.verified === true,
    }
  }).sort((a, b) => (b.installs - a.installs) || (b.stars - a.stars)
    || (SOURCE_PRIORITY[b.source] || 1) - (SOURCE_PRIORITY[a.source] || 1)
    || a.name.localeCompare(b.name))
}

/** Verified popular GitHub skill repositories, including Chinese ones. */
export const PRESET_REPOS = [
  { repo: 'anthropics/skills', stars: 210971, category: 'hot', label: 'Anthropic 官方', description: 'Public repository for Agent Skills' },
  { repo: 'obra/superpowers', stars: 342417, category: 'hot', label: 'Superpowers', description: 'Agentic skills framework & software development methodology' },
  { repo: 'affaan-m/ECC', stars: 326935, category: 'hot', label: 'ECC', description: 'Engineer productivity system with 1100+ skills' },
  { repo: 'openclaw/openclaw', stars: 396635, category: 'hot', label: 'OpenClaw', description: 'Multi-platform agent skills (large tree, partial scan)' },
  { repo: 'mattpocock/skills', stars: 355520, category: 'hot', label: 'Skills for Real Engineers', description: 'Engineering skills from .agents directory' },
  { repo: 'morluto/rea', stars: 507995, category: 'hot', label: 'REA', description: 'Reverse engineer anything' },
  { repo: 'vercel-labs/skills', stars: 0, category: 'hot', label: 'Vercel Labs', description: 'skills.sh / find-skills official repository' },
  { repo: 'vercel-labs/agent-skills', stars: 36243, category: 'vendor', label: 'Vercel Agent Skills', description: "Vercel's official collection of agent skills" },
  { repo: 'heygen-com/hyperframes', stars: 112283, category: 'vendor', label: 'HyperFrames', description: 'AI 视频合成官方技能' },
  { repo: 'google/agents-cli', stars: 6635, category: 'vendor', label: 'Google Agents CLI', description: 'Google 官方 CLI 与技能集' },
  { repo: 'supabase/agent-skills', stars: 3268, category: 'vendor', label: 'Supabase', description: 'Supabase 官方 Agent Skills' },
  { repo: 'microsoft/azure-skills', stars: 1728, category: 'vendor', label: 'Microsoft Azure', description: 'Microsoft Azure 官方技能与 MCP 配置' },
  { repo: 'alchaincyf/nuwa-skill', stars: 41020, category: 'zh', label: '女娲技能', description: '中文：蒸馏任何人的思维方式与表达 DNA' },
  { repo: 'Yuan1z0825/nature-skills', stars: 57956, category: 'zh', label: 'Nature 科研技能', description: '中文：Nature 论文学术表达与科研绘图' },
  { repo: 'bojieli/ai-agent-book', stars: 61965, category: 'zh', label: 'AI Agent 开源书', description: '中文：《深入理解 AI Agent》配套技能' },
  { repo: 'ccch1mneyyy/dsh-Go', stars: 70551, category: 'zh', label: 'dsh-Go', description: '中文：dsh-go 手机 App 使用指南' },
  { repo: 'anbeime/skill', stars: 10684, category: 'zh', label: '中文技能商店', description: '中文：精选原创技能包合集' },
  { repo: 'MiniMax-AI/skills', stars: 14031, category: 'zh', label: 'MiniMax 官方', description: '中文：MiniMax 官方 Agent Skills' },
  { repo: 'zai-org/GLM-skills', stars: 482, category: 'zh', label: '智谱 GLM 官方', description: '中文：GLM 模型家族官方技能' },
  { repo: 'laolaoshiren/claude-code-skills-zh', stars: 947, category: 'zh', label: '中文精选集', description: '中文开发者技能精选集' },
  { repo: 'infometa/workbuddyskills', stars: 499, category: 'vendor', label: 'WorkBuddy 市场归档', description: '中文：WorkBuddy 公开市场技能/连接器归档（3645 个 SKILL.md）' },
  { repo: 'TunoC2C/workbuddy-skill-official', stars: 0, category: 'vendor', label: 'CodeBuddy 市场镜像', description: '中文：CodeBuddy / WorkBuddy 技能市场镜像（715 个）' },
  { repo: 'bitcjm/workbuddy-skills', stars: 74, category: 'zh', label: 'WorkBuddy 技能集', description: '中文：WorkBuddy 技能集合，按用户群体分类' },
  { repo: 'trae-community/trae-skills', stars: 21, category: 'vendor', label: 'TRAE 社区技能', description: '中文：TRAE 编程执行约束技能' },
  { repo: 'wowok-ai/skills', stars: 0, category: 'vendor', label: 'WoWok 多端技能', description: '兼容 Claude / Codex / Trae / WorkBuddy / DSH 的技能集' },
]

const treeCache = new Map()
const rawPathCache = new Map()
const TREE_CACHE_FILE = join(process.env.DSH_HOME || join(homedir(), '.dsh'), '.dsh-local-suite-skill-trees.json')
const DISK_CACHE_TTL_MS = 24 * 60 * 60 * 1000

function loadTreeDiskCache() {
  try {
    if (!existsSync(TREE_CACHE_FILE)) return
    const data = JSON.parse(readFileSync(TREE_CACHE_FILE, 'utf8'))
    if (!data || typeof data !== 'object' || !data.entries) return
    for (const [key, value] of Object.entries(data.entries)) {
      if (value && Array.isArray(value.paths) && Date.now() - Number(value.at || 0) < DISK_CACHE_TTL_MS) {
        treeCache.set(key, { at: Number(value.at), paths: value.paths, truncated: value.truncated === true })
      }
    }
    for (const [key, value] of Object.entries(data.rawPaths || {})) {
      if (value && typeof value.path === 'string' && Date.now() - Number(value.at || 0) < DISK_CACHE_TTL_MS) {
        rawPathCache.set(key, { at: Number(value.at), path: value.path })
      }
    }
  } catch {}
}

function saveTreeDiskCache() {
  try {
    const entries = {}
    for (const [key, value] of treeCache) {
      if (Date.now() - value.at < DISK_CACHE_TTL_MS) {
        entries[key] = { at: value.at, paths: value.paths, truncated: value.truncated }
      }
    }
    const rawPaths = {}
    for (const [key, value] of rawPathCache) {
      if (Date.now() - value.at < DISK_CACHE_TTL_MS) rawPaths[key] = { at: value.at, path: value.path }
    }
    void writeFile(TREE_CACHE_FILE, JSON.stringify({ entries, rawPaths }, null, 2))
      .catch(() => {})
    return
  } catch {}
}

loadTreeDiskCache()

const CURATED_CATALOG = JSON.parse(readFileSync(new URL('./skill-catalog.json', import.meta.url), 'utf8'))


function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}


function failureResponse(error, request) {
  if (request?.signal?.aborted) return json(499, { error: 'request aborted' })
  return json(errorStatus(error), { error: errorMessage(error) })
}

function allowedHostsFrom(body) {
  const hosts = new Set(BASE_ALLOWED_HOSTS)
  const extras = Array.isArray(body?.allowedHosts) ? body.allowedHosts : []
  const catalogs = Array.isArray(body?.catalogs) ? body.catalogs : []
  for (const item of [...extras, ...catalogs]) {
    const raw = typeof item === 'string' ? item : item?.url
    try {
      const url = new URL(String(raw))
      if (url.protocol === 'https:' && /^[a-z0-9.-]+$/i.test(url.hostname)) hosts.add(url.hostname.toLowerCase())
    } catch {}
  }
  return hosts
}

async function fetchText(url, { maxBytes = MAX_SKILL_BYTES, headers = {}, method = 'GET', body, allowedHosts } = {}) {
  let parsed
  try { parsed = new URL(String(url)) } catch { throw httpError(400, 'invalid URL') }
  if (parsed.protocol !== 'https:') throw httpError(403, 'https required')
  const hosts = allowedHosts ?? new Set(BASE_ALLOWED_HOSTS)
  if (!hosts.has(parsed.hostname.toLowerCase())) throw httpError(403, 'host is not allowed')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(parsed.toString(), {
      method,
      headers: { 'user-agent': 'dsh-local-suite/1.15', ...headers },
      body,
      signal: controller.signal,
    })
    if (!response.ok) {
      if (response.status === 401) throw httpError(401, 'authentication required by upstream')
      if (response.status === 403 && parsed.hostname === 'api.github.com') {
        throw httpError(403, 'GitHub API rate limit reached; add a GitHub token in Manage skill repositories')
      }
      throw httpError(502, `upstream HTTP ${response.status}`)
    }
    const buffer = await response.arrayBuffer()
    if (buffer.byteLength > maxBytes) throw httpError(413, 'upstream response is too large')
    return { text: new TextDecoder().decode(buffer), headers: response.headers }
  } catch (error) {
    if (error?.name === 'AbortError') throw httpError(504, 'upstream request timed out')
    throw error
  } finally {
    clearTimeout(timer)
  }
}

function parseRepo(value) {
  const match = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(String(value || '').trim())
  return match ? match[0] : null
}

function githubEntry(full, ref, path) {
  const dir = path.replace(/(^|\/)SKILL\.md$/i, '').replace(/\/$/, '')
  const name = dir ? basename(dir) : full.split('/')[1]
  if (!isValidSkillName(name)) return null
  return {
    id: `github:${full}:${ref}:${path}`,
    name,
    description: '',
    source: 'github',
    sourceLabel: full,
    rawUrl: `https://raw.githubusercontent.com/${full}/${ref}/${path}`,
    githubUrl: `https://github.com/${full}/tree/${ref}/${dir}`,
    stars: 0,
    language: '',
  }
}

async function scanTreePaths(full, ref, allowedHosts, githubToken) {
  const cacheKey = `${full}:${ref}:${githubToken ? 'auth' : 'anon'}`
  const cached = treeCache.get(cacheKey)
  if (cached && Date.now() - cached.at < TREE_CACHE_TTL_MS) return cached
  const { text } = await fetchText(
    `https://api.github.com/repos/${full}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
    {
      maxBytes: MAX_TREE_BYTES,
      headers: {
        accept: 'application/vnd.github+json',
        ...(githubToken ? { authorization: `Bearer ${githubToken}` } : {}),
      },
      allowedHosts,
    },
  )
  const data = JSON.parse(text)
  const paths = (Array.isArray(data.tree) ? data.tree : [])
    .filter((item) => item.type === 'blob' && typeof item.path === 'string' && /(^|\/)SKILL\.md$/i.test(item.path) && !/(^|\/)\.system(\/|$)/.test(item.path))
    .map((item) => item.path)
  const result = { at: Date.now(), paths, truncated: data.truncated === true }
  if (treeCache.size > 60) treeCache.clear()
  treeCache.set(cacheKey, result)
  saveTreeDiskCache()
  return result
}

async function scanGitHubRepo(repo, branch, allowedHosts, githubToken) {
  const full = parseRepo(repo)
  if (!full) throw httpError(400, `invalid GitHub repo: ${repo}`)
  const candidates = branch ? [String(branch).trim()] : ['main', 'master']
  let lastError = null
  for (const ref of candidates) {
    if (!/^[A-Za-z0-9_./-]+$/.test(ref)) throw httpError(400, 'invalid branch')
    try {
      const { paths, truncated } = await scanTreePaths(full, ref, allowedHosts, githubToken)
      const rows = paths.map((path) => githubEntry(full, ref, path)).filter(Boolean).slice(0, MAX_RESULTS)
      if (truncated) rows.truncated = true
      return rows
    } catch (error) {
      lastError = error
      if (branch) break
    }
  }
  throw lastError ?? httpError(404, 'repo tree not found')
}

async function fetchChineseRanking(allowedHosts) {
  const { text } = await fetchText(ZH_RANKING_URL, { maxBytes: 4 * 1024 * 1024, allowedHosts })
  const data = JSON.parse(text)
  const list = Array.isArray(data?.skills) ? data.skills : []
  return list.filter((item) => item && typeof item.name === 'string' && typeof item.repository === 'string')
}

async function fetchSkillHub(query, allowedHosts) {
  const url = new URL(SKILLHUB_URL)
  url.searchParams.set('page', '1')
  url.searchParams.set('pageSize', '60')
  url.searchParams.set('sortBy', 'downloads')
  url.searchParams.set('order', 'desc')
  if (query && String(query).trim()) url.searchParams.set('keyword', String(query).trim())
  const { text } = await fetchText(url.toString(), { maxBytes: 4 * 1024 * 1024, allowedHosts })
  const data = JSON.parse(text)
  const list = Array.isArray(data?.data?.skills) ? data.data.skills : []
  return list.map((item) => {
    const slug = String(item?.slug || '').trim()
    if (!isValidSkillName(slug)) return null
    const handle = String(item?.namespace?.handle || '').trim()
    const rawUrl = `https://api.skillhub.cn/api/v1/skills/${encodeURIComponent(slug)}/file?${handle ? `namespace=${encodeURIComponent(handle)}&` : ''}path=SKILL.md`
    const publisher = String(item?.publisher?.name || handle || '社区')
    return {
      id: `skillhub:${handle}:${slug}`,
      name: slug,
      description: cleanDescription(item.description_zh || item.description),
      source: 'skillhub',
      sourceLabel: `SkillHub · ${publisher}`,
      rawUrl,
      githubUrl: typeof item.homepage === 'string' ? item.homepage : '',
      stars: Number(item.stars) || 0,
      installs: Number(item.installs) || Number(item.downloads) || 0,
      language: 'zh',
      category: item.category || '',
      verified: item.publisher?.verified === true || item.verified === true,
    }
  }).filter(Boolean)
}

/** Parse WorkBuddy public market catalog (Chinese names, categories, prerequisites). */
async function fetchWorkBuddyMarket(allowedHosts) {
  const { text } = await fetchText(WORKBUDDY_CATALOG_URL, { maxBytes: 4 * 1024 * 1024, allowedHosts })
  const section = text.split(/^## 2\./m)[0]
  let category = ''
  const rows = []
  for (const line of section.split(/\r?\n/)) {
    const heading = /^###\s+(.+)$/.exec(line)
    if (heading) { category = heading[1].trim(); continue }
    const match = /^\|\s*\[`([^`]+)`\]\(\.\/skills\/([^/]+)\/\)\s*\|\s*\[([^\]]+)\]\(\.\/skills\/[^)]*\/SKILL\.md\)\s*\|\s*([^|]*)\|\s*([^|]*)\|/.exec(line)
    if (!match) continue
    const dir = match[2].trim()
    if (!isValidSkillName(dir)) continue
    const description = match[4].trim().replace(/^用途：/, '')
    const prereq = match[5].trim()
    rows.push({
      id: `workbuddy:${dir}`,
      name: dir,
      description,
      source: 'workbuddy',
      sourceLabel: `WorkBuddy · ${category}${prereq === '无' ? ' · 免密钥' : ''}`,
      rawUrl: `https://raw.githubusercontent.com/infometa/workbuddyskills/main/skills/${dir}/SKILL.md`,
      githubUrl: `https://github.com/infometa/workbuddyskills/tree/main/skills/${dir}`,
      stars: 0,
      installs: 0,
      language: 'zh',
      category,
      verified: prereq === '无',
    })
  }
  return rows
}

async function probeRawUrl(url, allowedHosts) {
  let parsed
  try { parsed = new URL(url) } catch { return false }
  if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname.toLowerCase())) return false
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)
  try {
    const response = await fetch(parsed.toString(), { method: 'HEAD', signal: controller.signal })
    return response.ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

const SKILL_PATH_CANDIDATES = [
  (name) => `skills/${name}/SKILL.md`,
  (name) => `.agents/skills/${name}/SKILL.md`,
  (name) => `.claude/skills/${name}/SKILL.md`,
  (name) => `${name}/SKILL.md`,
  () => 'SKILL.md',
]

/** Resolve Chinese TOP 100 entries directly on raw.githubusercontent.com (no GitHub API rate limit). */
async function resolveChineseSkills(items, allowedHosts) {
  const queue = items
    .filter((item) => isValidSkillName(item.name) && parseRepo(item.repository) && !String(item.repository).startsWith('site/'))
    .slice(0, 100)
  const rows = new Array(queue.length)
  const worker = async () => {
    while (queue.length > 0) {
      const index = queue.length - 1
      const item = queue.pop()
      const full = parseRepo(item.repository)
      const cacheKey = `${full}/${item.name}`
      let path = rawPathCache.get(cacheKey)?.path
      if (path === undefined) {
        path = ''
        for (const group of [[0, 1], [2, 3], [4]]) {
          const candidates = group.map((i) => SKILL_PATH_CANDIDATES[i](item.name))
          const hits = await Promise.all(candidates.map(async (candidate) => {
            const url = `https://raw.githubusercontent.com/${full}/main/${candidate}`
            return probeRawUrl(url, allowedHosts) ? candidate : ''
          }))
          path = hits.find(Boolean) || ''
          if (path) break
        }
        rawPathCache.set(cacheKey, { at: Date.now(), path })
        if (rawPathCache.size > 400) rawPathCache.clear()
      }
      if (!path) continue
      const rawUrl = `https://raw.githubusercontent.com/${full}/main/${path}`
      const dir = path.slice(0, -'SKILL.md'.length).replace(/\/$/, '')
      rows[index] = {
        id: `zh:${item.rank || 0}:${item.name}`,
        name: item.name,
        description: String(item.summary || item.description || item.translated_summary || '').slice(0, 1000),
        source: 'zh',
        sourceLabel: `Skills 中文站 #${item.rank || '-'}`,
        rawUrl,
        githubUrl: `https://github.com/${full}/tree/main/${dir}`,
        stars: 0,
        installs: Number(item.installs_number) || 0,
        language: 'zh',
        category: '中文榜',
      }
    }
  }
  await Promise.all(Array.from({ length: 16 }, worker))
  saveTreeDiskCache()
  return rows.filter(Boolean).slice(0, MAX_RESULTS)
}

function normalizeCatalogEntry(item, fallbackHost) {
  const name = String(item?.name || '').trim()
  const rawUrl = String(item?.rawUrl || item?.url || '').trim()
  if (!isValidSkillName(name)) return null
  let parsed
  try { parsed = new URL(rawUrl) } catch { return null }
  if (parsed.protocol !== 'https:') return null
  const hosts = new Set([...BASE_ALLOWED_HOSTS, fallbackHost])
  if (!hosts.has(parsed.hostname.toLowerCase())) return null
  return {
    id: `catalog:${name}:${rawUrl}`,
    name,
    description: typeof item.description === 'string' ? item.description.slice(0, 1000) : '',
    source: 'catalog',
    sourceLabel: item.sourceLabel || parsed.hostname,
    rawUrl,
    githubUrl: typeof item.githubUrl === 'string' ? item.githubUrl : '',
    stars: Number(item.stars) || 0,
    installs: Number(item.installs) || 0,
    language: typeof item.language === 'string' ? item.language : '',
    category: typeof item.category === 'string' ? item.category : '',
  }
}

async function fetchCustomCatalog(url, allowedHosts) {
  const { text } = await fetchText(url, { maxBytes: MAX_CATALOG_BYTES, allowedHosts })
  const data = JSON.parse(text)
  const list = Array.isArray(data) ? data : Array.isArray(data?.skills) ? data.skills : []
  const fallbackHost = new URL(String(url)).hostname.toLowerCase()
  return list.map((item) => normalizeCatalogEntry(item, fallbackHost)).filter(Boolean).slice(0, MAX_RESULTS)
}

function parseMcpBody(text) {
  const clean = String(text || '').trim()
  try { return JSON.parse(clean) } catch {}
  for (const line of clean.split(/\r?\n/)) {
    if (!line.startsWith('data:')) continue
    try { return JSON.parse(line.slice(5).trim()) } catch {}
  }
  return null
}

function skillsFromMcpResult(result) {
  const content = result?.result?.content
  let payload = result?.result?.structuredContent
  if (!payload && Array.isArray(content)) {
    for (const part of content) {
      if (part?.type !== 'text' || typeof part.text !== 'string') continue
      try { payload = JSON.parse(part.text); break } catch {}
    }
  }
  const list = Array.isArray(payload?.skills) ? payload.skills : Array.isArray(payload) ? payload : []
  return list.map((item) => {
    const githubUrl = String(item.githubUrl || '')
    const match = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/tree\/([^/]+)\/(.+)$/.exec(githubUrl)
    const rawUrl = match
      ? `https://raw.githubusercontent.com/${match[1]}/${match[2]}/${match[3]}/${match[4]}/SKILL.md`
      : ''
    const name = String(item.name || '').trim()
    if (!isValidSkillName(name) || !rawUrl) return null
    return {
      id: `skillsmp:${item.id || name}:${rawUrl}`,
      name,
      description: typeof item.description === 'string' ? item.description.slice(0, 1000) : '',
      source: 'skillsmp',
      sourceLabel: item.author ? `SkillsMP · ${item.author}` : 'SkillsMP',
      rawUrl,
      githubUrl,
      stars: Number(item.stars) || 0,
      language: typeof item.contentLanguage === 'string' ? item.contentLanguage : '',
    }
  }).filter(Boolean).slice(0, MAX_RESULTS)
}

async function searchSkillsMP(query, apiKey, limit, allowedHosts) {
  if (typeof apiKey !== 'string' || apiKey.trim() === '') throw httpError(400, 'SkillsMP API key is required')
  const headers = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    authorization: `Bearer ${apiKey.trim()}`,
  }
  const init = await fetchText('https://skillsmp.com/mcp', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'dsh-local-suite', version: '1.15.0' } },
    }),
    allowedHosts,
  })
  const sessionId = init.headers.get('mcp-session-id')
  const initPayload = parseMcpBody(init.text)
  if (initPayload?.error) throw httpError(502, initPayload.error.message || 'SkillsMP initialize failed')
  const mcpHeaders = { ...headers, ...(sessionId ? { 'mcp-session-id': sessionId } : {}) }
  const search = await fetchText('https://skillsmp.com/mcp', {
    method: 'POST',
    headers: mcpHeaders,
    body: JSON.stringify({
      jsonrpc: '2.0', id: 2, method: 'tools/call',
      params: { name: 'search_skills', arguments: { query: String(query || '').trim() || 'skill', limit: Math.min(50, Math.max(1, Number(limit) || 20)) } },
    }),
    allowedHosts,
  })
  const payload = parseMcpBody(search.text)
  if (payload?.error) throw httpError(502, payload.error.message || 'SkillsMP search failed')
  return skillsFromMcpResult(payload)
}

function parseFrontmatter(content) {
  const lines = String(content).split(/\r?\n/)
  if (lines[0]?.trim() !== '---') return {}
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === '---')
  if (end < 0) return {}
  const fields = {}
  for (const line of lines.slice(1, end)) {
    const match = /^([a-z][a-z0-9_-]*)\s*:\s*(.*)$/i.exec(line)
    if (!match) continue
    fields[match[1].toLowerCase()] = match[2].trim().replace(/^["']|["']$/g, '')
  }
  return fields
}

function normalizePathKey(value) {
  return String(value || '').replace(/\\/g, '/').toLowerCase().replace(/\/+$/, '')
}

export async function handleSearch(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    const body = await readBody(request)
    const allowedHosts = allowedHostsFrom(body)
    const sources = Array.isArray(body.sources) ? body.sources : ['zhAll', 'curated', 'mine']
    const wanted = new Set(sources)
    if (wanted.has('zhAll')) { wanted.add('zh'); wanted.add('skillhub'); wanted.add('workbuddy') }
    if (wanted.has('mine')) { wanted.add('github'); wanted.add('catalog'); wanted.add('skillsmp') }
    const query = String(body.query || '').trim().toLowerCase()
    const limit = Math.min(MAX_RESULTS, Math.max(1, Number(body.limit) || 160))
    const errors = []
    const rows = []
    const seen = new Set()

    const add = (items) => {
      for (const item of items) {
        const key = `${item.source}|${item.rawUrl.toLowerCase()}`
        if (seen.has(key)) continue
        seen.add(key)
        if (query && !`${item.name} ${item.description} ${item.sourceLabel}`.toLowerCase().includes(query)) continue
        rows.push(item)
        if (rows.length >= limit * 2) break
      }
    }

    if (wanted.has('skillhub')) {
      try {
        add(await fetchSkillHub(body.query, allowedHosts))
      } catch (error) {
        errors.push(`SkillHub: ${errorMessage(error)}`)
      }
    }
    if (wanted.has('workbuddy')) {
      try {
        add(await fetchWorkBuddyMarket(allowedHosts))
      } catch (error) {
        errors.push(`WorkBuddy: ${errorMessage(error)}`)
      }
    }
    if (wanted.has('zh')) {
      try {
        add(await resolveChineseSkills(await fetchChineseRanking(allowedHosts), allowedHosts))
      } catch (error) {
        errors.push(`Skills 中文站: ${errorMessage(error)}`)
      }
    }
    if (wanted.has('curated')) {
      add((CURATED_CATALOG.skills || []).map((item) => normalizeCatalogEntry({ ...item, source: 'curated', sourceLabel: 'SkillsMP 精选' }, 'raw.githubusercontent.com')))
    }
    if (wanted.has('github') && Array.isArray(body.repos)) {
      await Promise.allSettled(body.repos.map(async (repo) => {
        try {
          const full = parseRepo(typeof repo === 'string' ? repo : repo?.repo)
          if (!full) throw httpError(400, `invalid GitHub repo: ${repo}`)
          add(await scanGitHubRepo(full, typeof repo === 'object' ? repo.branch : '', allowedHosts, body.githubToken))
        } catch (error) {
          errors.push(`GitHub ${typeof repo === 'string' ? repo : repo?.repo}: ${errorMessage(error)}`)
        }
      }))
    }
    if (wanted.has('catalog') && Array.isArray(body.catalogs)) {
      await Promise.allSettled(body.catalogs.map(async (catalog) => {
        try {
          const url = typeof catalog === 'string' ? catalog : catalog?.url
          add(await fetchCustomCatalog(url, allowedHosts))
        } catch (error) {
          errors.push(`Catalog ${typeof catalog === 'string' ? catalog : catalog?.url}: ${errorMessage(error)}`)
        }
      }))
    }
    if (wanted.has('skillsmp') && body.skillsmpKey) {
      try {
        add(await searchSkillsMP(body.query, body.skillsmpKey, body.limit || 20, allowedHosts))
      } catch (error) {
        errors.push(`SkillsMP: ${errorMessage(error)}`)
      }
    }
    const uniqueErrors = []
    const rateLimited = errors.some((message) => message.includes('rate limit'))
    for (const message of errors) {
      if (message.includes('rate limit')) continue
      if (!uniqueErrors.includes(message)) uniqueErrors.push(message)
    }
    if (rateLimited) {
      uniqueErrors.push('GitHub API 匿名限额已用尽：可在「管理技能仓库」填写 GitHub Token 提高限额，或稍后再试（已缓存的仓库与中文榜不受影响）')
    }
    const cleaned = cleanSkillRows(rows).slice(0, limit)
    return json(200, {
      skills: cleaned,
      errors: uniqueErrors,
      total: cleaned.length,
      presets: PRESET_REPOS,
      categories: CATEGORIES.map(({ key, label }) => ({ key, label })),
    })
  } catch (error) {
    return failureResponse(error, request)
  }
}

export async function handlePreview(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    const body = await readBody(request)
    const rawUrl = String(body.rawUrl || '')
    const { text } = await fetchText(rawUrl, { maxBytes: MAX_SKILL_BYTES, allowedHosts: allowedHostsFrom(body) })
    const fields = parseFrontmatter(text)
    return json(200, {
      rawUrl,
      name: fields.name || '',
      description: fields.description || '',
      content: text,
    })
  } catch (error) {
    return failureResponse(error, request)
  }
}

export async function handleInstall(ctx, request) {
  if (request.method !== 'POST') return json(405, { error: 'POST only' })
  try {
    const body = await readBody(request)
    const name = String(body.name || '').trim()
    if (!isValidSkillName(name)) throw httpError(400, 'invalid skill name')
    const allowedHosts = allowedHostsFrom(body)
    const { text } = await fetchText(String(body.rawUrl || ''), { maxBytes: MAX_SKILL_BYTES, allowedHosts })
    const fields = parseFrontmatter(text)
    const catalog = await collectSkills(ctx, request.signal)
    const allowedRoots = new Set(catalog.rootKeys || [])
    const root = (catalog.rootInfo || []).find((entry) => entry.source === 'user-dsh' && entry.editable !== false && allowedRoots.has(normalizePathKey(entry.path)))
      ?? (catalog.rootInfo || []).find((entry) => entry.scope === 'global' && entry.editable !== false && allowedRoots.has(normalizePathKey(entry.path)))
    if (!root) throw httpError(409, 'no editable global skill root available')
    const mapped = ctx.fs.processPathFromHostPath(root.path)
    if (mapped === undefined) throw httpError(403, 'skill root is not on this filesystem')
    const rootTarget = await ctx.fs.resolve(mapped, { signal: request.signal })
    const bundleDir = join(rootTarget, name)
    const destFile = join(bundleDir, 'SKILL.md')
    const existing = await ctx.fs.stat(destFile, request.signal).catch(() => undefined)
    if (existing !== undefined) throw httpError(409, 'a skill with this name already exists')
    const flat = join(rootTarget, `${name}.md`)
    const flatExisting = await ctx.fs.stat(flat, request.signal).catch(() => undefined)
    if (flatExisting !== undefined) throw httpError(409, 'a skill with this name already exists')
    const outcome = await ctx.fs.writeText(destFile, text, { kind: 'createIfAbsent' }, request.signal)
    return json(200, {
      installed: true,
      name,
      path: join(root.path, name, 'SKILL.md'),
      description: fields.description || '',
      version: outcome?.version ?? null,
    })
  } catch (error) {
    return failureResponse(error, request)
  }
}

export function apply(ctx) {
  const disposers = []
  const register = (path, fetch) => {
    const dispose = ctx.connection.fetch.register({
      path, methods: ['POST'], requestBody: 'buffered', fetch,
    })
    if (typeof dispose === 'function') disposers.push(dispose)
  }
  register(SEARCH_PATH, (request) => handleSearch(ctx, request))
  register(PREVIEW_PATH, (request) => handlePreview(ctx, request))
  register(INSTALL_PATH, (request) => handleInstall(ctx, request))
  return () => {
    for (const dispose of disposers.splice(0)) {
      try {
        const result = dispose()
        if (result && typeof result.catch === 'function') result.catch(() => {})
      } catch {}
    }
  }
}
