/**
 * 为 local-suite 的十三个组件子包在桌面 profile 的 node_modules 建目录链接，
 * 使宿主按 moduleName 解析补丁行时能找到工作区里的包。
 *
 * 只做「增量补齐」：已存在且指向正确源的链接原样保留；条目缺失才创建；
 * 条目已存在但不是预期链接（真实目录 / 错误目标）时报错停下，绝不覆盖。
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const packagesRoot = path.join(root, 'packages')
const PROFILE = 'C:\\Users\\Lynn\\.dsh\\profiles\\desktop'
const NODE_MODULES = path.join(PROFILE, 'node_modules')

const SUBPACKAGES = [
  'dsh-local-suite-sidebar', 'dsh-local-suite-session-move', 'dsh-local-suite-files',
  'dsh-local-suite-skills', 'dsh-local-suite-effort', 'dsh-local-suite-market',
  'dsh-local-suite-archive', 'dsh-local-suite-brief', 'dsh-local-suite-context',
  'dsh-local-suite-prompt', 'dsh-local-suite-rewind',
  'dsh-local-suite-web-crawler',
  'dsh-local-suite-notify-me',
]

if (!fs.existsSync(path.join(packagesRoot, 'dsh-local-suite', 'index.js'))) {
  throw new Error(`workspace packages root not found: ${packagesRoot}`)
}
if (!fs.existsSync(NODE_MODULES)) throw new Error(`profile node_modules not found: ${NODE_MODULES}`)

const report = []
for (const name of SUBPACKAGES) {
  const source = path.join(packagesRoot, name)
  const dst = path.join(NODE_MODULES, name)
  if (!fs.existsSync(path.join(source, 'package.json'))) throw new Error(`missing source package ${source}`)
  if (fs.existsSync(dst) || fs.lstatSync(dst, { throwIfNoEntry: false })) {
    const stat = fs.lstatSync(dst)
    const real = stat.isSymbolicLink() || stat.isJunction() ? fs.realpathSync(dst) : dst
    report.push(`${name}: already present, resolves to ${real}`)
    if (real !== path.resolve(source)) {
      console.error(report.join('\n'))
      throw new Error(`${name} exists but does not resolve to the workspace source; refusing to overwrite`)
    }
    continue
  }
  // junction：目录链接、无需管理员权限；宿主 fs 对 junction 透明。
  // 用 Node 原生 API 而不是 cmd mklink，避免中文路径按错误代码页解码。
  fs.symlinkSync(source, dst, 'junction')
  report.push(`${name}: junction -> ${source}`)
}

// 链接建好后验证每个子包可解析：profile 视角模拟宿主从 profile node_modules
// 加载主包时的解析链；工作区根视角覆盖宿主按真实路径解析的情形。
const profileRequire = createRequire(path.join(NODE_MODULES, 'dsh-local-suite', 'index.js'))
const wsRequire = fs.existsSync(path.join(root, 'node_modules'))
  ? createRequire(path.join(root, 'packages', 'dsh-local-suite', 'index.js'))
  : null
for (const name of SUBPACKAGES) {
  report.push(`${name}: profile resolves -> ${profileRequire.resolve(name)}`)
  if (wsRequire) report.push(`${name}: workspace resolves -> ${wsRequire.resolve(name)}`)
}
console.log(report.join('\n'))
