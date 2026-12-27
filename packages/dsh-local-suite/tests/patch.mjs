/**
 * Structural tests for the suite bundle patch. No DSH required.
 *
 * The whole point of the bundle is one management toggle: it must mount only
 * the merged local suite, with none of the retired standalone plugin rows or
 * the vendored better-sidebar dependency left behind.
 */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const patch = readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8')
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

const row = id => new RegExp(`^\\s*- id: ${id}\\s*$`, 'm').test(patch)
const rows = [...patch.matchAll(/^\s*- id: ([\w.-]+)\s*$/gm)].map(m => m[1])

const expected = ['local-suite', 'compaction-basic', 'preset-standard', 'preset-chat', 'preset-ptc', 'preset-minimal', 'preset-cordis', 'llm-deepseek', 'llm-deepseek-account']
check('bundle patch has one insert block', (patch.match(/^- insert:/gm) || []).length === 1)
check('mounts local-suite row', row('local-suite'))
check('patch mounts suite row plus billion-context gate rows', rows.length === expected.length && expected.every(id => rows.includes(id)), rows.join(','))
check('no duplicate row ids in patch', new Set(rows).size === rows.length, rows.join(','))
check('every agent preset waits for the bili compaction gate', ['preset-standard', 'preset-chat', 'preset-ptc', 'preset-minimal', 'preset-cordis'].every(id => new RegExp(`- id: ${id}\\n(?:[^\\n]*\\n)*?  inject: \\[biliBasicCompactionPolicy\\]`).test(patch)))
check('native auto compaction stood down but /compact restored', /- id: compaction-basic\n  config:\n    auto: false/.test(patch) && !/- id: command-compact\n  disabled: true/.test(patch))

const retired = ['file-add-to-chat', 'better-sidebar', 'sidebar-tidy', 'ui-composer-rainbow', 'session-workspace-move', 'browser-hub']
check('retired standalone rows are absent', retired.every(id => !row(id)))
check('local-suite name resolves to this package', /name:\s*['"]dsh-local-suite['"]/.test(patch))
check('vendored better-sidebar is gone', !existsSync(path.join(root, 'vendor', 'dsh-better-sidebar')))
check('manifest does not publish a vendored package', !manifest.files.some(f => f.startsWith('vendor/')))
check('manifest version is present', typeof manifest.version === 'string' && manifest.version.length > 0)

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
