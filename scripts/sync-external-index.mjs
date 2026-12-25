#!/usr/bin/env node
// 把 index-sources.json 中登记的其它仓库插件同步进本仓库的共享 Discover 索引 site/index.json。
// 只合并/新增，不删除未登记的已有插件；保留每个插件的历史版本。
// 只用 Node 内置 fetch，不需要 npm ci。
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const indexPath = path.join(root, 'site', 'index.json')
const sourcesPath = path.join(root, 'index-sources.json')

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || ''

async function fetchJsonOrText(url, headers, { isJson = false, optional404 = false } = {}) {
  const tryFetch = async () => {
    const res = await fetch(url, { headers })
    if (res.status === 404 && optional404) return null
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} for ${url}`), { httpStatus: res.status })
    return isJson ? res.json() : res.text()
  }
  try {
    return await tryFetch()
  } catch (e) {
    if (e.httpStatus) throw e
    // 本机代理/IPv6 环境下 Node fetch 可能失败，回退系统 curl（GitHub Actions 同样自带 curl）。
    const msg = String(e?.message || e)
    const args = ['-sS', '-L', '--max-time', '25']
    for (const [k, v] of Object.entries(headers)) args.push('-H', `${k}: ${v}`)
    args.push('-w', '\n__HTTP_CODE__%{http_code}', url)
    let out
    try {
      out = execFileSync('curl', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e2) {
      throw new Error(`${msg}; curl fallback failed: ${e2.message}`)
    }
    const idx = out.lastIndexOf('\n__HTTP_CODE__')
    const body = idx >= 0 ? out.slice(0, idx) : out
    const code = Number(out.slice(idx + '\n__HTTP_CODE__'.length).trim() || 0)
    if (code === 404 && optional404) return null
    if (code < 200 || code >= 300) throw new Error(`HTTP ${code} for ${url}`)
    return isJson ? JSON.parse(body) : body
  }
}

async function api(url) {
  const headers = { 'User-Agent': 'faustdream-index-sync', Accept: 'application/vnd.github+json' }
  if (token) headers.Authorization = `Bearer ${token}`
  return fetchJsonOrText(url, headers, { isJson: true })
}

async function rawText(repo, ref, relPath, required = true) {
  const url = `https://raw.githubusercontent.com/${repo}/${ref}/${relPath.split('/').map(encodeURIComponent).join('/')}`
  return fetchJsonOrText(url, { 'User-Agent': 'faustdream-index-sync' }, { optional404: !required })
}

const sources = JSON.parse(fs.readFileSync(sourcesPath, 'utf8'))
const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'))
if (index.format !== 1 || !Array.isArray(index.plugins)) throw new Error('site/index.json 必须是 format 1 且含 plugins 数组')

const errors = []
const nowSec = Math.floor(Date.now() / 1000)

for (const src of sources) {
  const { repo, branch = 'main', directory = '' } = src
  const dirClean = directory.replace(/^\/+|\/+$/g, '')
  try {
    // 优先以最新 Release 标签作为发布锚点，避免 main 上未发版的提交导致同版本 commit 抖动。
    let ref = branch
    let publishTimestamp = nowSec
    try {
      const rel = await api(`https://api.github.com/repos/${repo}/releases/latest`)
      if (rel && rel.tag_name) {
        ref = rel.tag_name
        if (rel.published_at) publishTimestamp = Math.floor(Date.parse(rel.published_at) / 1000) || nowSec
      }
    } catch {
      // 没有 Release 时退回默认分支 HEAD
    }

    const commitSha = (await api(`https://api.github.com/repos/${repo}/commits/${encodeURIComponent(ref)}`)).sha
    const baseDir = dirClean ? `${dirClean}/` : ''
    const pkg = JSON.parse(await rawText(repo, ref, `${baseDir}package.json`))
    const en = JSON.parse(await rawText(repo, ref, `${baseDir}locale/en.json`))?.meta || {}
    const zhRaw = await rawText(repo, ref, `${baseDir}locale/zh.json`, false)
    const zh = (zhRaw ? JSON.parse(zhRaw) : en)?.meta || en

    if (!pkg.name || pkg.private || !pkg.dsh?.bundle?.patch || typeof pkg.engines?.dsh !== 'string') {
      throw new Error(`${repo} 的 package.json 不满足公开插件要求（name / 非 private / dsh.bundle.patch / engines.dsh）`)
    }

    const iconSvg = await rawText(repo, ref, `${baseDir}icon.svg`, false)
    const author = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name
    const homepage = pkg.homepage || `https://github.com/${repo}`
    const repoWebUrl = `https://github.com/${repo}`

    let plugin = index.plugins.find((p) => p.name === pkg.name)
    if (!plugin) {
      plugin = { name: pkg.name, versions: [] }
      index.plugins.push(plugin)
    }

    plugin.title = { en: en.title || pkg.name, zh: zh.title || en.title || pkg.name }
    plugin.description = {
      en: en.description || pkg.description || '',
      zh: zh.description || en.description || pkg.description || '',
    }
    if (iconSvg) plugin.icon = `data:image/svg+xml;base64,${Buffer.from(iconSvg, 'utf8').toString('base64')}`
    if (author) plugin.author = author
    plugin.homepage = homepage
    plugin.repository = dirClean ? { url: repoWebUrl, directory: dirClean } : { url: repoWebUrl }

    const entry = {
      version: pkg.version,
      publishTimestamp: plugin.versions.find((v) => v.version === pkg.version)?.publishTimestamp || publishTimestamp,
      source: dirClean
        ? { type: 'git', url: repoWebUrl, commit: commitSha, path: dirClean }
        : { type: 'git', url: repoWebUrl, commit: commitSha },
      engines: { dsh: pkg.engines.dsh },
    }

    plugin.versions = [entry, ...plugin.versions.filter((v) => v.version !== pkg.version)]
      .sort((a, b) => b.publishTimestamp - a.publishTimestamp)

    console.log(`OK ${pkg.name}@${pkg.version} (${ref} ${commitSha.slice(0, 8)}, dsh ${pkg.engines.dsh})`)
  } catch (e) {
    errors.push(`${repo}: ${e.message}`)
  }
}

if (errors.length) {
  console.error('以下外部源同步失败（保留原索引不变，下次重试）：')
  for (const e of errors) console.error('  - ' + e)
  process.exit(1)
}

fs.writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`, 'utf8')
console.log(`已更新 site/index.json，共 ${index.plugins.length} 个插件。`)
