/** Structural checks for the fourteen-package organization of the local tools suite. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SUITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PACKAGES = path.dirname(SUITE)
const ROWS = ['local-suite', 'local-suite-sidebar', 'local-suite-session-move', 'local-suite-files',
  'local-suite-skills', 'local-suite-effort', 'local-suite-market', 'local-suite-archive',
  'local-suite-brief', 'local-suite-context', 'local-suite-prompt', 'local-suite-rewind',
  'local-suite-web-crawler', 'local-suite-notify-me']

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

// Fourteen rows, fourteen packages, one-to-one.
const pkgOf = row => (row === 'local-suite' ? 'dsh-local-suite' : `dsh-local-suite-${row.replace('local-suite-', '')}`)
const rows = ROWS
const dirs = fs.readdirSync(PACKAGES).filter(d => d.startsWith('dsh-local-suite'))
check('workspace has exactly fourteen packages', dirs.length === 14, dirs.join(','))
check('every component row has a package', rows.every(r => dirs.includes(pkgOf(r))))

// Per package: host half + client half + manifest wiring.
const allFeatures = []
const allHosts = []
for (const row of rows) {
  const dir = path.join(PACKAGES, pkgOf(row))
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
  const index = fs.readFileSync(path.join(dir, 'index.js'), 'utf8')
  const client = fs.readFileSync(path.join(dir, 'client.js'), 'utf8')
  check(`${row}: index.js and client.js shipped`, fs.existsSync(path.join(dir, 'index.js')) && fs.existsSync(path.join(dir, 'client.js')))
  check(`${row}: 中文描述`, /[\u4e00-\u9fff]/.test(pkg.description ?? ''))
  check(`${row}: locale zh/en`, fs.existsSync(path.join(dir, 'locale/zh.json')) && fs.existsSync(path.join(dir, 'locale/en.json')))
  const mounted = [...index.matchAll(/\['([\w-]+)', ([\w-]+)\]/g)].map(m => [m[1], m[2]])
  for (const [label, binding] of mounted) {
    const hostImport = row === 'local-suite-notify-me' ? './lib/index.js' : `./host-${label}.js`
    check(`${row}: host module ${label} imported`, index.includes(`import * as ${binding} from '${hostImport}'`))
    allHosts.push(`${row}:${label}`)
  }
  for (const m of index.matchAll(/import \* as host-\w+ from '\.\/host-(\w+)\.js'/g)) {
    const file = `host-${m[1]}.js`
    const content = fs.readFileSync(path.join(dir, file), 'utf8')
    check(`${row}: ${file} uses shared host-common helpers`, content.includes("from './host-common.js'"))
    check(`${row}: ${file} has no duplicate json()`, !content.includes('function json(status, body)'))
  }
  const featureMarkers = [...client.matchAll(/\/\/ ---- feature: ([\w-]+) ----/g)].map(m => m[1])
  if (row === 'local-suite') featureMarkers.push('integrated-settings') // 核心 client 直接挂载，不带 feature 标记
  allFeatures.push(...featureMarkers)
  const inject = pkg.dsh?.client?.inject ?? []
  if (row === 'local-suite') {
    check('core client row loads immediately and provides the hub', pkg.dsh.client.immediately === true && client.includes("provides: { 'dsh-local-suite-hub'"))
    check('core client keeps the bundle patch pointer', pkg.dsh.bundle?.patch === './cordis.patch.yml')
    check('core client declares no component dependency', inject.length === 10, JSON.stringify(inject))
  } else {
    check(`${row}: client injects the core package`, inject.includes('dsh-local-suite'))
    check(`${row}: client is not immediately loaded`, pkg.dsh.client.immediately === false)
    check(`${row}: client requires the hub`, client.includes("require('dsh-local-suite-hub')"))
  }
}
check('19 host modules across the fourteen packages', allHosts.length === 19, allHosts.join(','))
const expectedFeatures = ['integrated-settings', 'sidebar-tidy', 'reference-collapse', 'conversation-tabs', 'entry-menu',
  'workspace-show-files', 'file-editor', 'session-move', 'rainbow', 'skills-manager', 'effort-slider',
  'market-expand', 'archive-manager', 'brief-sidebar', 'billion-context', 'prompt-rewriter', 'rewind', 'web-crawler', 'notify-me']
check('19 client features spread across the component clients', allFeatures.length === 19 && [...new Set(allFeatures)].length === 19, allFeatures.join(','))
for (const id of expectedFeatures) check(`feature ${id} present`, allFeatures.includes(id))

// Shared helpers only in one place; skill catalog travels with the skills row.
const common = fs.readFileSync(path.join(SUITE, 'host-common.js'), 'utf8')
for (const fn of ['json', 'errorOf', 'httpError']) {
  check(`host-common exports ${fn}`, common.includes(`export function ${fn}(`))
}
check('host-common exports readJsonObject', common.includes('export async function readJsonObject('))
check('host-common exports isSameOriginPost', common.includes('export function isSameOriginPost('))
check('skill catalog ships with the skills package', fs.existsSync(path.join(PACKAGES, 'dsh-local-suite-skills/skill-catalog.json')))
check('core package does not duplicate the catalog', !fs.existsSync(path.join(SUITE, 'skill-catalog.json')))

// 组件行与功能域：每个组件包只携带自己域内的宿主模块与特性。
const EXPECT = {
  // 核心 client 直接构造 hub 并挂载 integrated-settings（不带 feature 标记，也不在目录里push 子项），
  // 因此它的「功能」用单独断言核对，而非 feature 标记。
  'local-suite': { hosts: ['upstream-monitor'], features: [] },
  'local-suite-sidebar': { hosts: [], features: ['sidebar-tidy', 'reference-collapse', 'conversation-tabs', 'entry-menu', 'rainbow'] },
  'local-suite-session-move': { hosts: ['session-move'], features: ['session-move'] },
  'local-suite-files': { hosts: ['folder-list', 'folder-ops', 'archived-sessions', 'file-editor'], features: ['workspace-show-files', 'file-editor'] },
  'local-suite-skills': { hosts: ['skill-manager', 'skill-market', 'connectors'], features: ['skills-manager'] },
  'local-suite-effort': { hosts: [], features: ['effort-slider'] },
  'local-suite-market': { hosts: ['market-updater', 'market-expand'], features: ['market-expand'] },
  'local-suite-archive': { hosts: ['archive-manager'], features: ['archive-manager'] },
  'local-suite-brief': { hosts: ['brief-sidebar'], features: ['brief-sidebar'] },
  'local-suite-context': { hosts: ['billion-context', 'billion-context-gate'], features: ['billion-context'] },
  'local-suite-prompt': { hosts: ['prompt-rewriter'], features: ['prompt-rewriter'] },
  'local-suite-rewind': { hosts: ['rewind'], features: ['rewind'] },
  'local-suite-web-crawler': { hosts: ['web-crawler'], features: ['web-crawler'] },
  'local-suite-notify-me': { hosts: ['notify-me'], features: ['notify-me'] },
}
for (const row of rows) {
  const { hosts, features } = EXPECT[row]
  const dir = path.join(PACKAGES, pkgOf(row))
  const index = fs.readFileSync(path.join(dir, 'index.js'), 'utf8')
  const client = fs.readFileSync(path.join(dir, 'client.js'), 'utf8')
  const gotHosts = [...index.matchAll(/\['([\w-]+)', \w+\]/g)].map(m => m[1])
  const gotFeatures = [...client.matchAll(/\/\/ ---- feature: ([\w-]+) ----/g)].map(m => m[1])
  check(`${row}: mounts exactly its host modules`, JSON.stringify(gotHosts) === JSON.stringify(hosts), gotHosts.join(','))
  check(`${row}: client carries exactly its features`, JSON.stringify(gotFeatures) === JSON.stringify(features), gotFeatures.join(','))
}
check('local-suite: carries the integrated-settings hub factory itself',
  fs.readFileSync(path.join(PACKAGES, 'dsh-local-suite', 'client.js'), 'utf8').includes('ctx.plugin(make_integrated_settings(require, suite))'))

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
