/**
 * 本地全量回归：顺序执行十四个包 tests/ 目录下的全部 *.mjs 断言脚本，
 * 汇总每个文件的退出码与末行结论；任一失败时以非零码退出。
 *
 * 用法：node scripts/run-all-tests.mjs
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const packagesRoot = path.join(root, 'packages')
const dirs = ['dsh-local-suite', ...fs.readdirSync(packagesRoot)
  .filter(name => /^dsh-local-suite-/.test(name) && fs.statSync(path.join(packagesRoot, name)).isDirectory())
  .sort()]

let pass = 0
const failures = []
for (const dir of dirs) {
  const testsDir = path.join(packagesRoot, dir, 'tests')
  const files = fs.existsSync(testsDir)
    ? fs.readdirSync(testsDir).filter(name => name.endsWith('.mjs')).sort()
    : []
  for (const name of files) {
    const result = spawnSync(process.execPath, [path.join('tests', name)], { cwd: path.join(packagesRoot, dir), encoding: 'utf8' })
    const output = (result.stdout + result.stderr).trim().split('\n').filter(Boolean)
    const tail = output.pop() || ''
    if (result.status === 0) {
      pass++
      console.log(`PASS ${dir}/tests/${name} — ${tail.slice(0, 120)}`)
    } else {
      failures.push(`${dir}/tests/${name} (exit ${result.status ?? 'signal'})`)
      console.log(`FAIL ${dir}/tests/${name} (exit ${result.status ?? 'signal'}) — ${tail.slice(0, 200)}`)
      for (const line of output.slice(-8)) console.log(`     ${line.slice(0, 240)}`)
    }
  }
}
const total = pass + failures.length
console.log(`\nfiles=${total} pass=${pass} fail=${failures.length}`)
if (failures.length) {
  console.log('failed:\n' + failures.join('\n'))
  process.exit(1)
}
