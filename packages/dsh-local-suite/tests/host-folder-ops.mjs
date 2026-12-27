/**
 * Functional tests for the folder create / rename / delete routes. No DSH
 * required: a mock context implements the small fs + connection surface the
 * handlers use, backed by a real temporary directory.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtemp, mkdir, writeFile, readFile, stat as fsStat, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname, isAbsolute } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const moduleUrl = pathToFileURL(join(root, 'host-folder-ops.js')).href
const mod = await import(moduleUrl)

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

const handlers = new Map()
const disposers = []
const ctx = {
  connection: {
    fetch: {
      register(def) {
        handlers.set(def.path, { ...def })
        const dispose = () => { handlers.delete(def.path) }
        disposers.push(dispose)
        return dispose
      },
    },
  },
  fs: {
    processPathFromHostPath(raw) { return isAbsolute(raw) ? raw : undefined },
    // Mirror the composed filesystem: `resolve` canonicalises an existing path
    // to its on-disk spelling (realpath), so a case-only rename on a
    // case-insensitive volume resolves both spellings to the same targetKey.
    async resolve(raw) {
      const display = String(raw)
      let targetKey = display
      try { targetKey = await realpath(display) } catch {}
      return { targetKey, displayPath: display }
    },
    processPath(target) { return typeof target === 'string' ? target : target.targetKey },
    async stat(target) {
      try {
        const raw = typeof target === 'string' ? target : target.targetKey
        const info = await fsStat(raw)
        return { type: info.isDirectory() ? 'directory' : 'file', version: String(info.mtimeMs), size: info.size }
      } catch {
        return undefined
      }
    },
  },
  effect(fn) { fn() },
}

mod.apply(ctx)

check('registers three mutation routes',
  handlers.has('/api/local-suite/folder-create')
  && handlers.has('/api/local-suite/folder-rename')
  && handlers.has('/api/local-suite/folder-delete'))
check('routes accept POST only',
  [...handlers.values()].every((def) => def.methods.includes('POST')))
const indexSource = await readFile(join(root, 'index.js'), 'utf8')
check('host index mounts the folder-ops module',
  indexSource.includes("from './host-folder-ops.js'") && indexSource.includes("['folder-ops', folderOps]"))

function req(path, method, body) {
  return new Request('http://localhost' + path, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}
async function call(path, method, body) {
  const handler = handlers.get(path)
  assert.ok(handler, 'missing route ' + path)
  const response = await handler.fetch(req(path, method, body))
  const value = await response.json()
  return { status: response.status, value }
}

const base = await mkdtemp(join(tmpdir(), 'dsh-folder-ops-'))
try {
  const fileA = join(base, 'a.txt')
  const folderB = join(base, 'folder')

  let r = await call('/api/local-suite/folder-create', 'POST', { parent: base, name: 'a.txt', type: 'file' })
  check('creates an empty file', r.status === 200 && (await readFile(fileA, 'utf8')) === '', JSON.stringify(r))
  r = await call('/api/local-suite/folder-create', 'POST', { parent: base, name: 'folder', type: 'directory' })
  check('creates a directory', r.status === 200 && (await fsStat(folderB)).isDirectory(), JSON.stringify(r))

  await writeFile(join(folderB, 'nested.txt'), 'x')
  r = await call('/api/local-suite/folder-create', 'POST', { parent: base, name: 'a.txt', type: 'file' })
  check('refuses to overwrite an existing entry', r.status === 409, JSON.stringify(r))
  r = await call('/api/local-suite/folder-create', 'POST', { parent: base, name: '../escape', type: 'file' })
  check('refuses a name with a path separator', r.status === 400, JSON.stringify(r))
  r = await call('/api/local-suite/folder-create', 'POST', { parent: 'relative/path', name: 'x', type: 'file' })
  check('refuses a non-absolute parent', r.status === 400, JSON.stringify(r))

  r = await call('/api/local-suite/folder-rename', 'POST', { path: fileA, name: 'renamed.txt' })
  check('renames a file', r.status === 200 && r.value.changed === true
    && (await fsStat(join(base, 'renamed.txt'))).isFile(), JSON.stringify(r))
  r = await call('/api/local-suite/folder-rename', 'POST', { path: join(base, 'renamed.txt'), name: 'renamed.txt' })
  check('rename to the same name is a no-op', r.status === 200 && r.value.changed === false, JSON.stringify(r))
  r = await call('/api/local-suite/folder-rename', 'POST', { path: join(base, 'renamed.txt'), name: 'folder' })
  check('refuses rename onto an existing entry', r.status === 409, JSON.stringify(r))

  // Case-only rename on a case-insensitive volume must not be mistaken for a
  // collision with itself (the reported "same-folder rename" error).
  const caseFile = join(base, 'CaseName.txt')
  await writeFile(caseFile, 'x')
  r = await call('/api/local-suite/folder-rename', 'POST', { path: caseFile, name: 'casename.txt' })
  const caseChanged = await readFile(join(base, 'casename.txt'), 'utf8').then(() => true).catch(() => false)
  check('case-only rename is allowed on a case-insensitive volume',
    r.status === 200 && r.value.changed === true && caseChanged, JSON.stringify(r))

  const caseFolder = join(base, 'DirName')
  await mkdir(caseFolder)
  r = await call('/api/local-suite/folder-rename', 'POST', { path: caseFolder, name: 'dirname' })
  const caseFolderChanged = await fsStat(join(base, 'dirname')).then(() => true).catch(() => false)
  check('case-only folder rename is allowed',
    r.status === 200 && r.value.changed === true && caseFolderChanged, JSON.stringify(r))

  r = await call('/api/local-suite/folder-rename', 'POST', { path: folderB, name: 'moved' })
  check('renames a directory', r.status === 200 && (await fsStat(join(base, 'moved'))).isDirectory(), JSON.stringify(r))

  r = await call('/api/local-suite/folder-delete', 'POST', { path: join(base, 'renamed.txt') })
  check('deletes a file', r.status === 200 && r.value.deleted === true, JSON.stringify(r))
  r = await call('/api/local-suite/folder-delete', 'POST', { path: join(base, 'moved') })
  check('recursively deletes a non-empty directory', r.status === 200 && r.value.deleted === true, JSON.stringify(r))

  r = await call('/api/local-suite/folder-delete', 'POST', { path: join(base, 'missing') })
  check('delete of a missing path reports not found', r.status === 404, JSON.stringify(r))
  r = await call('/api/local-suite/folder-delete', 'GET')
  check('rejects a non-POST method', r.status === 405, JSON.stringify(r))
} finally {
  for (const dispose of disposers) dispose()
  await rm(base, { recursive: true, force: true })
}

console.log(results.join('\n'))
process.exitCode = results.some((r) => r.startsWith('FAIL')) ? 1 : 0
