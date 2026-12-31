/**
 * 按本机已安装技能的 frontmatter 生成专家分组清单，供人工核对分组合理性。
 * 运行时分组由 client.js 的 expertGroups.groupSkillsIntoExperts 动态计算，
 * 本脚本只输出当前技能集合的快照，不修改技能文件。
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCore, loadFeature } from '../packages/dsh-local-suite/tests/test-kit.mjs'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')

function parseScalar(value) {
  const text = String(value ?? '').trim()
  if (text.length >= 2 && (text.startsWith('"') && text.endsWith('"') || text.startsWith("'") && text.endsWith("'"))) {
    return text.slice(1, -1)
  }
  return text
}

function frontmatter(content) {
  const lines = content.split(/\r?\n/)
  if (lines[0]?.trim() !== '---') return {}
  const fields = {}
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index].trim() === '---') break
    const match = lines[index].match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/)
    if (match) fields[match[1]] = parseScalar(match[2])
  }
  return fields
}

function readDiskSkills() {
  const dir = join(homedir(), '.dsh', 'skills')
  if (!existsSync(dir)) return []
  const skills = []
  const seen = new Set()
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue
    const file = join(dir, entry.name, 'SKILL.md')
    if (!existsSync(file)) continue
    const fields = frontmatter(readFileSync(file, 'utf8'))
    const name = fields.name || entry.name
    if (seen.has(name)) continue
    seen.add(name)
    skills.push({
      name,
      description: fields.description || '',
      whenToUse: fields.whenToUse || fields['when-to-use'] || '',
      scope: 'global',
    })
  }
  return skills
}

// 内置技能不在 ~/.dsh/skills 目录下；用会话可见的中文描述补齐快照。
const BUILTIN_SKILLS = [
  { name: 'bcdp-browser', description: '通过 bcdp_* 工具驱动可见浏览器：导航、点击、填表、截图、读取页面数据、管理标签与验证结果。' },
  { name: 'computer-use', description: '操作原生桌面应用：读取无障碍树、截图、窗口与输入动作，调用前必须加载完整 API 与平台规则。' },
  { name: 'diagnose-windows-sandbox-acl', description: 'Windows 下 DSH 沙箱 ACL 异常诊断：检查路径及祖先权限并修复，用于工作区写入或读取被意外拒绝。' },
  { name: 'dsh-doc', description: '查询 DSH 本体事实：功能、设置、插件、Agent 预设、工具、Cordis API 与版本升级兼容。' },
  { name: 'dsh-upgrade-plugin', description: 'DSH 升级后插件失效排查：查找、修复、重新启用或检查 profile 插件与运行版本兼容性。' },
  { name: 'office', description: '创建、读取、编辑与校验 Word、PowerPoint、Excel 文件，渲染 Office 文件与 PDF，转换或重算。' },
]

const { hub } = loadCore()
const { api } = loadFeature('dsh-local-suite-skills', hub)
const skills = [...readDiskSkills(), ...BUILTIN_SKILLS].sort((a, b) => a.name.localeCompare(b.name))
const { experts, assignments } = api.expertGroups.groupSkillsIntoExperts(skills)

const lines = [
  '# 技能专家分组清单',
  '',
  '按技能名称、描述、触发条件与标签的文本相似性归组；一个技能只属于一个专家，每个专家是单一领域角色。',
  '',
  `共 ${skills.length} 项技能，${experts.length} 个单一专家。`,
  '',
  '| 专家 | 技能数 | 技能 |',
  '| --- | ---: | --- |',
]
for (const expert of experts) {
  lines.push(`| ${expert.name} | ${expert.skills.length} | ${expert.skills.map(skill => `\`${skill.name}\``).join('、')} |`)
}
lines.push('')
const assigned = new Set(assignments.keys())
const unassigned = skills.filter(skill => !assigned.has(skill.name))
if (unassigned.length > 0) {
  lines.push('未归组：' + unassigned.map(skill => `\`${skill.name}\``).join('、'))
  lines.push('')
}

const output = join(root, 'packages', 'dsh-local-suite-skills', 'docs', '专家分组清单.md')
writeFileSync(output, lines.join('\n'), 'utf8')
console.log(lines.join('\n'))
console.log(`\n已写入 ${output}`)
