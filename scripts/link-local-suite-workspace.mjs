// 为 local-suite 的十三个组件子包在工作区根 node_modules 建 junction，
// 覆盖宿主「按 link 取消后的真实路径向上解析」的情形；已有正确链接则保留。
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const packagesRoot = path.join(root, 'packages')
const NODE_MODULES = path.join(root, 'node_modules')

const SUBPACKAGES = [
  'dsh-local-suite-sidebar', 'dsh-local-suite-session-move', 'dsh-local-suite-files',
  'dsh-local-suite-skills', 'dsh-local-suite-effort', 'dsh-local-suite-market',
  'dsh-local-suite-archive', 'dsh-local-suite-brief', 'dsh-local-suite-context',
  'dsh-local-suite-prompt', 'dsh-local-suite-rewind',
  'dsh-local-suite-web-crawler',
  'dsh-local-suite-notify-me',
]

fs.mkdirSync(NODE_MODULES, { recursive: true })
for (const name of SUBPACKAGES) {
  const source = path.join(packagesRoot, name)
  const dst = path.join(NODE_MODULES, name)
  const stat = fs.lstatSync(dst, { throwIfNoEntry: false })
  if (stat) {
    const real = stat.isSymbolicLink() || stat.isJunction() ? fs.realpathSync(dst) : dst
    if (real === path.resolve(source)) { console.log(`${name}: keep existing link`) ; continue }
    throw new Error(`${name} exists but resolves to ${real}; refusing to overwrite`)
  }
  fs.symlinkSync(source, dst, 'junction')
  console.log(`${name}: junction -> ${source}`)
}
const probe = createRequire(path.join(packagesRoot, 'dsh-local-suite', 'index.js'))
for (const name of SUBPACKAGES) console.log(name, '->', probe.resolve(name))
console.log('workspace links done')
