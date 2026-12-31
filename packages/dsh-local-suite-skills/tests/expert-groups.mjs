/**
 * 专家分组引擎测试：按相似性将技能归为单一专家，验证覆盖、唯一性、稳定性与中文文案。
 */
import { loadCore, loadFeature } from '../../dsh-local-suite/tests/test-kit.mjs'

const { hub } = loadCore()
const { api } = loadFeature('dsh-local-suite-skills', hub)
const { definitions, groupSkillsIntoExperts } = api.expertGroups

const results = []
const check = (name, pass, extra = '') => results.push(`${pass ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`)

const SAMPLE = [
  { name: 'cloudpivot-requirement-intake', description: '云枢开发需求确认与复杂需求分析，拆解表间关系、代码落点与逐表执行顺序。' },
  { name: 'cloudpivot-ztdh-rules', description: '云枢项目开发规范（ztdh 在线开发规则）：Java 业务规则 Handler、业务集成 SQL、表单前端 JS。' },
  { name: 'data-midplatform-sync', description: '数据中台同步到云枢：编写云枢取数业务规则并写入云枢表单。' },
  { name: 'h3yun-expert-rules', description: '氚云自我进化规则技能：氚云后端 C#、前端 JS、自定义接口与星链连接约定。' },
  { name: 'h3yun-real-user-test', description: '对具有本地代码的氚云应用执行端到端真实用户界面测试，核验审批与跨表回写。' },
  { name: 'data-midplatform-sync-h3yun', description: '数据中台同步到氚云的接收端开发：继承 H3.SmartForm.RestApiController，BulkCommit 提交。' },
  { name: 'dsh-doc', description: '查询 DSH 本体事实：功能、设置、插件、Agent 预设、工具与 Cordis API。' },
  { name: 'dsh-plugin-release', description: 'DSH 插件的上架、发版、日常更新与版本兼容维护全流程规范。' },
  { name: 'dsh-upgrade-plugin', description: 'DSH 升级后插件停止加载：查找、修复、重新启用或检查兼容性。' },
  { name: 'diagnose-windows-sandbox-acl', description: 'Windows 下 DSH 沙箱 ACL 异常诊断，修复工作区路径权限问题。' },
  { name: 'skill-audit-cleanup', description: '对 DSH Agent 本体加载的全部 Skills 做只读体检与安全减负规划。' },
  { name: 'upskill', description: '研究项目与智能体会话，提出最节省时间的技能、钩子和自动化方案并构建。' },
  { name: 'design-taste-frontend', description: '反模板化前端技能，单一设计系统、留白均衡、真实照片与微交互。' },
  { name: 'refactoring-ui', description: '面向 Web UI 的设计规则与诊断工具集，审查层级、布局、间距、排版与色彩。' },
  { name: 'ui-ux-pro-max', description: 'Web/移动端/桌面端 UI/UX 设计智能支持：配色、字体、响应式布局与无障碍。' },
  { name: 'extract-design-system', description: '从公开网站提取设计令牌 token：配色、字体、间距、圆角。' },
  { name: 'shadcn-ui', description: '关于集成和构建 shadcn/ui 组件应用的专家指导。' },
  { name: 'ui-craft-recipes', description: '现成界面提示词原文配方：排版硬规则、UI 微交互描述词组合包。' },
  { name: 'prototype', description: '做一次性原型来验证一个设计想法。' },
  { name: 'variant', description: '为正在开发的组件构建多个变体，帮助迭代并挑选其一。' },
  { name: 'state-machine', description: '在一次性页面上把组件的每一种状态连同模拟数据和切换器一起渲染出来。' },
  { name: 'break', description: '在临时页面上把所选组件渲染在所有可能到达它的场景下并压力测试。' },
  { name: 'logo-design', description: '专业的 Logo 与品牌标识设计：字标、字母组合标、几何 SVG 与配色。' },
  { name: 'iconpark', description: 'IconPark 图标库，用中英文关键词检索图标并导出 SVG。' },
  { name: 'spotkit', description: '生成极简抽象的 SVG 功能插图，适用于空状态与功能卡片配图。' },
  { name: 'explain-interface', description: '根据线上 URL 或截图讲解某个网站、视觉效果或动画是如何实现的。' },
  { name: 'clone-website', description: '将现有网页重建为可运行的本地代码，网站克隆与页面复刻。' },
  { name: 'agent-engineering-rules', description: '给 B 端或企业级 Agent 项目制定开发规范、初始化项目 AGENTS.md、重构需求与收紧验收。' },
  { name: 'grill-with-docs', description: '追问打磨方案，同时产出 ADR 与术语表。' },
  { name: 'project-goals', description: '用指标、基线、目标、护栏四要素定义可复现的成功标准。' },
  { name: 'empirical-research', description: '把提议改写成可证伪断言，先跑最便宜的检验，给出 adopt/adapt/reject/ask 结论。' },
  { name: 'design-principles', description: '加载项目 PRINCIPLES.md，用 5–9 条决策规则代替反复请示。' },
  { name: 'bcdp-browser', description: '驱动可见浏览器：导航、点击、填表、截图、读取页面数据与验证结果。' },
  { name: 'computer-use', description: '操作原生桌面应用：读取无障碍树、截图、窗口与输入动作。' },
  { name: 'office', description: '创建、读取、编辑与校验 Word、PowerPoint、Excel 文件，渲染 Office 与 PDF。' },
  { name: 'archify', description: '把需求、Mermaid 或代码可视化为架构图、工作流图、时序图与 ERD。' },
  { name: 'x-resource-index', description: '从 X 收藏的 202 项资源里按场景挑前端库、动效引擎、配色字体与提示词手册。' },
]

const EXPECTED = {
  'cloudpivot-requirement-intake': 'cloudpivot',
  'cloudpivot-ztdh-rules': 'cloudpivot',
  'data-midplatform-sync': 'cloudpivot',
  'h3yun-expert-rules': 'h3yun',
  'h3yun-real-user-test': 'h3yun',
  'data-midplatform-sync-h3yun': 'h3yun',
  'dsh-doc': 'dsh-plugin',
  'dsh-plugin-release': 'dsh-plugin',
  'dsh-upgrade-plugin': 'dsh-plugin',
  'diagnose-windows-sandbox-acl': 'dsh-plugin',
  'skill-audit-cleanup': 'dsh-plugin',
  'upskill': 'dsh-plugin',
  'design-taste-frontend': 'frontend-design',
  'refactoring-ui': 'frontend-design',
  'ui-ux-pro-max': 'frontend-design',
  'extract-design-system': 'frontend-design',
  'shadcn-ui': 'frontend-design',
  'ui-craft-recipes': 'frontend-design',
  'prototype': 'ui-prototype',
  'variant': 'ui-prototype',
  'state-machine': 'ui-prototype',
  'break': 'ui-prototype',
  'logo-design': 'brand-visual',
  'iconpark': 'brand-visual',
  'spotkit': 'brand-visual',
  'explain-interface': 'web-repro',
  'clone-website': 'web-repro',
  'agent-engineering-rules': 'product-method',
  'grill-with-docs': 'product-method',
  'project-goals': 'product-method',
  'empirical-research': 'product-method',
  'design-principles': 'product-method',
  'bcdp-browser': 'browser-automation',
  'computer-use': 'browser-automation',
}
const SINGLETONS = ['office', 'archify', 'x-resource-index']

const { experts, assignments } = groupSkillsIntoExperts(SAMPLE)
check('专家定义都是中文单一角色', definitions.length === 12 && definitions.every(
  d => /[\u3400-\u9fff]/.test(d.name) && /[\u3400-\u9fff]/.test(d.description) && typeof d.id === 'string',
))
check('单技能不建专家，且每个归组技能恰好归属一个专家', experts.every(expert => expert.skills.length >= 2)
  && assignments.size === Object.keys(EXPECTED).length
  && Object.entries(EXPECTED).every(([name, id]) => assignments.get(name) === id)
  && SINGLETONS.every(name => !assignments.has(name))
  && experts.reduce((sum, expert) => sum + expert.skills.length, 0) === assignments.size,
  `归组 ${assignments.size}/${SAMPLE.length} · 专家 ${experts.length}`)
check('专家分组无重复成员', (() => {
  const seen = new Set()
  for (const expert of experts) {
    for (const skill of expert.skills) {
      if (seen.has(skill.name)) return false
      seen.add(skill.name)
    }
  }
  return seen.size === assignments.size
})())
const wrong = Object.entries(EXPECTED).filter(([name, id]) => assignments.get(name) !== id)
check('现有技能按相似性分到预期专家', wrong.length === 0, wrong.map(([name, id]) => `${name} → ${assignments.get(name)} (期望 ${id})`).join('；'))
check('预设专家按定义顺序、自动专家置后且成员名稳定排序', (() => {
  const preset = experts.filter(expert => !expert.auto)
  const auto = experts.filter(expert => expert.auto)
  const ordered = preset.every((expert, index) => index === 0
    || definitions.findIndex(d => d.id === preset[index - 1].id) <= definitions.findIndex(d => d.id === expert.id))
  return ordered && experts.length === preset.length + auto.length
    && experts.every(expert => expert.skills.every((skill, i) => i === 0 || expert.skills[i - 1].name.localeCompare(skill.name) <= 0))
})())
const reversed = groupSkillsIntoExperts([...SAMPLE].reverse())
check('输入顺序不影响分组结果', JSON.stringify(reversed.assignments) === JSON.stringify(assignments))

const NEW_SKILLS = [
  { name: 'cloudpivot-workflow-builder', description: '云枢工作流配置与表单设计器前端脚本，业务规则 Handler。' },
  { name: 'h3yun-bulk-import', description: '氚云批量导入自定义接口，C# 后端 BulkCommit 提交。' },
  { name: 'ui-motion-recipes', description: '前端界面动效配方：弹簧动画、共享元素转场与磁吸按钮。' },
  { name: 'quantum-notes', description: '记录量子计算实验笔记的专用流程。' },
  { name: 'quantum-simulator', description: '记录量子计算模拟器实验笔记与参数。' },
]
const newResult = groupSkillsIntoExperts([...SAMPLE, ...NEW_SKILLS])
check('新装技能按相似性自动归组', newResult.assignments.get('cloudpivot-workflow-builder') === 'cloudpivot'
  && newResult.assignments.get('h3yun-bulk-import') === 'h3yun'
  && newResult.assignments.get('ui-motion-recipes') === 'frontend-design',
  JSON.stringify([...newResult.assignments]))
check('无相似专家的多个新技能自动聚成一个单一专家', String(newResult.assignments.get('quantum-notes') || '').startsWith('expert-other-')
  && newResult.assignments.get('quantum-simulator') === newResult.assignments.get('quantum-notes')
  && newResult.experts.every(expert => expert.skills.length >= 2 && /[\u3400-\u9fff]/.test(expert.name)),
  JSON.stringify([...newResult.assignments]))
check('自动聚类中的单技能不建专家', groupSkillsIntoExperts([
  { name: 'quantum-notes', description: '记录量子计算实验笔记的专用流程。' },
]).experts.length === 0)

const overrideResult = groupSkillsIntoExperts(SAMPLE, { overrides: { office: 'cloudpivot', 'unknown-skill': 'h3yun' } })
check('手工覆盖生效且非法覆盖被忽略', overrideResult.assignments.get('office') === 'cloudpivot'
  && !overrideResult.assignments.has('archify')
  && groupSkillsIntoExperts([]).experts.length === 0)

console.log(results.join('\n'))
process.exitCode = results.some(line => line.startsWith('FAIL')) ? 1 : 0
