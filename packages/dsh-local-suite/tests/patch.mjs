/**
 * Structural tests for the suite bundle patch. No DSH required.
 *
 * The bundle is one management unit with fourteen independently toggleable
 * component rows: each row names one package in the same workspace, and the
 * unconditional billion-context global overrides must stay outside any
 * component row so disabling the context package never revives them.
 */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const packagesRoot = path.dirname(root)
const patch = readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8')
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

const COMPONENT_ROWS = [
  'local-suite', 'local-suite-sidebar', 'local-suite-session-move', 'local-suite-files',
  'local-suite-skills', 'local-suite-effort', 'local-suite-market', 'local-suite-archive',
  'local-suite-brief', 'local-suite-context', 'local-suite-prompt', 'local-suite-rewind',
  'local-suite-web-crawler',
  'local-suite-notify-me',
]
const GLOBAL_ROWS = [
  'compaction-basic', 'preset-standard', 'preset-chat', 'preset-ptc', 'preset-minimal',
  'preset-cordis', 'llm-deepseek', 'llm-deepseek-account',
]

const row = id => new RegExp(`^\\s*- id: ${id}\\s*$`, 'm').test(patch)
const rows = [...patch.matchAll(/^\s*- id: ([\w.-]+)\s*$/gm)].map(m => m[1])

check('bundle patch has one insert block', (patch.match(/^- insert:/gm) || []).length === 1)
for (const id of COMPONENT_ROWS) check(`mounts component row ${id}`, row(id))
check('fourteen component rows inside the single insert block',
  rows.slice(0, 14).join(',') === COMPONENT_ROWS.join(','), rows.slice(0, 14).join(','))
check('patch mounts component rows plus billion-context gate rows',
  rows.length === 22 && [...COMPONENT_ROWS, ...GLOBAL_ROWS].every(id => rows.includes(id)), rows.join(','))
check('no duplicate row ids in patch', new Set(rows).size === rows.length, rows.join(','))
check('every agent preset waits for the bili compaction gate',
  ['preset-standard', 'preset-chat', 'preset-ptc', 'preset-minimal', 'preset-cordis']
    .every(id => new RegExp(`- id: ${id}\\n(?:[^\\n]*\\n)*?  inject: \\[biliBasicCompactionPolicy\\]`).test(patch)))
check('native auto compaction stood down but /compact restored',
  /- id: compaction-basic\n  config:\n    auto: false/.test(patch) && !/- id: command-compact\n  disabled: true/.test(patch))

const retired = ['file-add-to-chat', 'better-sidebar', 'sidebar-tidy', 'ui-composer-rainbow', 'session-workspace-move', 'browser-hub']
check('retired standalone rows are absent', retired.every(id => !row(id)))
check('local-suite name resolves to this package', /name:\s*['"]dsh-local-suite['"]/.test(patch))
check('vendored better-sidebar is gone', !existsSync(path.join(root, 'vendor', 'dsh-better-sidebar')))
check('manifest does not publish a vendored package', !manifest.files.some(f => f.startsWith('vendor/')))
check('manifest version is present', typeof manifest.version === 'string' && manifest.version.length > 0)
for (const id of COMPONENT_ROWS) {
  const expected = id === 'local-suite' ? 'dsh-local-suite' : `dsh-local-suite-${id.replace('local-suite-', '')}`
  check(`row ${id} names its package`, new RegExp(`- id: ${id}\\n\\s+name: '${expected}'`).test(patch))
  const pkgDir = path.join(packagesRoot, expected)
  check(`${expected} package exists with matching version`,
    existsSync(path.join(pkgDir, 'package.json'))
    && JSON.parse(readFileSync(path.join(pkgDir, 'package.json'), 'utf8')).version === manifest.version)
}
check('core manifest depends on the thirteen component packages',
  COMPONENT_ROWS.slice(1).every(id => manifest.dependencies[`dsh-local-suite-${id.replace('local-suite-', '')}`] === manifest.version),
  JSON.stringify(manifest.dependencies))
const coreFiles = manifest.files
for (const gone of ['host-folder-list.js', 'host-skill-market.js', 'host-archive-manager.js', 'live-fs.js', 'suite-config.js', 'skill-catalog.json', 'rewind', 'billion-context']) {
  check(`core manifest no longer ships ${gone}`, !coreFiles.includes(gone))
}
check('core manifest keeps host-common and upstream monitor', ['host-common.js', 'host-upstream-monitor.js'].every(f => coreFiles.includes(f)))

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
