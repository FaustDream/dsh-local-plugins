/** Structural tests for the arbitrary-folder Host route. No DSH required. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = readFileSync(path.join(root, 'host-folder-list.js'), 'utf8')
const index = readFileSync(path.join(root, 'index.js'), 'utf8')

const results = []
const check = (name, pass) => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}`)

check('route path is registered', source.includes("const PATH = '/api/local-suite/folder-list'") && source.includes('connection.fetch.register'))
check('requires an absolute path', source.includes('isAbsolute(raw)'))
check('verifies path through the composed filesystem', source.includes('processPathFromHostPath') && source.includes('ctx.fs.resolve') && source.includes('ctx.fs.stat'))
check('lists directory children', source.includes('ctx.fs.listDir'))
check('caps entries', source.includes('MAX_ENTRIES'))
check('host half mounts the folder-list module', index.includes("from './host-folder-list.js'") && index.includes("['folder-list', folderList]") && source.includes("'connection', 'fs'"))

console.log(results.join('\n'))
process.exitCode = results.some(r => r.startsWith('FAIL')) ? 1 : 0
