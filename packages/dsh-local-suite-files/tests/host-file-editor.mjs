/** 拆分后 files 子包可编辑文件路由的宿主测试。无需 DSH。 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, writeFile, readFile, realpath, stat, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { apply, parseSessionFileAddress } from '../host-file-editor.js'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = readFileSync(path.join(root, 'host-file-editor.js'), 'utf8')
const index = readFileSync(path.join(root, 'index.js'), 'utf8')

let failures = 0
function check(name, pass) {
  if (!pass) failures += 1
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}`)
}

const session = parseSessionFileAddress('dsh-resource://file/session/s1/D%3A%2Fwork%2Fnotes.md')
check('parses session file addresses', session?.sessionId === 's1' && session?.path === 'D:/work/notes.md')
check('rejects absolute-scope addresses', parseSessionFileAddress('dsh-resource://file/absolute/D:/x.md') === undefined)
check('rejects malformed addresses', parseSessionFileAddress('https://example.com') === undefined)

check('registers read and save routes', source.includes("'/api/local-suite/session-file'") && source.includes("'/api/local-suite/session-file-save'"))
check('uses authenticated connection fetch', source.includes('connection.fetch.register'))
check('resolves addresses against session cwd', source.includes('session?.header?.cwd') && source.includes('isAbsoluteWorkspacePath'))
check('supports cold sessions through workspaceFiles.scopeOf (0.4 roots and legacy workspaceRoot)', source.includes('workspaceFiles?.scopeOf') && source.includes('roots') && source.includes('workspaceRoot'))
check('confines files to the session workspace', source.includes('ctx.fs.contains(root, target)') && source.includes("rootMapped === undefined"))
check('guards writes with versions', source.includes('replaceIfVersion') && source.includes('file changed since it was opened'))
check('backs up before saving when enabled', source.includes('backup === false') && source.includes('.bak'))
check('rejects a backup path that resolves away from the sibling file', source.includes('backup path is not a sibling file'))
check('host half mounts the file editor module',
  index.includes("import * as fileEditor from './host-file-editor.js'")
  && index.includes("['file-editor', fileEditor]"))

// ---- functional tests on a real temporary workspace ------------------------

const base = await realpath(await mkdtemp(path.join(tmpdir(), 'dsh-local-suite-editor-')))
const ws = path.join(base, 'ws')
const outside = path.join(base, 'outside.txt')
await mkdir(path.join(ws, 'sub'), { recursive: true })
await writeFile(path.join(ws, 'notes.md'), 'hello\n')
await writeFile(path.join(ws, 'sub', 'a.json'), '{"a":1}\n')
await writeFile(outside, 'secret\n')
const notesHost = path.join(await realpath(ws), 'notes.md')

async function versionOf(hostPath) {
  try {
    const bytes = await readFile(hostPath)
    return createHash('sha1').update(bytes).digest('hex')
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR' || error.code === 'ENOTDIR') return undefined
    throw error
  }
}

async function realOf(p) {
  try {
    return await realpath(p)
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error
    const parent = path.dirname(p)
    if (parent === p) return p
    return path.join(await realOf(parent), path.basename(p))
  }
}

const fsMock = {
  redirectBackup: false,
  hideRoot: false,
  processPathFromHostPath(p) {
    if (typeof p !== 'string' || !path.isAbsolute(p)) return undefined
    if (this.hideRoot && path.resolve(p) === path.resolve(ws)) return undefined
    return path.resolve(p)
  },
  async resolve(p) {
    if (this.redirectBackup && path.resolve(p) === `${notesHost}.bak`) return { targetKey: outside }
    return { targetKey: await realOf(p) }
  },
  processPath(target) {
    return target.targetKey
  },
  contains(parent, child) {
    const rel = path.relative(parent.targetKey, child.targetKey)
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
  },
  async stat(target) {
    try {
      const info = await stat(target.targetKey)
      return {
        type: info.isDirectory() ? 'directory' : info.isFile() ? 'file' : 'other',
        size: info.size,
        version: info.isFile() ? await versionOf(target.targetKey) : `entry:${info.size}`,
      }
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined
      throw error
    }
  },
  async readText(target) {
    return readFile(target.targetKey, 'utf8')
  },
  async writeText(target, content, expected) {
    const before = await versionOf(target.targetKey)
    if (expected?.kind === 'createIfAbsent' && before !== undefined) {
      throw Object.assign(new Error('already exists'), { code: 'FS_ALREADY_EXISTS' })
    }
    if (expected?.kind === 'replaceIfVersion' && before !== expected.version) {
      throw Object.assign(new Error('stale version'), { code: 'FS_STALE_VERSION' })
    }
    await writeFile(target.targetKey, content)
    return { version: await versionOf(target.targetKey) }
  },
}

const routes = new Map()
const cleanups = []
const ctx = {
  fs: fsMock,
  sessions: { get(id) { return id === 's1' ? { header: { cwd: ws } } : undefined } },
  workspaceFiles: {
    async scopeOf(id) {
      if (id === 'cold-1') return { workspaceRoot: ws }
      if (id === 'cold-2') return { roots: [{ host: { kind: 'remote' }, rootDir: '/nowhere' }, { host: { kind: 'local' }, rootDir: ws }] }
      return undefined
    },
  },
  connection: {
    fetch: {
      register({ path: routePath, fetch }) {
        routes.set(routePath, fetch)
        return async () => { routes.delete(routePath) }
      },
    },
  },
  effect(callback) {
    const dispose = callback()
    if (typeof dispose === 'function') cleanups.push(dispose)
  },
}
apply(ctx)
const readRoute = routes.get('/api/local-suite/session-file')
const saveRoute = routes.get('/api/local-suite/session-file-save')

const addressOf = (sessionId, segments) => `dsh-resource://file/session/${sessionId}/${segments.map(encodeURIComponent).join('/')}`
function get(address, init) {
  return readRoute(new Request(`http://localhost/api/local-suite/session-file?address=${encodeURIComponent(address)}`, init))
}
function post(body) {
  return saveRoute(new Request('http://localhost/api/local-suite/session-file-save', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }))
}
const jsonOf = async (response) => ({ status: response.status, body: await response.json() })

check('registers exactly two routes', routes.size === 2 && typeof readRoute === 'function' && typeof saveRoute === 'function')

{
  const { status, body } = await jsonOf(await get(addressOf('s1', ['notes.md'])))
  check('reads a file of the session workspace', status === 200 && body.content === 'hello\n' && typeof body.version === 'string' && body.name === 'notes.md')
  const cold = await jsonOf(await get(addressOf('cold-1', ['sub', 'a.json'])))
  check('reads a cold session through workspaceFiles.scopeOf', cold.status === 200 && cold.body.content === '{"a":1}\n')
  const cold04 = await jsonOf(await get(addressOf('cold-2', ['notes.md'])))
  check('reads a 0.4 cold session through the local root in scope.roots', cold04.status === 200 && cold04.body.content === 'hello\n')
  const remote = await jsonOf(await get(addressOf('s1', ['notes.md']) + '?host=exec-1'))
  check('refuses a remote execution host address', remote.status === 400)
  const absolute = await jsonOf(await get(addressOf('s1', [notesHost])))
  check('accepts an absolute address only when it is inside the workspace', absolute.status === 200 && absolute.body.content === 'hello\n')
}
{
  const cases = [
    ['non-session address', 'dsh-resource://file/absolute/x.md', 400],
    ['unknown session', addressOf('nobody', ['notes.md']), 400],
    ['parent traversal', addressOf('s1', ['..', 'outside.txt']), 400],
    ['nested traversal', addressOf('s1', ['sub', '..', '..', 'outside.txt']), 400],
    ['absolute escape', addressOf('s1', [outside]), 403],
    ['missing file', addressOf('s1', ['missing.txt']), 404],
    ['directory instead of file', addressOf('s1', ['sub']), 404],
  ]
  for (const [label, address, expected] of cases) {
    const { status } = await jsonOf(await get(address))
    check(`read rejects ${label} with ${expected}`, status === expected)
  }
  const wrongMethod = await jsonOf(await get(addressOf('s1', ['notes.md']), { method: 'POST' }))
  // Request with a body uses POST; GET route still answers 405 because only GET is accepted.
  check('read route answers 405 for other methods', wrongMethod.status === 405)
}
{
  fsMock.hideRoot = true
  const { status } = await jsonOf(await get(addressOf('s1', ['notes.md'])))
  fsMock.hideRoot = false
  check('refuses when the workspace root cannot be mapped', status === 400)
}
{
  const before = await jsonOf(await get(addressOf('s1', ['notes.md'])))
  const stale = await jsonOf(await post({ address: addressOf('s1', ['notes.md']), content: 'new', version: 'stale' }))
  check('rejects a stale version with 409', stale.status === 409)
  const missing = await jsonOf(await post({ address: addressOf('s1', ['notes.md']), content: 'new' }))
  check('rejects a missing version with 409', missing.status === 409)
  const saved = await jsonOf(await post({ address: addressOf('s1', ['notes.md']), content: 'world\n', version: before.body.version }))
  check('saves with the current version', saved.status === 200 && saved.body.saved === true && saved.body.version !== before.body.version)
  check('writes the new content', await readFile(path.join(ws, 'notes.md'), 'utf8') === 'world\n')
  check('writes a .bak with the previous content', await readFile(`${notesHost}.bak`, 'utf8') === 'hello\n' && saved.body.backupPath === `${notesHost}.bak`)
  const again = await jsonOf(await post({ address: addressOf('s1', ['notes.md']), content: 'again', version: before.body.version }))
  check('rejects a reused version after saving', again.status === 409 && await readFile(path.join(ws, 'notes.md'), 'utf8') === 'world\n')
  await writeFile(`${notesHost}.bak`, 'sentinel')
  const noBackup = await jsonOf(await post({ address: addressOf('s1', ['notes.md']), content: 'third\n', version: saved.body.version, backup: false }))
  check('backup:false skips the backup and still saves', noBackup.status === 200 && noBackup.body.backupPath === null && await readFile(`${notesHost}.bak`, 'utf8') === 'sentinel')
}
{
  fsMock.redirectBackup = true
  const current = await jsonOf(await get(addressOf('s1', ['notes.md'])))
  const redirected = await jsonOf(await post({ address: addressOf('s1', ['notes.md']), content: 'evil\n', version: current.body.version }))
  fsMock.redirectBackup = false
  check('refuses a backup redirected outside the workspace', redirected.status === 403 && await readFile(outside, 'utf8') === 'secret\n' && await readFile(path.join(ws, 'notes.md'), 'utf8') === 'third\n')
}
{
  const current = await jsonOf(await get(addressOf('s1', ['notes.md'])))
  const badJson = await jsonOf(await post('{ nope'))
  const noContent = await jsonOf(await post({ address: addressOf('s1', ['notes.md']), version: current.body.version }))
  const notString = await jsonOf(await post({ address: addressOf('s1', ['notes.md']), content: 5, version: current.body.version }))
  const huge = await jsonOf(await post({ address: addressOf('s1', ['notes.md']), content: 'x'.repeat(8 * 1024 * 1024 + 1), version: current.body.version }))
  check('rejects malformed save bodies', badJson.status === 400 && noContent.status === 400 && notString.status === 400 && huge.status === 413)
  await writeFile(path.join(ws, 'big.txt'), Buffer.alloc(8 * 1024 * 1024 + 1, 0x61))
  const bigRead = await jsonOf(await get(addressOf('s1', ['big.txt'])))
  check('refuses to read a file larger than 8 MiB', bigRead.status === 413)
}

for (const dispose of cleanups.splice(0)) await dispose()
check('disposer removes both routes', routes.size === 0)
await rm(base, { recursive: true, force: true })

process.exitCode = failures === 0 ? 0 : 1
