// 校验 14 个组件包产物完整性：相对 import 都能解析到实体文件。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let bad = 0
for (const dir of fs.readdirSync(path.join(ROOT, 'packages')).filter(d => d.startsWith('dsh-local-suite'))) {
  const p = path.join(ROOT, 'packages', dir)
  const files = []
  ;(function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name)
      if (e.isDirectory()) { if (!['node_modules', '.git'].includes(e.name)) walk(f) }
      else if (/\.(js|mjs|cjs)$/.test(e.name)) files.push(f)
    }
  })(p)
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8')
    for (const m of src.matchAll(/^\s*import\s+.*?from\s*['"]\.\/([^'"]+)['"]/gm)) {
      if (!fs.existsSync(path.join(path.dirname(f), m[1]))) { console.log('MISSING', path.relative(ROOT, f), '->', m[1]); bad++ }
    }
  }
}
console.log(bad ? `${bad} UNRESOLVED` : 'ALL RELATIVE IMPORTS RESOLVE')
