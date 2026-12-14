import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, copyFileSync, openSync, closeSync, readSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { patchMainJs, patchPreload, MAIN_VIEW_PATCH_VERSION } from './mainview-patch.mjs'

const DEFAULT_INSTALL = 'C:/Users/Lynn/AppData/Local/Programs/DeepSeek Harness'
const installRoot = process.argv[2] ?? DEFAULT_INSTALL
const resources = join(installRoot, 'resources')
const asarPath = join(resources, 'app.asar')
const movedAsar = `${asarPath}.before-mainview`
const scriptDir = dirname(fileURLToPath(import.meta.url))
const appDir = join(resources, 'app')
const mainPath = join(appDir, 'lib', 'main.js')
const preloadPath = join(appDir, 'lib', 'preload-app.cjs')
const markerPath = join(appDir, 'dsh-mainview-patch.json')
const cliShim = join(resources, 'runtime', 'cli', 'bin', 'dsh.cmd')
const cliBackup = `${cliShim}.before-mainview`
const MARKER = 'dsh-browser-hub: main-view patch'

function assertClosed() {
  if (process.env.DSH_MAINVIEW_SKIP_CLOSE_CHECK === '1') {
    console.warn('warning: DSH close check skipped (test mode)')
    return
  }
  try {
    const output = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      "Get-CimInstance Win32_Process -Filter \"Name='DeepSeek Harness.exe'\" | Select-Object -ExpandProperty ProcessId"],
      { encoding: 'utf8', windowsHide: true, timeout: 10000 })
    const pids = output.split(/\s+/).map(s => s.trim()).filter(Boolean)
    if (pids.length !== 0) throw new Error(`DSH Desktop is running (${pids.join(',')}). Close it, then run this installer from an external terminal.`)
  } catch (error) {
    if (error.message.includes('DSH Desktop is running')) throw error
    console.error(`process check unavailable: ${error.message}`)
  }
}

function readAsarHeader(asar) {
  const fd = openSync(asar, 'r')
  const prefix = Buffer.alloc(8)
  readSync(fd, prefix, 0, 8, 0)
  const headerSize = prefix.readUInt32LE(4)
  const blob = Buffer.alloc(headerSize - 8)
  readSync(fd, blob, 0, blob.length, 16)
  const text = blob.toString('utf8')
  const header = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  return { fd, header, contentBase: 8 + headerSize }
}

function extractAsar(asar, outDir) {
  const { fd, header, contentBase } = readAsarHeader(asar)
  const unpackedRoot = process.env.DSH_MAINVIEW_UNPACKED_ROOT ?? `${asar}.unpacked`
  let files = 0
  const walk = (node, prefix) => {
    for (const [name, entry] of Object.entries(node.files ?? {})) {
      const rel = prefix === '' ? name : `${prefix}/${name}`
      const target = join(outDir, ...rel.split('/'))
      if (entry.files) {
        mkdirSync(target, { recursive: true })
        walk(entry, rel)
        continue
      }
      mkdirSync(dirname(target), { recursive: true })
      if (entry.unpacked) {
        const source = join(unpackedRoot, ...rel.split('/'))
        if (!existsSync(source)) throw new Error(`unpacked entry is missing: ${source}`)
        copyFileSync(source, target)
      } else {
        const buffer = Buffer.alloc(entry.size)
        readSync(fd, buffer, 0, entry.size, contentBase + Number(entry.offset))
        writeFileSync(target, buffer)
      }
      files += 1
    }
  }
  try { walk(header, ''); return files } finally { closeSync(fd) }
}

function patchCli() {
  if (!existsSync(cliShim)) return 'launcher not present'
  const text = readFileSync(cliShim, 'utf8')
  if (text.includes(MARKER)) return 'already patched'
  if (!existsSync(cliBackup)) copyFileSync(cliShim, cliBackup)
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const setLocal = /^.*setlocal.*$/m.exec(text)
  const injection = [
    `rem ${MARKER} (resources/app when the main-view patch is installed,`,
    'rem resources/app.asar on a stock installation).',
    'set "DSH_APP=%~dp0..\\..\\..\\app"',
    'if not exist "%DSH_APP%\\dsh\\node_modules\\@deepseek-ai\\dsh-desktop-host\\lib\\cli.js" set "DSH_APP=%~dp0..\\..\\..\\app.asar"',
  ].join(eol)
  const next = setLocal === null ? `${injection}${eol}${text}` : text.replace(setLocal[0], `${setLocal[0]}${eol}${injection}`)
  writeFileSync(cliShim, next.replace(/%~dp0(?:\.\.\\)+app\.asar\\dsh\\/, '%DSH_APP%\\dsh\\'))
  return 'patched'
}

async function main() {
  assertClosed()
  if (!existsSync(asarPath) && existsSync(movedAsar)) {
    console.log('an older main-view patch is installed; restoring stock layout first')
    execFileSync(process.execPath, [join(scriptDir, 'restore-mainview.mjs'), installRoot], { stdio: 'inherit' })
  }
  if (!existsSync(asarPath)) throw new Error(`not a packed DSH install: ${asarPath} missing`)
  if (existsSync(movedAsar)) throw new Error(`restore left an unexpected archive at ${movedAsar}`)
  if (existsSync(markerPath)) throw new Error('main-view patch already installed')

  console.log(`extracting ${asarPath} ...`)
  const count = extractAsar(asarPath, appDir)
  console.log(`extracted ${count} files`)

  for (const [path, patch] of [[mainPath, patchMainJs], [preloadPath, patchPreload]]) {
    const source = readFileSync(path, 'utf8')
    const backup = `${path}.before-mainview`
    if (!existsSync(backup)) writeFileSync(backup, source)
    writeFileSync(path, patch(source))
  }

  writeFileSync(markerPath, JSON.stringify({
    marker: MARKER, version: MAIN_VIEW_PATCH_VERSION,
    installedAt: new Date().toISOString(), installRoot,
  }, null, 2))

  console.log(`CLI shim: ${patchCli()}`)
  renameSync(asarPath, movedAsar)
  console.log(`moved ${asarPath} -> ${movedAsar}`)
  console.log('main-view patch installed. Start DSH Desktop normally.')
}

main().catch(error => {
  console.error(error.stack ?? String(error))
  process.exitCode = 1
})
