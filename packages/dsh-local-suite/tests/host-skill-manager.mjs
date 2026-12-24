/** Host tests for the local-suite skill manager. No DSH required. */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { mkdtemp, mkdir, writeFile, readFile, stat as fsStat, realpath, readdir, unlink, rm, lstat, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import {
  apply,
  classifySkillScope,
  isValidSkillName,
  renameFrontmatterName,
  updateInvocationFrontmatter,
} from '../host-skill-manager.js'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const index = readFileSync(path.join(root, 'index.js'), 'utf8')

let failures = 0
function check(name, pass, extra = '') {
  if (!pass) failures += 1
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)
}

// ---------------------------------------------------------------- pure helpers
const original = `---\nname: demo-skill\ndescription: Demo\nwhenToUse: testing\n---\n\n# Demo\n`
const disabled = updateInvocationFrontmatter(original, { modelInvocable: false, userInvocable: true })
check('adds invocation flags to frontmatter', disabled.includes('disable-model-invocation: true') && disabled.includes('user-invocable: true'))
check('preserves original frontmatter and body', disabled.includes('whenToUse: testing') && disabled.includes('# Demo'))
const enabled = updateInvocationFrontmatter(disabled, { modelInvocable: true, userInvocable: false })
check('updates existing flags without duplication',
  enabled.includes('disable-model-invocation: false') && enabled.includes('user-invocable: false')
  && enabled.match(/disable-model-invocation/g).length === 1)
check('renames frontmatter name', renameFrontmatterName(original, 'renamed-skill').includes('name: renamed-skill'))
check('validates kebab-case skill names', isValidSkillName('my-skill-2') && !isValidSkillName('My_Skill') && !isValidSkillName('-bad'))
check('classifies project skill roots',
  classifySkillScope('project-dsh', 'D:/work', 'D:/work').scope === 'project'
  && classifySkillScope('project-agents', 'D:/work', 'D:/work').current === true)
check('classifies global skill roots',
  classifySkillScope('user-dsh', '', 'D:/work').scope === 'global'
  && classifySkillScope('bundled', '', 'D:/work').scope === 'global')
check('infers scope from workspace path',
  classifySkillScope('custom', 'D:/work', 'D:/work').scope === 'project'
  && classifySkillScope('custom', '', 'D:/work').scope === 'global')

// -------------------------------------------------------- functional harness
const base = await mkdtemp(join(tmpdir(), 'dsh-skills-'))
const home = join(base, 'home')
const workspace = join(base, 'workspace')
const projectRoot = join(workspace, '.dsh', 'skills')
const bundledRoot = join(base, 'bundled')
await mkdir(home, { recursive: true })
await mkdir(join(projectRoot, 'alpha'), { recursive: true })
await mkdir(join(bundledRoot, 'gamma'), { recursive: true })
process.env.DSH_HOME = join(home, '.dsh')
process.env.USERPROFILE = home
process.env.HOME = home
process.env.DSH_BUNDLED_SKILL_DIR = bundledRoot
const previousCwd = process.cwd()
process.chdir(base)

const alphaFile = join(projectRoot, 'alpha', 'SKILL.md')
const betaFile = join(projectRoot, 'beta.md')
const gammaFile = join(bundledRoot, 'gamma', 'SKILL.md')
await writeFile(alphaFile, `---\nname: alpha\ndescription: Alpha skill\n---\n\n# Alpha\n`, 'utf8')
await writeFile(join(projectRoot, 'alpha', 'notes.txt'), 'resource', 'utf8')
await writeFile(betaFile, `---\nname: beta\ndescription: Beta skill\n---\n\n# Beta\n`, 'utf8')
await writeFile(gammaFile, `---\nname: gamma\ndescription: Bundled skill\n---\n\n# Gamma\n`, 'utf8')
const secretFile = join(base, 'secret.txt')
await writeFile(secretFile, 'top secret', 'utf8')

// Composed-filesystem mock backed by the real disk: resolve() canonicalises
// existing paths, versions are bumped on every write so stale writes are caught.
const versions = new Map()
let counter = 0
const versionOf = (raw) => {
  if (!versions.has(raw)) versions.set(raw, `v${++counter}`)
  return versions.get(raw)
}
const target = (value) => (typeof value === 'string' ? { targetKey: value } : value)
const fsMock = {
  processPathFromHostPath(raw) { return isAbsolute(raw) ? raw : undefined },
  async resolve(raw) {
    const display = String(raw)
    let targetKey = display
    try { targetKey = await realpath(display) } catch {}
    return { targetKey, displayPath: display }
  },
  processPath(value) { return target(value).targetKey },
  contains(parent, child) {
    const relative = path.relative(target(parent).targetKey, target(child).targetKey)
    return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
  },
  async stat(value) {
    const raw = target(value).targetKey
    try {
      const info = await fsStat(raw)
      return {
        type: info.isDirectory() ? 'directory' : info.isFile() ? 'file' : 'other',
        version: versionOf(raw),
        size: info.size,
      }
    } catch (error) {
      if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return undefined
      throw error
    }
  },
  async readText(value) { return readFile(target(value).targetKey, 'utf8') },
  async listDir(value) {
    const raw = target(value).targetKey
    const entries = await readdir(raw, { withFileTypes: true })
    // Like the real composed filesystem, entries are typed by following links.
    return Promise.all(entries.map(async (entry) => {
      const full = join(raw, entry.name)
      let type = 'other'
      try {
        const info = await fsStat(full)
        type = info.isDirectory() ? 'directory' : info.isFile() ? 'file' : 'other'
      } catch {}
      return { name: entry.name, type, target: await fsMock.resolve(full) }
    }))
  },
  async writeText(value, content, expected) {
    const raw = target(value).targetKey
    let before = null
    try { before = await fsStat(raw) } catch (error) { if (error?.code !== 'ENOENT') throw error }
    if (expected?.kind === 'createIfAbsent' && before !== null) {
      throw Object.assign(new Error('already exists'), { code: 'FS_ALREADY_EXISTS' })
    }
    if (expected?.kind === 'replaceIfVersion') {
      if (before === null) throw Object.assign(new Error('not found'), { code: 'FS_NOT_FOUND' })
      if (versionOf(raw) !== expected.version) throw Object.assign(new Error('stale'), { code: 'FS_STALE_VERSION' })
    }
    await writeFile(raw, content, 'utf8')
    versions.set(raw, `v${++counter}`)
    return { operation: expected?.kind ?? 'overwrite', version: versions.get(raw), before, after: true }
  },
  async deleteFile(value, expected) {
    const raw = target(value).targetKey
    const before = await fsStat(raw)
    if (expected && versionOf(raw) !== expected.version) {
      throw Object.assign(new Error('stale'), { code: 'FS_STALE_VERSION' })
    }
    await unlink(raw)
    versions.delete(raw)
    return { before }
  },
}

const routes = new Map()
let registeredTool = null
let cleanup = null
const ctx = {
  fs: fsMock,
  skills: { async snapshot() { return { skills: [], complete: true } } },
  tools: { register(definition) { registeredTool = definition; return () => { registeredTool = null } } },
  workspaceRegistry: { list() { return [] } },
  workingDirectory: { defaultDirectory: workspace },
  agents: {},
  connection: { fetch: { register({ path: routePath, fetch }) { routes.set(routePath, fetch); return () => { routes.delete(routePath) } } } },
  effect(fn) { cleanup = fn() },
}
apply(ctx)
check('registers all skill routes', routes.size === 8 && registeredTool?.name === 'local_suite_skills', `routes=${routes.size}`)

const url = (routePath, query = '') => `http://local.test${routePath}${query}`
async function getJson(routePath, query = '') {
  const response = await routes.get(routePath)(new Request(url(routePath, query)))
  return { status: response.status, body: await response.json() }
}
async function postJson(routePath, body) {
  const response = await routes.get(routePath)(new Request(url(routePath), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }))
  return { status: response.status, body: await response.json() }
}
const listSkills = async () => (await getJson('/api/local-suite/skills')).body
const find = (list, name) => list.skills.find((skill) => skill.name === name)
const exists = async (file) => { try { await lstat(file); return true } catch { return false } }

try {
  const listed = await listSkills()
  const alpha = find(listed, 'alpha')
  const beta = find(listed, 'beta')
  const gamma = find(listed, 'gamma')
  check('lists bundles, flat skills and bundled skills', alpha && beta && gamma, `${listed.skills.map((s) => s.name).join(',')}`)
  check('bundle is detected and editable', alpha?.bundle === true && alpha?.editable === true && alpha?.scope === 'project')
  check('flat skill is detected with a canonical host path', beta?.bundle === false && beta?.editable === true
    && typeof beta?.hostPath === 'string' && beta.hostPath.length > 0)
  check('bundled skills are read-only', gamma?.editable === false && gamma?.source === 'bundled')
  check('every listed skill carries a version', listed.skills.every((skill) => typeof skill.version === 'string'))
  check('catalog exposes editable roots and root info', Array.isArray(listed.rootKeys) && Array.isArray(listed.rootInfo)
    && listed.rootInfo.some((row) => row.path === projectRoot && row.editable === true))

  await writeFile(join(projectRoot, 'nested.md'), `---\nname: nested\ndescription: Nested skill\nmetadata:\n  name: inner\n  description: inner desc\n---\n\n# Nested\n`, 'utf8')
  const nestedList = await listSkills()
  const nested = find(nestedList, 'nested')
  check('nested frontmatter keys do not shadow top-level fields',
    nested?.name === 'nested' && nested?.description === 'Nested skill' && !find(nestedList, 'inner'))

  const read = await getJson('/api/local-suite/skill-file', `?path=${encodeURIComponent(alphaFile)}`)
  check('reads a catalog skill through the route', read.status === 200 && read.body.content.includes('# Alpha')
    && read.body.version === alpha.version)
  const outsideRead = await getJson('/api/local-suite/skill-file', `?path=${encodeURIComponent(secretFile)}`)
  check('refuses to read files outside the catalog', outsideRead.status === 404 && !JSON.stringify(outsideRead.body).includes('top secret'))
  const relativeRead = await getJson('/api/local-suite/skill-file', `?path=alpha%2FSKILL.md`)
  check('refuses relative skill paths', relativeRead.status === 400)

  // --- save: mandatory version check, backup before write, no second stale save.
  const staleSave = await postJson('/api/local-suite/skill-save', { path: alphaFile, content: 'x', version: 'stale' })
  check('save rejects a stale version', staleSave.status === 409 && !(await readFile(alphaFile, 'utf8')).includes('\nx'))
  const noVersionSave = await postJson('/api/local-suite/skill-save', { path: alphaFile, content: 'x' })
  check('save refuses a missing version', noVersionSave.status === 409)
  const nextAlpha = `---\nname: alpha\ndescription: Alpha skill\n---\n\n# Alpha v2\n`
  const saved = await postJson('/api/local-suite/skill-save', { path: alphaFile, content: nextAlpha, version: alpha.version })
  check('save writes new content and returns a fresh version', saved.status === 200 && saved.body.saved === true
    && typeof saved.body.version === 'string' && saved.body.version !== alpha.version
    && (await readFile(alphaFile, 'utf8')) === nextAlpha)
  const bundleBackup = join(projectRoot, 'alpha.bak')
  check('bundle backup is a sibling folder with the previous skill and resources',
    saved.body.backupPath === bundleBackup && existsSync(join(bundleBackup, 'SKILL.md'))
    && (await readFile(join(bundleBackup, 'SKILL.md'), 'utf8')).includes('# Alpha\n')
    && (await readFile(join(bundleBackup, 'notes.txt'), 'utf8')) === 'resource')
  const secondSave = await postJson('/api/local-suite/skill-save', { path: alphaFile, content: 'again', version: alpha.version })
  check('second save with the old version is refused', secondSave.status === 409)
  const malformed = await postJson('/api/local-suite/skill-save', 'not json')
  check('malformed JSON is rejected with 400', malformed.status === 400)
  const arrayBody = await postJson('/api/local-suite/skill-save', '[]')
  check('non-object JSON is rejected with 400', arrayBody.status === 400)

  // --- toggle invocation flags.
  const toggled = await postJson('/api/local-suite/skill-toggle', { path: alphaFile, modelInvocable: false, userInvocable: true })
  check('toggle writes invocation flags and backs up', toggled.status === 200 && toggled.body.changed === true
    && toggled.body.content.includes('disable-model-invocation: true')
    && toggled.body.content.includes('user-invocable: true')
    && typeof toggled.body.backupPath === 'string' && existsSync(toggled.body.backupPath))
  const toggleAgain = await postJson('/api/local-suite/skill-toggle', { path: alphaFile, modelInvocable: false, userInvocable: true })
  check('toggling to the same values reports changed=false', toggleAgain.status === 200 && toggleAgain.body.changed === false)
  const toggleBundled = await postJson('/api/local-suite/skill-toggle', { path: gammaFile, modelInvocable: false })
  check('read-only skills cannot be toggled', toggleBundled.status === 403)
  const toggleBad = await postJson('/api/local-suite/skill-toggle', { path: alphaFile, modelInvocable: 'no' })
  check('non-boolean toggle values are rejected', toggleBad.status === 400)

  // --- duplicate (bundle + flat) and collision.
  const dupBundle = await postJson('/api/local-suite/skill-duplicate', { path: alphaFile, name: 'alpha-two' })
  const dupBundleFile = join(projectRoot, 'alpha-two', 'SKILL.md')
  check('duplicating a bundle copies the folder and renames frontmatter', dupBundle.status === 200
    && existsSync(dupBundleFile) && (await readFile(dupBundleFile, 'utf8')).includes('name: alpha-two')
    && existsSync(join(projectRoot, 'alpha-two', 'notes.txt'))
    && typeof dupBundle.body.version === 'string' && typeof dupBundle.body.path === 'string')
  const dupCollision = await postJson('/api/local-suite/skill-duplicate', { path: alphaFile, name: 'alpha-two' })
  check('duplicate name collision is refused without leaving debris', dupCollision.status === 409 && existsSync(dupBundleFile)
    && !(await readdir(projectRoot)).some((name) => name.includes('.copy-')))
  const dupFlat = await postJson('/api/local-suite/skill-duplicate', { path: betaFile, name: 'beta-two' })
  check('duplicating a flat skill writes a new md file', dupFlat.status === 200
    && existsSync(join(projectRoot, 'beta-two.md'))
    && (await readFile(join(projectRoot, 'beta-two.md'), 'utf8')).includes('name: beta-two'))

  // --- create: only known roots; YAML-safe description.
  const outsideRoot = join(base, 'outside-root')
  const createOutside = await postJson('/api/local-suite/skill-create', { name: 'outside', root: outsideRoot })
  check('creating outside known roots is refused and creates nothing', createOutside.status === 403 && !existsSync(outsideRoot))
  const description = 'Has: colon & "quotes" #hash'
  const created = await postJson('/api/local-suite/skill-create', { name: 'new-skill', description, root: projectRoot })
  const createdFile = join(projectRoot, 'new-skill.md')
  check('creating in a known root writes a valid skill file', created.status === 200 && existsSync(createdFile)
    && (await readFile(createdFile, 'utf8')).includes(`description: ${JSON.stringify(description)}`)
    && typeof created.body.version === 'string')
  const badName = await postJson('/api/local-suite/skill-create', { name: 'Bad_Name', root: projectRoot })
  check('invalid new skill names are refused', badName.status === 400)

  // --- a failed backup aborts the mutation; a symlink cannot widen writable roots.
  const blockedCopy = await postJson('/api/local-suite/skill-duplicate', { path: betaFile, name: 'blocked-bak' })
  const blockedFile = join(projectRoot, 'blocked-bak.md')
  await mkdir(`${blockedFile}.bak`, { recursive: true })
  const blockedSave = await postJson('/api/local-suite/skill-save', { path: blockedFile, content: 'changed', version: blockedCopy.body.version })
  check('save aborts when the backup path cannot be written', blockedSave.status === 409
    && (await readFile(blockedFile, 'utf8')).includes('# Beta'))
  await rm(`${blockedFile}.bak`, { recursive: true, force: true })

  const external = join(base, 'external-skill.md')
  await writeFile(external, `---\nname: external\ndescription: External\n---\n\n# External\n`, 'utf8')
  const linkPath = join(projectRoot, 'external.md')
  let linked = false
  try { await symlink(external, linkPath, 'file'); linked = true } catch {}
  if (linked) {
    const ext = find(await listSkills(), 'external')
    check('a symlinked skill pointing outside the roots is read-only', ext?.editable === false && ext?.hostPath === external)
    const extSave = await postJson('/api/local-suite/skill-save', { path: linkPath, content: 'x', version: ext?.version })
    check('a symlinked skill outside the roots cannot be saved', extSave.status === 403
      && (await readFile(external, 'utf8')).includes('# External'))
    const extCreate = await postJson('/api/local-suite/skill-create', { name: 'injected', root: base })
    check('a symlinked external folder never becomes a writable root', extCreate.status === 403 && !existsSync(join(base, 'injected.md')))
    await unlink(linkPath)
  } else {
    check('symlink escape cases (skipped: no symlink privilege)', true)
  }

  // --- delete bundle (whole folder) + backup, then restore after deletion.
  const freshList = await listSkills()
  const alphaTwo = find(freshList, 'alpha-two')
  const deleted = await postJson('/api/local-suite/skill-delete', { path: alphaTwo.path, version: alphaTwo.version })
  const alphaTwoBackup = join(projectRoot, 'alpha-two.bak')
  check('deleting a bundle removes the folder and keeps a full backup beside it', deleted.status === 200
    && !existsSync(join(projectRoot, 'alpha-two')) && existsSync(join(alphaTwoBackup, 'SKILL.md'))
    && existsSync(join(alphaTwoBackup, 'notes.txt'))
    && deleted.body.backupPath === alphaTwoBackup)
  const restored = await postJson('/api/local-suite/skill-restore', { path: alphaTwo.path, backupPath: alphaTwoBackup })
  check('restore recreates a deleted bundle skill and its resources from the backup', restored.status === 200 && existsSync(dupBundleFile)
    && (await readFile(dupBundleFile, 'utf8')) === (await readFile(join(alphaTwoBackup, 'SKILL.md'), 'utf8'))
    && existsSync(join(projectRoot, 'alpha-two', 'notes.txt'))
    && typeof restored.body.version === 'string')
  const wrongBackup = await postJson('/api/local-suite/skill-restore', { path: betaFile, backupPath: alphaTwoBackup })
  check('restore refuses a backup that belongs to another skill', wrongBackup.status === 403)
  const escapeRestore = await postJson('/api/local-suite/skill-restore', { path: join(base, 'evil.md'), backupPath: `${join(base, 'evil.md')}.bak` })
  check('restore refuses paths outside editable roots', escapeRestore.status === 403)

  // --- flat delete + restore, and restore over a modified file needs a version.
  const betaNow = find(await listSkills(), 'beta')
  const deletedFlat = await postJson('/api/local-suite/skill-delete', { path: betaFile, version: betaNow.version })
  check('deleting a flat skill removes the file and keeps a .bak', deletedFlat.status === 200 && !existsSync(betaFile)
    && existsSync(`${betaFile}.bak`))
  const restoredFlat = await postJson('/api/local-suite/skill-restore', { path: betaFile, backupPath: `${betaFile}.bak` })
  check('restore recreates a deleted flat skill', restoredFlat.status === 200 && existsSync(betaFile))
  const betaRecreated = find(await listSkills(), 'beta')
  const restoreOver = await postJson('/api/local-suite/skill-restore', { path: betaFile, backupPath: `${betaFile}.bak` })
  check('restore over an existing skill requires its version', restoreOver.status === 409)
  const restoredOver = await postJson('/api/local-suite/skill-restore', { path: betaFile, backupPath: `${betaFile}.bak`, version: betaRecreated.version })
  check('restore over an existing skill succeeds with its current version', restoredOver.status === 200)

  // --- agent tool: same implementation as HTTP.
  const toolList = await registeredTool.execute({ action: 'list', query: 'alpha' }, {})
  check('tool list filters the catalog', Array.isArray(toolList.skills) && toolList.skills.length >= 2
    && toolList.skills.every((skill) => `${skill.name} ${skill.description}`.toLowerCase().includes('alpha')))
  const toolDup = await registeredTool.execute({ action: 'duplicate', path: alphaFile, name: 'alpha-tool' }, {})
  check('tool duplicate copies a bundle (not a stray file inside the source)', toolDup.duplicated === true
    && existsSync(join(projectRoot, 'alpha-tool', 'SKILL.md')) && !existsSync(join(projectRoot, 'alpha', 'alpha-tool.md')))
  const toolCreate = await registeredTool.execute({ action: 'create', name: 'tool-skill', root: projectRoot, description: 'from tool' }, {})
  check('tool create writes into a known root', toolCreate.created === true && existsSync(join(projectRoot, 'tool-skill.md')))
  let toolBogus = null
  try { await registeredTool.execute({ action: 'drop' }, {}) } catch (error) { toolBogus = error }
  check('tool rejects unknown actions', toolBogus !== null)

  check('host index mounts the skill-manager module', index.includes("from './host-skill-manager.js'") && index.includes("['skill-manager', skillManager]"))
} finally {
  if (typeof cleanup === 'function') await cleanup()
}
check('cleanup releases every route and the tool', routes.size === 0 && registeredTool === null)
process.chdir(previousCwd)
await rm(base, { recursive: true, force: true })

process.exitCode = failures === 0 ? 0 : 1
