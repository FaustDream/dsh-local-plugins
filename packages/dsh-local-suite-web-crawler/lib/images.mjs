// Proxy-aware, dependency-free image downloader for X and arbitrary web pages.
import http from 'node:http'
import https from 'node:https'
import tls from 'node:tls'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

let cachedProxy = undefined

export function detectSystemProxy() {
  if (cachedProxy !== undefined) return cachedProxy
  const envProxy = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy
  if (envProxy && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(envProxy)) {
    cachedProxy = envProxy
    return cachedProxy
  }
  if (process.platform === 'win32') {
    try {
      const out = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'], { encoding: 'utf8', timeout: 3000 })
      const enabled = /ProxyEnable\s+REG_DWORD\s+0x1/.test(out)
      const m = out.match(/ProxyServer\s+REG_SZ\s+(\S+)/)
      if (enabled && m) {
        const raw = m[1].split(';')[0].trim()
        cachedProxy = /^https?:\/\//.test(raw) ? raw : `http://${raw}`
        return cachedProxy
      }
    } catch {}
  }
  cachedProxy = ''
  return ''
}

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
}

function readResponse(res, maxBytes, timeoutMs) {
  return new Promise((resolve, reject) => {
    const len = Number(res.headers['content-length'] || 0)
    if (len > maxBytes) {
      res.destroy()
      return reject(new Error(`image too large (${len} bytes)`))
    }
    const chunks = []
    let total = 0
    res.on('data', (c) => {
      total += c.length
      if (total > maxBytes) {
        res.destroy(new Error(`image too large (>${maxBytes})`))
        return
      }
      chunks.push(c)
    })
    res.on('end', () => resolve({ buffer: Buffer.concat(chunks), contentType: res.headers['content-type'] || '' }))
    res.on('error', reject)
    res.setTimeout(timeoutMs, () => res.destroy(new Error('image read timeout')))
  })
}

function requestDirect(targetUrl, { timeoutMs, maxBytes }) {
  return new Promise((resolve, reject) => {
    const u = new URL(targetUrl)
    const mod = u.protocol === 'https:' ? https : http
    const req = mod.request({
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method: 'GET',
      headers: { ...HEADERS, Host: u.host },
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume()
        return resolve({ redirect: new URL(res.headers.location, targetUrl).href })
      }
      if (res.statusCode >= 400) {
        res.resume()
        return reject(new Error(`HTTP ${res.statusCode}`))
      }
      readResponse(res, maxBytes, timeoutMs).then(r => resolve({ ...r, finalUrl: targetUrl }), reject)
    })
    req.setTimeout(timeoutMs, () => req.destroy(new Error('image request timeout')))
    req.once('error', reject)
    req.end()
  })
}

function decodeChunked(buf) {
  const out = []
  let pos = 0
  while (pos < buf.length) {
    const crlf = buf.indexOf('\r\n', pos)
    if (crlf < 0) break
    const size = parseInt(buf.subarray(pos, crlf).toString('ascii').trim(), 16)
    pos = crlf + 2
    if (!Number.isFinite(size) || size < 0) break
    if (size === 0) break
    out.push(buf.subarray(pos, pos + size))
    pos += size + 2
  }
  return Buffer.concat(out)
}

function parseRawHttp(buf, maxBytes) {
  const sep = buf.indexOf('\r\n\r\n')
  if (sep < 0) throw new Error('malformed HTTP response')
  const head = buf.subarray(0, sep).toString('latin1')
  const status = Number((head.match(/HTTP\/1\.\d (\d+)/) || [])[1] || 0)
  const headers = {}
  for (const line of head.split('\r\n').slice(1)) {
    const i = line.indexOf(':')
    if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim()
  }
  let body = buf.subarray(sep + 4)
  if (/chunked/i.test(headers['transfer-encoding'] || '')) body = decodeChunked(body)
  if (body.length > maxBytes) throw new Error(`image too large (${body.length} bytes)`)
  return { status, headers, body }
}

// Send raw HTTP GET over an established CONNECT TLS socket (proven on Windows proxy setups)
function rawHttpsGet(socket, targetUrl, { timeoutMs, maxBytes }) {
  return new Promise((resolve, reject) => {
    const t = new URL(targetUrl)
    const tlsSock = tls.connect({ socket, servername: t.hostname }, () => {
      tlsSock.write(
        `GET ${t.pathname}${t.search} HTTP/1.1\r\n` +
        `Host: ${t.host}\r\n` +
        `User-Agent: ${HEADERS['User-Agent']}\r\n` +
        `Accept: ${HEADERS.Accept}\r\n` +
        `Accept-Language: ${HEADERS['Accept-Language']}\r\n` +
        `Connection: close\r\n\r\n`
      )
    })
    const chunks = []
    tlsSock.on('data', (c) => {
      chunks.push(c)
      if (Buffer.concat(chunks).length > maxBytes + 65536) {
        tlsSock.destroy(new Error('image too large'))
      }
    })
    tlsSock.on('end', () => {
      try { resolve(parseRawHttp(Buffer.concat(chunks), maxBytes)) } catch (e) { reject(e) }
    })
    tlsSock.on('error', reject)
    tlsSock.setTimeout(timeoutMs, () => tlsSock.destroy(new Error('proxied TLS timeout')))
  })
}

function requestViaProxy(proxyUrl, targetUrl, { timeoutMs, maxBytes }) {
  return new Promise((resolve, reject) => {
    const t = new URL(targetUrl)
    const p = new URL(proxyUrl)
    const port = Number(p.port) || (p.protocol === 'https:' ? 443 : 80)

    if (t.protocol === 'https:') {
      const connectReq = http.request({
        host: p.hostname,
        port,
        method: 'CONNECT',
        path: `${t.hostname}:${t.port || 443}`,
      })
      connectReq.once('connect', (res, socket) => {
        if (res.statusCode !== 200) {
          socket.destroy()
          return reject(new Error(`proxy CONNECT ${res.statusCode}`))
        }
        rawHttpsGet(socket, targetUrl, { timeoutMs, maxBytes }).then((parsed) => {
          if ([301, 302, 303, 307, 308].includes(parsed.status) && parsed.headers.location) {
            return resolve({ redirect: new URL(parsed.headers.location, targetUrl).href })
          }
          if (parsed.status >= 400) return reject(new Error(`HTTP ${parsed.status}`))
          resolve({ buffer: parsed.body, contentType: parsed.headers['content-type'] || '', finalUrl: targetUrl })
        }, reject)
      })
      connectReq.setTimeout(timeoutMs, () => connectReq.destroy(new Error('proxy CONNECT timeout')))
      connectReq.once('error', reject)
      connectReq.end()
    } else {
      const req = http.request({
        host: p.hostname,
        port,
        path: targetUrl,
        method: 'GET',
        headers: { ...HEADERS, Host: t.host },
      }, (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume()
          return resolve({ redirect: new URL(res.headers.location, targetUrl).href })
        }
        if (res.statusCode >= 400) {
          res.resume()
          return reject(new Error(`HTTP ${res.statusCode}`))
        }
        readResponse(res, maxBytes, timeoutMs).then(r => resolve({ ...r, finalUrl: targetUrl }), reject)
      })
      req.setTimeout(timeoutMs, () => req.destroy(new Error('proxied request timeout')))
      req.once('error', reject)
      req.end()
    }
  })
}

export async function fetchImage(url, { proxy = detectSystemProxy(), timeoutMs = 20000, maxBytes = 12 * 1024 * 1024, redirects = 3 } = {}) {
  if (!/^https?:\/\//.test(url)) throw new Error('unsupported image URL')
  let current = url
  for (let i = 0; i <= redirects; i++) {
    const res = proxy ? await requestViaProxy(proxy, current, { timeoutMs, maxBytes }) : await requestDirect(current, { timeoutMs, maxBytes })
    if (res.redirect) { current = res.redirect; continue }
    if (!res.contentType || (!res.contentType.startsWith('image/') && !/octet-stream/.test(res.contentType))) {
      throw new Error(`not an image (${res.contentType || 'unknown'})`)
    }
    if (res.buffer.length < 100) throw new Error('image too small')
    return { buffer: res.buffer, contentType: res.contentType, finalUrl: current }
  }
  throw new Error('too many redirects')
}

export function inferImageExt(contentType, url = '') {
  const ct = (contentType || '').toLowerCase()
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg'
  if (ct.includes('png')) return 'png'
  if (ct.includes('webp')) return 'webp'
  if (ct.includes('gif')) return 'gif'
  if (ct.includes('avif')) return 'avif'
  if (ct.includes('svg')) return 'svg'
  const m = url.match(/[?&]format=([a-z0-9]+)/i) || url.match(/\.([a-z0-9]{2,5})(?:\?|$)/i)
  const ext = (m && m[1] || '').toLowerCase()
  return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'svg'].includes(ext) ? (ext === 'jpeg' ? 'jpg' : ext) : 'jpg'
}

// X serves thumbnails by default; upgrade to original-size URL while keeping format.
export function xImageCandidates(url) {
  const out = []
  try {
    const u = new URL(url)
    if (u.hostname === 'pbs.twimg.com' && /^\/media\//.test(u.pathname)) {
      const fmt = (u.searchParams.get('format') || 'jpg').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg'
      const base = `${u.origin}${u.pathname}`
      out.push(`${base}?format=${fmt}&name=orig`)
      out.push(`${base}?format=${fmt}&name=large`)
      out.push(`${base}?format=${fmt}&name=medium`)
    }
  } catch {}
  if (!out.includes(url)) out.push(url)
  return out
}

function sanitizeName(s) {
  return String(s || 'img').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) || 'img'
}

export class ImageDownloader {
  constructor({ imageDir, proxy = detectSystemProxy(), concurrency = 4, maxBytes = 12 * 1024 * 1024, timeoutMs = 20000 }) {
    this.imageDir = imageDir
    this.proxy = proxy
    this.concurrency = Math.max(1, Number(concurrency) || 4)
    this.maxBytes = Number(maxBytes) || 12 * 1024 * 1024
    this.timeoutMs = Number(timeoutMs) || 20000
    this.memoryCache = new Map()
  }

  // Returns { localPath (relative to outputDir, e.g. "images/x_123_abc.jpg"), file, bytes, contentType, originalUrl }
  async download(url, baseName = 'img') {
    if (!url || !/^https?:\/\//.test(url)) return null
    const key = url.split('#')[0]
    if (this.memoryCache.has(key)) return this.memoryCache.get(key)

    const hash = crypto.createHash('sha1').update(key).digest('hex').slice(0, 10)
    const candidates = xImageCandidates(key)
    let lastErr = null
    for (const cand of candidates) {
      const ext = inferImageExt('', cand)
      const file = `${sanitizeName(baseName)}_${hash}.${ext}`
      const abs = path.join(this.imageDir, file)
      if (fs.existsSync(abs) && fs.statSync(abs).size > 100) {
        const result = { localPath: `images/${file}`, file, bytes: fs.statSync(abs).size, contentType: '', originalUrl: key }
        this.memoryCache.set(key, result)
        return result
      }
      try {
        const data = await fetchImage(cand, { proxy: this.proxy, timeoutMs: this.timeoutMs, maxBytes: this.maxBytes })
        const realExt = inferImageExt(data.contentType, data.finalUrl || cand)
        const finalFile = `${sanitizeName(baseName)}_${hash}.${realExt}`
        const finalAbs = path.join(this.imageDir, finalFile)
        fs.mkdirSync(this.imageDir, { recursive: true })
        if (!fs.existsSync(finalAbs)) fs.writeFileSync(finalAbs, data.buffer)
        const result = {
          localPath: `images/${finalFile}`,
          file: finalFile,
          bytes: data.buffer.length,
          contentType: data.contentType,
          originalUrl: key,
        }
        this.memoryCache.set(key, result)
        return result
      } catch (err) {
        lastErr = err
      }
    }
    return null
  }

  async downloadMany(tasks) {
    // tasks: [{ url, baseName }] -> results aligned with tasks (null on failure)
    const results = new Array(tasks.length).fill(null)
    let cursor = 0
    const workers = Array.from({ length: Math.min(this.concurrency, tasks.length) }, async () => {
      while (cursor < tasks.length) {
        const i = cursor++
        const t = tasks[i]
        results[i] = await this.download(t.url, t.baseName)
      }
    })
    await Promise.all(workers)
    return results
  }
}
