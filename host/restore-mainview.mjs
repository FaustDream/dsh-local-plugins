import { existsSync, copyFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const installRoot = process.argv[2] ?? 'C:/Users/Lynn/AppData/Local/Programs/DeepSeek Harness'
const resources = join(installRoot, 'resources')
const asar = join(resources, 'app.asar')
const moved = `${asar}.before-mainview`
const appDir = join(resources, 'app')
const main = join(appDir, 'lib', 'main.js')
const preload = join(appDir, 'lib', 'preload-app.cjs')
const cli = join(resources, 'runtime', 'cli', 'bin', 'dsh.cmd')

if (!existsSync(moved)) throw new Error(`no main-view patch archive found at ${moved}`)
for (const [target, backup] of [[main, `${main}.before-mainview`], [preload, `${preload}.before-mainview`], [cli, `${cli}.before-mainview`]]) {
  if (existsSync(backup)) {
    copyFileSync(backup, target)
    console.log(`restored ${target}`)
  }
}
renameSync(moved, asar)
console.log(`restored ${asar}`)
rmSync(appDir, { recursive: true, force: true })
console.log(`removed extracted app directory ${appDir}`)
console.log('main-view patch removed. Start DSH Desktop normally.')
