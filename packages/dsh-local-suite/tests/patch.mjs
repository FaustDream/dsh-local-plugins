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

check('bundle patch has one insert block', (patch.match(/^- insert:/gm) || []).length === 1)
check('mounts local-suite row', row('local-suite'))
check('patch mounts exactly one row', rows.length === 1 && rows[0] === 'local-suite', rows.join(','))
check('no duplicate row ids in patch', new Set(rows).size === rows.length, rows.join(','))

const retired = ['file-add-to-chat', 'better-sidebar', 'sidebar-tidy', 'ui-composer-rainbow', 'session-workspace-move', 'browser-hub']
check('retired standalone rows are absent', retired.every(id => !row(id)))
check('local-suite name resolves to this package', /name:\s*['"]dsh-local-suite['"]/.test(patch))
check('vendored better-sidebar is gone', !existsSync(path.join(root, 'vendor', 'dsh-better-sidebar')))
check('manifest does not publish a vendored package', !manifest.files.some(f => f.startsWith('vendor/')))
check('manifest version is present', typeof manifest.version === 'string' && manifest.version.length > 0)

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
