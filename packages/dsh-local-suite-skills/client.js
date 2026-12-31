// dsh-local-suite-skills — client half (skills-manager).
window.__ModuleLoader__.load({
  id: 'dsh-local-suite-skills',
  factory(require) {
    const { suite, suiteReact, SuiteSwitch, GroupedSettings, SettingsTabBoundary, SettingsTabBody, getSuiteSwitches, getSuiteSwitch, setSuiteSwitch, subscribeSuiteSwitches, getDragSettings, setDragSettings, subscribeDragSettings, getReferenceCollapse, setReferenceCollapse, subscribeReferenceCollapse } = require('dsh-local-suite-hub')

    // ---- 专家分组引擎：按相似性把技能归成单一专家 ------------------------
    // 每个专家是一个独立、单一的领域角色，不组合多个专家；一个技能只归属一个专家。
    // 规则：先按专家画像与技能文本的余弦相似度 + 身份锚点命中打分，
    // 未达到阈值的技能再按两两文本相似度聚成「其他专家」，新装技能也能自动归组。
    const EXPERT_DEFINITIONS = Object.freeze([
      {
        id: 'cloudpivot',
        name: '云枢开发专家',
        description: '云枢需求确认、ztdh 在线开发规则、业务规则与数据中台取数落库。',
        anchors: ['cloudpivot', 'ztdh', 'yunshu'],
        terms: ['cloudpivot', '云枢', 'ztdh', 'yunshu', 'java handler', '业务规则', '业务集成 sql', 'check_code', 'dataplatformjobcalllog', '取数', '表单', '视图', '表间关系'],
      },
      {
        id: 'h3yun',
        name: '氚云开发专家',
        description: '氚云后端 C# 与自定义接口、自我进化规则、真机使用测试与中台接收端。',
        anchors: ['h3yun', '氚云'],
        terms: ['h3yun', '氚云', 'h3.smartform', 'bulkcommit', 'c#', '星链', '自定义接口', '真机', '使用测试', '跨表回写', '审批', '踩坑经验'],
      },
      {
        id: 'dsh-plugin',
        name: 'DSH 插件与维护专家',
        description: 'DSH 插件开发、发版与升级兼容、技能体检、沙箱诊断与自我提效。',
        anchors: ['dsh-', 'deepseek harness', '插件', 'diagnose-windows-sandbox-acl', 'upskill', 'skill-audit-cleanup'],
        terms: ['dsh', 'deepseek harness', '插件', 'plugin', 'cordis', '发版', '上架', '版本兼容', '升级', 'profile', 'sandbox', '沙箱', '技能体检', '减负', '归档', 'upskill', '钩子', 'hooks', '会话'],
      },
      {
        id: 'frontend-design',
        name: '前端设计与视觉专家',
        description: '页面设计方向、UI 诊断、设计系统、配色排版与组件库落地。',
        anchors: ['design-taste-frontend', 'refactoring-ui', 'ui-ux-pro-max', 'ui-craft-recipes', 'extract-design-system', 'shadcn-ui'],
        terms: ['ui', 'ux', '前端', '设计系统', 'design system', '配色', '排版', '间距', '圆角', '微交互', '无障碍', '响应式', 'shadcn', 'token', 'figma', '落地页', '样式'],
      },
      {
        id: 'ui-prototype',
        name: '界面原型与状态验证专家',
        description: '一次性原型、组件变体、状态枚举与压力测试。',
        anchors: ['prototype', 'variant', 'state-machine', 'break'],
        terms: ['prototype', '原型', 'variant', '变体', 'state-machine', '状态', '切换器', 'break', '压力测试', '组件渲染', '模拟数据', '迭代'],
      },
      {
        id: 'brand-visual',
        name: '品牌视觉与素材专家',
        description: 'Logo、图标库与功能插图等确定性视觉资产设计。',
        anchors: ['logo-design', 'iconpark', 'spotkit'],
        terms: ['logo', '品牌', '标识', 'wordmark', 'monogram', 'iconpark', '图标', 'svg', 'spotkit', '插图', '插画', 'empty-state'],
      },
      {
        id: 'web-repro',
        name: '网页解析与复刻专家',
        description: '线上页面实现原理讲解与本地代码复刻还原。',
        anchors: ['explain-interface', 'clone-website'],
        terms: ['explain-interface', '讲解', 'clone-website', '复刻', '克隆', '还原', '逆向还原', '网站重建', 'framer', '响应式布局'],
      },
      {
        id: 'product-method',
        name: '需求与产品方法专家',
        description: '需求打磨、项目规范、成功指标、实证研究与决策原则。',
        anchors: ['agent-engineering-rules', 'grill-with-docs', 'project-goals', 'empirical-research', 'design-principles'],
        terms: ['agent-engineering-rules', 'agents.md', 'reframe', 'sharpen', '验收', '铁律', 'grill-with-docs', 'adr', '术语表', 'project-goals', '指标', '基线', '护栏', 'empirical-research', '实证', '可证伪', 'design-principles', 'principles.md', '决策规则', '方案取舍', '需求'],
      },
      {
        id: 'browser-automation',
        name: '浏览器与桌面自动化专家',
        description: '真实浏览器与桌面 GUI 的观察、点击、输入和验证。',
        anchors: ['bcdp-browser', 'computer-use', 'cua'],
        terms: ['bcdp', 'browser', '浏览器', 'computer-use', '桌面', 'cua', 'accessibility', '无障碍树', '截图', '点击', '输入'],
      },
      {
        id: 'office-docs',
        name: '办公文档专家',
        description: 'Word、PowerPoint、Excel 文档创建、读取、编辑、渲染与转换。',
        anchors: ['office'],
        terms: ['office', 'word', 'powerpoint', 'excel', 'docx', 'pptx', 'xlsx', 'pdf', '文档渲染', '重算'],
      },
      {
        id: 'architecture-viz',
        name: '架构可视化专家',
        description: '架构图、工作流、时序图、数据流与 ERD 等图表可视化。',
        anchors: ['archify'],
        terms: ['archify', '架构图', '工作流图', '时序图', '数据流图', '实体关系图', 'mermaid', '类图', '状态图', '可视化', '画布'],
      },
      {
        id: 'resource-index',
        name: '资源检索专家',
        description: '从 X 收藏资源中按场景检索前端库、动效、配色与提示词手册。',
        anchors: ['x-resource-index'],
        terms: ['x-resource-index', 'x 收藏', '收藏', '场景路由', '提示词速查', '第三方插件风险', '动效引擎'],
      },
    ])

    function expertFeatures(text, weight) {
      const features = new Map()
      const add = (token, value) => { features.set(token, (features.get(token) || 0) + value) }
      const normalized = String(text || '').toLowerCase()
      for (const word of normalized.match(/[a-z0-9]+/g) || []) {
        if (word.length >= 2) add(word, weight * (word.length >= 4 ? 1.5 : 1))
      }
      for (const run of normalized.match(/[\u3400-\u9fff]+/g) || []) {
        if (run.length === 1) add(run, weight * 0.5)
        for (let index = 0; index + 1 < run.length; index += 1) add(run.slice(index, index + 2), weight)
      }
      return features
    }
    function mergeFeatures(target, source, factor = 1) {
      for (const [token, value] of source) target.set(token, (target.get(token) || 0) + value * factor)
      return target
    }
    function skillFeatures(skill, withMeta = false) {
      const vector = expertFeatures(skill.name, 4)
      mergeFeatures(vector, expertFeatures(skill.description, 1), 1)
      mergeFeatures(vector, expertFeatures(skill.whenToUse, 0.8), 1)
      if (withMeta) {
        mergeFeatures(vector, expertFeatures(Array.isArray(skill.tags) ? skill.tags.join(' ') : '', 1.5), 1)
        mergeFeatures(vector, expertFeatures(skill.note, 1.5), 1)
      }
      return vector
    }
    function expertFeaturesOf(definition) {
      const vector = expertFeatures(definition.name, 3)
      mergeFeatures(vector, expertFeatures(definition.description, 1.2), 1)
      mergeFeatures(vector, expertFeatures(definition.terms.join(' '), 1.4), 1)
      return vector
    }
    function cosineSimilarity(left, right) {
      let dot = 0
      let normLeft = 0
      let normRight = 0
      for (const [token, value] of left) normLeft += value * value
      for (const [token, value] of right) normRight += value * value
      if (normLeft === 0 || normRight === 0) return 0
      for (const [token, value] of left) {
        const other = right.get(token)
        if (other) dot += value * other
      }
      return dot / Math.sqrt(normLeft * normRight)
    }
    function anchorHit(skill, definition) {
      const name = String(skill.name || '').toLowerCase()
      const description = String(skill.description || '').toLowerCase()
      for (const anchor of definition.anchors) {
        if (name.includes(anchor)) return 1
        if (description.includes(anchor)) return 0.4
      }
      return 0
    }
    function expertScore(skill, definition, definitionVector) {
      return cosineSimilarity(skillFeatures(skill, true), definitionVector) + 0.35 * anchorHit(skill, definition)
    }

    // 兜底：把没有命中任何预设专家的技能按文本相似度聚成单一专家。
    function clusterRemaining(skills, withMeta, minMembers) {
      const vectors = new Map(skills.map(skill => [skill.name, skillFeatures(skill, withMeta)]))
      const clusters = []
      for (const skill of skills) {
        let best = null
        let bestScore = 0.16
        for (const cluster of clusters) {
          const similarity = Math.max(...cluster.map(member => cosineSimilarity(vectors.get(skill.name), vectors.get(member.name))))
          if (similarity > bestScore) { bestScore = similarity; best = cluster }
        }
        if (best) best.push(skill)
        else clusters.push([skill])
      }
      return clusters
        .filter(members => members.length >= minMembers)
        .map((members, index) => {
          const words = new Map()
          for (const skill of members) {
            for (const [token, value] of vectors.get(skill.name)) {
              if (token.length >= 3 || /[\u3400-\u9fff]/.test(token)) words.set(token, (words.get(token) || 0) + value)
            }
          }
          const top = [...words.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([token]) => token)
          return {
            id: `expert-other-${index + 1}`,
            name: `其他专家 ${index + 1}`,
            description: `由 ${members.length} 项相似技能自动归组：${top.join('、') || '未分类'}。`,
            auto: true,
            skills: members,
          }
      })
    }

    function groupSkillsIntoExperts(skills, options = {}) {
      const definitions = Array.isArray(options.definitions) ? options.definitions : EXPERT_DEFINITIONS
      const overrideMap = options.overrides !== null && typeof options.overrides === 'object' ? options.overrides : {}
      const withMeta = options.withMeta !== false
      const rawMin = Number(options.minMembers)
      const minMembers = Number.isFinite(rawMin) ? Math.max(1, Math.round(rawMin)) : 2
      const vectors = new Map(definitions.map(definition => [definition.id, expertFeaturesOf(definition)]))
      const buckets = new Map(definitions.map(definition => [definition.id, []]))
      const remaining = []
      const assignments = new Map()
      for (const skill of Array.isArray(skills) ? skills : []) {
        if (!skill || typeof skill.name !== 'string' || skill.name === '') continue
        const forced = typeof overrideMap[skill.name] === 'string' ? overrideMap[skill.name] : ''
        if (forced !== '') {
          if (buckets.has(forced)) {
            buckets.get(forced).push(skill)
            continue
          }
        }
        let best = null
        let bestScore = 0
        let secondScore = 0
        for (const definition of definitions) {
          const score = expertScore(skill, definition, vectors.get(definition.id))
          if (score > bestScore) {
            secondScore = bestScore
            bestScore = score
            best = definition
          } else if (score > secondScore) {
            secondScore = score
          }
        }
        // 短描述技能的余弦值整体偏低，用较低阈值 + 相对优势判定，
        // 既容纳简短技能，也不把无关技能硬塞进某个预设专家。
        if (best && bestScore >= 0.08 && (bestScore - secondScore >= 0.02 || bestScore >= secondScore * 1.5)) {
          buckets.get(best.id).push(skill)
        } else {
          remaining.push(skill)
        }
      }
      const experts = definitions
        .filter(definition => buckets.get(definition.id).length >= minMembers)
        .map(definition => ({
          id: definition.id,
          name: definition.name,
          description: definition.description,
          auto: false,
          skills: buckets.get(definition.id).sort((a, b) => a.name.localeCompare(b.name)),
        }))
      for (const cluster of clusterRemaining(remaining, withMeta, minMembers)) {
        experts.push(cluster)
      }
      for (const expert of experts) {
        for (const skill of expert.skills) assignments.set(skill.name, expert.id)
      }
      return { experts, assignments }
    }

    const EXPERT_GROUPS_API = Object.freeze({
      definitions: EXPERT_DEFINITIONS,
      groupSkillsIntoExperts,
      expertScore,
      skillFeatures,
      expertFeaturesOf,
    })
    if (suite && typeof suite === 'object') suite.expertGroups = EXPERT_GROUPS_API

    // ---- feature: skills-manager ----
    function make_skills(require, suite) {

    const React = require('react')
    const h = React.createElement
    const { createPortal } = require('react-dom') || {}
    const { useState, useEffect, useMemo, useSyncExternalStore, useRef } = React

    const NS = 'local-suite-skills'
    const SETTINGS_KEY = 'dsh-local-suite:skills:v1'
    const SKILL_DEFAULTS = Object.freeze({
      tabEnabled: true,
      composerEnabled: true,
      expertMode: true,
      pageSize: 50,
      defaultFilter: 'all',
      defaultScope: 'all',
      defaultSort: 'name',
      showPath: true,
      showSource: true,
      confirmDanger: true,
      autoRefresh: false,
      refreshSeconds: 30,
      includeNoPath: true,
      hiddenMcp: [],
      mcpOrder: [],
      meta: {},
    })

    const dictionaries = {
      zh: {
        tab: '技能',
        title: '本地技能管理',
        desc: '列出所有已发现的 DSH 技能；可搜索、筛选、收藏、启停、预览、编辑、新建或删除。',
        refresh: '刷新',
        create: '新建技能',
        addSkill: '添加技能',
        createHint: '在可写技能根目录新建 SKILL.md',
        fromMarketHint: '48 条精选、GitHub 仓库、JSON 目录与 SkillsMP',
        manageReposHint: '添加仓库地址与 SkillsMP API Key',
        marketTitle: '技能市场',
        marketDesc: '从 GitHub 仓库、第三方目录或 SkillsMP 发现并安装技能，安装前可预览正文。',
        backToSkills: '返回已安装',
        fromMarket: '从仓库 / 市场安装',
        manageRepos: '管理技能仓库',
        marketSearch: '搜索技能名称、描述或来源',
        sourceCurated: '精选',
        sourceZh: '中文榜 TOP100',
        sourceGithub: 'GitHub 仓库',
        sourceCatalog: 'JSON 目录',
        sourceSkillsmp: 'SkillsMP',
        sourceAll: '全部',
        sourceZhAll: '中文技能',
        sourceMine: '我的来源',
        categoryAll: '全部类别',
        noDescription: '暂无描述',
        install: '安装',
        installed: '已安装',
        preview: '预览',
        previewTitle: '预览技能',
        installAsk: '安装技能「{name}」到 ~/.dsh/skills？来源：{source}',
        installSuccess: '已安装：{name}',
        repoAdd: '添加',
        repoRemove: '移除',
        repoPlaceholder: 'owner/repo 或 https://.../catalog.json',
        repoManageDesc: '添加 GitHub 仓库（owner/repo）或返回技能列表的 JSON 目录地址；可选填写 SkillsMP API Key 启用全量搜索。',
        skillsmpKey: 'SkillsMP API Key（可选）',
        githubToken: 'GitHub Token（可选，提高接口限额）',
        repoListEmpty: '尚未添加仓库，当前只显示内置精选目录。',
        marketEmpty: '没有找到匹配的技能',
        marketErrors: '部分来源读取失败：{errors}',
        repoInputInvalid: '请填写 owner/repo 或以 https:// 开头的目录地址',
        presetRepos: '热门仓库一键添加',
        presetHint: '社区高星仓库与中文技能仓库，点击即可加入来源',
        presetAdded: '已添加',
        zhSiteHint: '内置 Skills 中文站 TOP 100（中文说明 + 安装量）',
        loading: '读取技能中…',
        loadFailed: '无法读取技能清单',
        empty: '没有符合条件的技能',
        search: '搜索名称、描述、路径、范围、标签或备注',
        source: '来源',
        scope: '技能范围',
        scopeAll: '全部范围',
        scopeProject: '项目技能',
        scopeGlobal: '全局技能',
        scopeHintAll: '全部范围：各工作区的项目技能 + 全局技能',
        scopeHintProject: '项目技能：只扫描各工作区下的 .dsh/skills 与 .agents/skills，显示路径；引用时仅对应工作区的会话可见',
        scopeHintGlobal: '全局技能：~/.dsh/skills、~/.agents/skills 与内置技能，对所有项目生效',
        currentProject: '当前会话工作区：{cwd} · {count} 个技能',
        projectBadge: '项目',
        globalBadge: '全局',
        currentBadge: '当前',
        byScope: '按范围',
        state: '状态',
        stateFilter: '状态筛选',
        sort: '排序',
        filters: '筛选',
        all: '全部技能',
        favorites: '已收藏',
        model: '模型可调用',
        user: '用户可调用',
        userOnly: '仅用户调用',
        disabled: '已停用',
        nameAsc: '名称 A → Z',
        nameDesc: '名称 Z → A',
        bySource: '按来源',
        modelBadge: '模型',
        userBadge: '用户',
        userOnlyBadge: '仅用户',
        stats: '共 {total} 项 · 项目 {project} · 全局 {global} · 模型 {model} · 用户 {user} · 收藏 {favorites}',
        prev: '上一页',
        next: '下一页',
        page: '第 {page} / {pages} 页',
        detail: '详情',
        openDir: '打开目录',
        copyName: '复制名称',
        copyPath: '复制路径',
        enableModel: '启用模型调用',
        disableModel: '停用模型调用',
        enableUser: '启用用户调用',
        disableUser: '停用用户调用',
        duplicate: '复制为新技能',
        delete: '删除',
        more: '更多操作',
        saveMeta: '保存标签/备注',
        favorite: '收藏',
        unfavorite: '取消收藏',
        tags: '标签（逗号分隔）',
        note: '备注',
        body: '技能正文（SKILL.md）',
        save: '保存正文',
        saved: '已保存',
        copied: '已复制：{text}',
        toggled: '已更新调用开关',
        toggleFailed: '更新调用开关失败',
        created: '技能已创建',
        duplicated: '技能已复制',
        deleted: '技能已删除',
        actionFailed: '操作失败：{error}',
        deleteAskSafe: '确定删除技能文件「{name}」？会先生成 .bak 备份，并可从通知里恢复。',
        restore: '从备份恢复',
        restored: '备份已恢复',
        invalidName: '技能名必须是小写字母、数字和连字符。',
        readOnly: '该技能来源只读，不能修改。',
        notFound: '技能文件不存在或已移动。',
        conflict: '技能文件已被其他改动更新或已同名存在，请刷新后重试。',
        noChange: '调用开关没有变化。',
        noEditableRoot: '没有可写入的技能根目录。',
        tooLarge: '技能文件过大，无法预览。',
        clearFilters: '清除筛选',
        discardAsk: '正文有未保存的修改，仍要关闭吗？',
        newName: '新技能名称（kebab-case）',
        newDesc: '描述',
        root: '保存位置',
        cancel: '取消',
        close: '关闭',
        confirm: '确定',
        noFile: '该技能没有本地文件，无法编辑或删除。',
        incomplete: '部分技能来源未能完成发现，下面只显示已确认的技能。可点「刷新」重试。',
        lastRefresh: '上次刷新：{time}',
        issue: '需检查',
        duplicateName: '同名技能',
        backupDone: '修改前已生成 .bak 备份',
        settingsNav: '技能功能',
        settingsDesc: '这里设置的是「技能管理标签」本身的行为，不是管理某个技能。',
        tabEnabled: '显示插件页「技能」标签',
        tabEnabledHint: '关闭后插件页不再显示该标签，设置仍保留。',
        expertMode: '启用专家模式',
        expertModeHint: '按技能相似性组成单一专家：每个专家是独立的领域角色，一次载入组内技能；不足 2 项相似技能的保持普通技能。',
        expertsTitle: '专家分组',
        expertsDesc: '按相似性组成的单一专家，点击技能标签可查看正文；单技能不建专家。',
        expertTab: '专家分组',
        skillListTab: '技能列表',
        expertSearch: '搜索专家名称、说明或成员技能',
        expertSkillCount: '{count} 项技能',
        expertUngrouped: '其余 {count} 项技能没有相似同伴，保持普通技能。',
        pickerTabExperts: '专家',
        expertHint: '单选一个专家，自动写入组内全部 /技能名；再点一次取消。',
        expertSelected: '已载入专家「{name}」',
        expertCleared: '已移除专家技能',
        pageSize: '每页显示条数',
        defaultFilter: '默认状态筛选',
        defaultScope: '默认范围筛选',
        defaultSort: '默认排序',
        showPath: '显示文件路径',
        showSource: '显示来源',
        confirmDanger: '删除前二次确认',
        autoRefresh: '自动刷新技能列表',
        refreshSeconds: '自动刷新间隔（秒）',
        includeNoPath: '显示无本地文件的技能',
        composerEnabled: '会话框显示技能与连接选择器',
        composerEnabledHint: '在会话框右侧显示选择器：技能可多选并以 /技能名 写入输入框，自定义 MCP 可启停、拖动排序、隐藏或选中后写入调用要求。',
        pickerTitle: '选择技能与连接',
        pickerTabSkills: '技能',
        pickerTabConnectors: '连接',
        pickerHint: '多选后自动写入 /技能名',
        pickerSearch: '搜索技能名称或描述',
        pickerEmpty: '没有可调用的技能',
        pickerLoading: '读取技能中…',
        pickerError: '读取技能失败',
        pickerClear: '清空',
        pickerRefresh: '刷新列表',
        pickerDone: '完成',
        pickerAll: '全部',
        pickerProject: '当前项目',
        selectedCount: '已选 {count} 项',
        connectorSearch: '搜索连接名称或类型',
        connectorEmpty: '没有匹配的连接',
        connectorLoading: '读取连接中…',
        connectorError: '读取连接失败',
        connectorHint: '拖动手柄排序；勾选已开启的 MCP 写入调用要求，开关全局生效',
        connectorCustom: '自定义 MCP',
        connectorBadgeCustom: 'MCP',
        connectorEnabled: '已开启',
        connectorDisabled: '已关闭',
        connectorFailed: '启动失败',
        connectorEnable: '启用',
        connectorDisable: '停用',
        connectorEnableLabel: '启用连接 {name}',
        connectorDisableLabel: '停用连接 {name}',
        connectorStdioAsk: '启用「{name}」会在本机运行该 MCP 命令，确认启用吗？',
        connectorToggledOn: '已启用连接：{name}',
        connectorToggledOff: '已停用连接：{name}',
        connectorToggleFailed: '切换连接失败：{error}',
        connectorUnavailable: '当前环境未提供连接器服务',
        connectorNotEditable: '该连接来自组合配置，不能在会话框中切换',
        connectorSelectLabel: '选择连接 {name}',
        connectorDeselectLabel: '取消选择连接 {name}',
        connectorSelectBadge: '已选调用',
        connectorSelectNeedsOn: '先开启连接再选择',
        connectorSelectedNotice: '已把调用要求写入会话框',
        connectorDeselectedNotice: '已从会话框移除调用要求',
        connectorHide: '隐藏',
        connectorUnhide: '取消隐藏',
        connectorHiddenBadge: '已隐藏',
        connectorHideLabel: '隐藏连接 {name}',
        connectorUnhideLabel: '取消隐藏连接 {name}',
        connectorShowHidden: '显示隐藏项（{count}）',
        connectorCollapseHidden: '收起隐藏项',
        connectorMoveHint: '拖动调整顺序，常用置前；聚焦后按 ↑ / ↓ 移动',
        connectorMoveLabel: '调整连接 {name} 的顺序',
        reset: '恢复默认',
      },
      en: {
        tab: 'Skills',
        title: 'Local skill manager',
        desc: 'Lists every discovered DSH skill. Search, filter, favorite, tag, toggle, preview, edit, create and delete from one place.',
        refresh: 'Refresh',
        create: 'New skill',
        addSkill: 'Add skill',
        createHint: 'Create a SKILL.md in a writable skill root',
        fromMarketHint: 'Curated catalog, GitHub repos, JSON catalogs and SkillsMP',
        manageReposHint: 'Add repository URLs and a SkillsMP API key',
        marketTitle: 'Skill marketplace',
        marketDesc: 'Discover and install skills from GitHub repos, third-party catalogs or SkillsMP, with preview before install.',
        backToSkills: 'Back to installed',
        fromMarket: 'Install from repo / marketplace',
        manageRepos: 'Manage skill repositories',
        marketSearch: 'Search skill name, description or source',
        sourceCurated: 'Curated',
        sourceZh: 'Chinese TOP 100',
        sourceGithub: 'GitHub repos',
        sourceCatalog: 'JSON catalogs',
        sourceSkillsmp: 'SkillsMP',
        sourceAll: 'All',
        sourceZhAll: 'Chinese skills',
        sourceMine: 'My sources',
        categoryAll: 'All categories',
        noDescription: 'No description',
        install: 'Install',
        installed: 'Installed',
        preview: 'Preview',
        previewTitle: 'Preview skill',
        installAsk: 'Install skill "{name}" into ~/.dsh/skills? Source: {source}',
        installSuccess: 'Installed: {name}',
        repoAdd: 'Add',
        repoRemove: 'Remove',
        repoPlaceholder: 'owner/repo or https://.../catalog.json',
        repoManageDesc: 'Add GitHub repos (owner/repo) or JSON catalog URLs that return a skill list; optionally add a SkillsMP API key for full search.',
        skillsmpKey: 'SkillsMP API key (optional)',
        githubToken: 'GitHub token (optional, raises API rate limit)',
        repoListEmpty: 'No repositories added yet. Only the built-in curated catalog is shown.',
        marketEmpty: 'No matching skills found',
        marketErrors: 'Some sources failed: {errors}',
        repoInputInvalid: 'Enter owner/repo or an https:// catalog URL',
        presetRepos: 'One-click popular repos',
        presetHint: 'Community top-starred and Chinese skill repos, click to enable',
        presetAdded: 'Added',
        zhSiteHint: 'Built-in Skills Chinese TOP 100 (Chinese summaries + install counts)',
        loading: 'Loading skills…',
        loadFailed: 'Could not load the skill list',
        empty: 'No matching skills',
        search: 'Search name, description, path, scope, tags or notes',
        source: 'Source',
        scope: 'Skill scope',
        scopeAll: 'All scopes',
        scopeProject: 'Project skills',
        scopeGlobal: 'Global skills',
        scopeHintAll: 'All scopes: project skills from every workspace + global skills',
        scopeHintProject: 'Project skills: only .dsh/skills and .agents/skills under each workspace, with paths shown; invocable only by sessions of that workspace',
        scopeHintGlobal: 'Global skills: ~/.dsh/skills, ~/.agents/skills and bundled skills, active for every project',
        currentProject: 'Current session workspace: {cwd} · {count} skills',
        projectBadge: 'project',
        globalBadge: 'global',
        currentBadge: 'current',
        byScope: 'By scope',
        state: 'State',
        stateFilter: 'State filter',
        sort: 'Sort',
        filters: 'Filters',
        all: 'All skills',
        favorites: 'Favorites',
        model: 'Model-invocable',
        user: 'User-invocable',
        userOnly: 'User-only',
        disabled: 'Disabled',
        nameAsc: 'Name A → Z',
        nameDesc: 'Name Z → A',
        bySource: 'By source',
        modelBadge: 'model',
        userBadge: 'user',
        userOnlyBadge: 'user only',
        stats: '{total} total · {project} project · {global} global · {model} model · {user} user · {favorites} favorites',
        prev: 'Previous',
        next: 'Next',
        page: 'Page {page} / {pages}',
        detail: 'Details',
        openDir: 'Open folder',
        copyName: 'Copy name',
        copyPath: 'Copy path',
        enableModel: 'Enable model invocation',
        disableModel: 'Disable model invocation',
        enableUser: 'Enable user invocation',
        disableUser: 'Disable user invocation',
        duplicate: 'Duplicate as new skill',
        delete: 'Delete',
        more: 'More actions',
        saveMeta: 'Save tags & note',
        favorite: 'Favorite',
        unfavorite: 'Unfavorite',
        tags: 'Tags (comma-separated)',
        note: 'Note',
        body: 'Skill body (SKILL.md)',
        save: 'Save body',
        saved: 'Saved',
        copied: 'Copied: {text}',
        toggled: 'Invocation flags updated',
        toggleFailed: 'Could not update invocation flags',
        created: 'Skill created',
        duplicated: 'Skill duplicated',
        deleted: 'Skill deleted',
        actionFailed: 'Action failed: {error}',
        deleteAskSafe: 'Delete the skill file “{name}”? A .bak copy will be saved first and can be restored from the notice.',
        restore: 'Restore from backup',
        restored: 'Backup restored',
        invalidName: 'Skill names must use lowercase letters, digits and hyphens.',
        readOnly: 'This skill source is read-only and cannot be modified.',
        notFound: 'The skill file is missing or has moved.',
        conflict: 'The skill changed elsewhere or the name already exists. Refresh and try again.',
        noChange: 'The invocation flags were already in that state.',
        noEditableRoot: 'No writable skill root is available.',
        tooLarge: 'This skill file is too large to preview.',
        clearFilters: 'Clear filters',
        discardAsk: 'The body has unsaved changes. Close anyway?',
        newName: 'New skill name (kebab-case)',
        newDesc: 'Description',
        root: 'Save location',
        cancel: 'Cancel',
        close: 'Close',
        confirm: 'Confirm',
        noFile: 'This skill has no local file, so it cannot be edited or deleted.',
        incomplete: 'Some skill sources could not be fully discovered. Only confirmed skills are shown. Click Refresh to retry.',
        lastRefresh: 'Last refresh: {time}',
        issue: 'Needs review',
        duplicateName: 'Duplicate name',
        backupDone: 'A .bak copy was saved before the change',
        settingsNav: 'Skill feature',
        settingsDesc: 'These options configure the Skills management tab itself, not an individual skill.',
        tabEnabled: 'Show the Skills tab in Plugins',
        tabEnabledHint: 'Turn off to hide the tab; settings are kept.',
        expertMode: 'Enable expert mode',
        expertModeHint: 'Group similar skills into single experts. Each expert is one domain role and loads its skills together; skills without a similar peer stay independent.',
        expertsTitle: 'Expert groups',
        expertsDesc: 'Single experts formed by skill similarity. Click a skill tag to read its body; single-skill experts are omitted.',
        expertTab: 'Expert groups',
        skillListTab: 'Skill list',
        expertSearch: 'Search expert name, description or member skills',
        expertSkillCount: '{count} skills',
        expertUngrouped: '{count} other skills have no similar peer and remain standalone.',
        pickerTabExperts: 'Experts',
        expertHint: 'Pick one expert to insert all its /name tokens; click again to clear.',
        expertSelected: 'Loaded expert "{name}"',
        expertCleared: 'Expert skills removed',
        pageSize: 'Rows per page',
        defaultFilter: 'Default state filter',
        defaultScope: 'Default scope filter',
        defaultSort: 'Default sort',
        showPath: 'Show file paths',
        showSource: 'Show source',
        confirmDanger: 'Confirm before deleting',
        autoRefresh: 'Refresh the skill list automatically',
        refreshSeconds: 'Auto-refresh interval (seconds)',
        includeNoPath: 'Include skills without a local file',
        composerEnabled: 'Show skills & connections picker in the composer',
        composerEnabledHint: 'Show the picker on the right side of the composer: insert /name tokens for skills, switch, reorder or hide custom MCP servers, and select MCPs to add call requests.',
        pickerTitle: 'Choose skills & connections',
        pickerTabSkills: 'Skills',
        pickerTabConnectors: 'Connections',
        pickerHint: 'Multiple choices insert /name tokens',
        pickerSearch: 'Search skill names or descriptions',
        pickerEmpty: 'No invocable skills',
        pickerLoading: 'Loading skills…',
        pickerError: 'Could not load skills',
        pickerClear: 'Clear',
        pickerRefresh: 'Refresh list',
        pickerDone: 'Done',
        pickerAll: 'All',
        pickerProject: 'Current project',
        selectedCount: '{count} selected',
        connectorSearch: 'Search connection names or types',
        connectorEmpty: 'No matching connections',
        connectorLoading: 'Loading connections…',
        connectorError: 'Could not load connections',
        connectorHint: 'Drag to reorder; selected MCPs add a call request; switches are global',
        connectorCustom: 'Custom MCP',
        connectorBadgeCustom: 'MCP',
        connectorEnabled: 'On',
        connectorDisabled: 'Off',
        connectorFailed: 'Failed',
        connectorEnable: 'Enable',
        connectorDisable: 'Disable',
        connectorEnableLabel: 'Enable connection {name}',
        connectorDisableLabel: 'Disable connection {name}',
        connectorStdioAsk: 'Enabling "{name}" runs this MCP command on your computer. Enable it?',
        connectorToggledOn: 'Enabled: {name}',
        connectorToggledOff: 'Disabled: {name}',
        connectorToggleFailed: 'Could not switch connection: {error}',
        connectorUnavailable: 'Connections are not available in this environment',
        connectorNotEditable: 'This connection comes from composed config and cannot be switched here',
        connectorSelectLabel: 'Select connection {name}',
        connectorDeselectLabel: 'Deselect connection {name}',
        connectorSelectBadge: 'Selected',
        connectorSelectNeedsOn: 'Turn on the connection before selecting it',
        connectorSelectedNotice: 'Call request added to the composer',
        connectorDeselectedNotice: 'Call request removed from the composer',
        connectorHide: 'Hide',
        connectorUnhide: 'Unhide',
        connectorHiddenBadge: 'Hidden',
        connectorHideLabel: 'Hide connection {name}',
        connectorUnhideLabel: 'Unhide connection {name}',
        connectorShowHidden: 'Show hidden ({count})',
        connectorCollapseHidden: 'Collapse hidden',
        connectorMoveHint: 'Drag to reorder, favorite first; focus and press ↑ / ↓ to move',
        connectorMoveLabel: 'Reorder connection {name}',
        reset: 'Restore defaults',
      },
    }

    function normalizeSkillSettings(raw) {
      const value = raw !== null && typeof raw === 'object' ? raw : {}
      const pageSize = Number(value.pageSize)
      const refreshSeconds = Number(value.refreshSeconds)
      const filters = ['all', 'favorites', 'model', 'user', 'userOnly', 'disabled']
      const scopes = ['all', 'project', 'global']
      const sorts = ['name', 'nameDesc', 'source', 'scope']
      return {
        tabEnabled: value.tabEnabled !== false,
        composerEnabled: value.composerEnabled !== false,
        expertMode: value.expertMode !== false,
        pageSize: Number.isFinite(pageSize) ? Math.max(10, Math.min(200, Math.round(pageSize))) : SKILL_DEFAULTS.pageSize,
        defaultFilter: filters.includes(value.defaultFilter) ? value.defaultFilter : SKILL_DEFAULTS.defaultFilter,
        defaultScope: scopes.includes(value.defaultScope) ? value.defaultScope : SKILL_DEFAULTS.defaultScope,
        defaultSort: sorts.includes(value.defaultSort) ? value.defaultSort : SKILL_DEFAULTS.defaultSort,
        showPath: value.showPath !== false,
        showSource: value.showSource !== false,
        confirmDanger: value.confirmDanger !== false,
        autoRefresh: value.autoRefresh === true,
        refreshSeconds: Number.isFinite(refreshSeconds) ? Math.max(5, Math.min(3600, Math.round(refreshSeconds))) : SKILL_DEFAULTS.refreshSeconds,
        includeNoPath: value.includeNoPath !== false,
        hiddenMcp: Array.isArray(value.hiddenMcp)
          ? [...new Set(value.hiddenMcp.filter(id => typeof id === 'string' && id.trim() !== '').map(id => id.trim()))].slice(0, 200)
          : [],
        mcpOrder: Array.isArray(value.mcpOrder)
          ? [...new Set(value.mcpOrder.filter(id => typeof id === 'string' && id.trim() !== '').map(id => id.trim()))].slice(0, 200)
          : [],
        meta: value.meta !== null && typeof value.meta === 'object' && !Array.isArray(value.meta) ? value.meta : {},
      }
    }

    function readSkillSettings() {
      try {
        const raw = localStorage.getItem(SETTINGS_KEY)
        return normalizeSkillSettings(raw === null ? null : JSON.parse(raw))
      } catch {
        return normalizeSkillSettings(null)
      }
    }

    let skillSettings = null
    const skillListeners = new Set()
    function getSkillSettings() {
      if (skillSettings === null) skillSettings = readSkillSettings()
      return skillSettings
    }
    function subscribeSkillSettings(listener) {
      skillListeners.add(listener)
      return () => { skillListeners.delete(listener) }
    }
    function commitSkillSettings(patch) {
      const next = normalizeSkillSettings({ ...getSkillSettings(), ...patch })
      skillSettings = next
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)) } catch {}
      for (const listener of [...skillListeners]) {
        try { listener() } catch {}
      }
      return next
    }
    function useSkillSettings() {
      return useSyncExternalStore(subscribeSkillSettings, getSkillSettings, getSkillSettings)
    }
    function skillMetaKey(skill) {
      // A local file is identified by its canonical Host path; skills without a
      // local file (bundled / runtime / provider-only) fall back to every
      // distinguishing field so two same-named entries never share a key.
      const anchor = skill.hostPath || skill.path
        || `${skill.provider}|${skill.source}|${skill.scope}|${skill.cwd}`
      return `${skill.name}|${anchor}`
    }
    function skillMeta(settings, skill) {
      const value = settings.meta && settings.meta[skillMetaKey(skill)]
      return value !== null && typeof value === 'object' ? value : {}
    }
    function updateSkillMeta(skill, patch) {
      const current = getSkillSettings()
      const key = skillMetaKey(skill)
      const previous = current.meta && current.meta[key] && typeof current.meta[key] === 'object' ? current.meta[key] : {}
      commitSkillSettings({ meta: { ...current.meta, [key]: { ...previous, ...patch } } })
    }

    async function api(path, options) {
      const response = await fetch(path, options)
      const value = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(value.error || `HTTP ${response.status}`)
      return value
    }
    function post(path, body, signal) {
      return api(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      })
    }
    async function copyText(text, t) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text)
        } else {
          const input = document.createElement('textarea')
          input.value = text
          input.style.position = 'fixed'
          input.style.opacity = '0'
          document.body.appendChild(input)
          input.select()
          document.execCommand('copy')
          input.remove()
        }
        return t('copied', { text })
      } catch (error) {
        return t('actionFailed', { error: error instanceof Error ? error.message : String(error) })
      }
    }
    function friendlyError(error, t) {
      const message = error instanceof Error ? error.message : String(error)
      if (/invalid skill name|kebab/i.test(message)) return t('invalidName')
      if (/read-only|bundled|runtime/i.test(message)) return t('readOnly')
      if (/not found|missing|no longer/i.test(message)) return t('notFound')
      if (/changed since|version is missing|stale|already exists/i.test(message)) return t('conflict')
      if (/too large/i.test(message)) return t('tooLarge')
      return t('actionFailed', { error: message })
    }
    function directoryOf(path) {
      const cut = Math.max(String(path).lastIndexOf('/'), String(path).lastIndexOf('\\'))
      return cut > 0 ? String(path).slice(0, cut) : String(path)
    }

    const fieldStyle = {
      width: '100%', boxSizing: 'border-box', padding: '6px 8px', font: 'inherit', fontSize: 12,
      border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
      background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
    }
    const buttonStyle = (primary) => ({
      padding: '5px 10px', font: 'inherit', fontSize: 12, cursor: 'pointer',
      border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
      background: primary ? 'var(--dsw-alias-button-primary-fill)' : 'transparent',
      color: primary ? 'var(--dsw-alias-label-primary-foreground)' : 'var(--dsw-alias-label-primary)',
    })

    const SKILLS_STYLE_ID = 'dsh-local-suite-skills-css'
    const SKILLS_CSS = `
[data-local-suite-skills-tab].lsk-root {
  display: flex; flex-direction: column; gap: 14px; width: 100%; box-sizing: border-box;
  font-family: var(--dsw-font-family); color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-head {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
}
[data-local-suite-skills-tab] .lsk-head-main {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0;
}
[data-local-suite-skills-tab] .lsk-head-icon {
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto;
  color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-title {
  margin: 0; font-size: 14px; font-weight: 600; color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-desc {
  font-size: 12px; color: var(--dsw-alias-label-secondary);
}
[data-local-suite-skills-tab] .lsk-head-actions {
  display: flex; align-items: center; gap: 8px; margin-left: auto;
}
[data-local-suite-skills-tab] .lsk-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  height: 30px; padding: 0 12px; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 12px; line-height: 1; white-space: nowrap; cursor: pointer;
  transition: background .15s ease, border-color .15s ease, opacity .15s ease;
}
[data-local-suite-skills-tab] .lsk-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
[data-local-suite-skills-tab] .lsk-btn:disabled { opacity: .5; cursor: default; }
[data-local-suite-skills-tab] .lsk-btn-primary {
  background: var(--dsw-alias-button-primary-fill);
  border-color: transparent;
  color: var(--dsw-alias-label-primary-foreground);
}
[data-local-suite-skills-tab] .lsk-btn-primary:hover:not(:disabled) {
  opacity: .9; background: var(--dsw-alias-button-primary-fill);
}
[data-local-suite-skills-tab] .lsk-btn-icon { width: 30px; padding: 0; font-size: 14px; }
[data-local-suite-skills-tab] .lsk-btn.is-filter-active { border-color: var(--dsw-alias-label-primary); }
[data-local-suite-skills-tab] .lsk-filter-dot { color: var(--dsw-alias-label-primary); font-size: 14px; }
[data-local-suite-skills-tab] .lsk-chevron { font-size: 10px; opacity: .75; }

[data-local-suite-skills-tab] .lsk-subnav {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
[data-local-suite-skills-tab] .lsk-subnav-tabs { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
[data-local-suite-skills-tab] .lsk-tab {
  position: relative; border: 0; background: transparent; padding: 8px 2px 10px;
  font: inherit; font-size: 13px; color: var(--dsw-alias-label-secondary);
  white-space: nowrap; cursor: pointer; transition: color .15s ease;
}
[data-local-suite-skills-tab] .lsk-tab:hover { color: var(--dsw-alias-label-primary); }
[data-local-suite-skills-tab] .lsk-tab[aria-selected="true"] {
  color: var(--dsw-alias-label-primary); font-weight: 600;
}
[data-local-suite-skills-tab] .lsk-tab[aria-selected="true"]::after {
  content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px;
  border-radius: 2px; background: var(--dsw-alias-label-primary);
}

[data-local-suite-skills-tab] .lsk-search-row {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
}
[data-local-suite-skills-tab] .lsk-search {
  display: flex; align-items: center; gap: 8px; flex: 1 1 260px; min-width: 200px;
  height: 36px; padding: 0 12px; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1);
}
[data-local-suite-skills-tab] .lsk-search:focus-within { border-color: var(--dsw-alias-border-l2); }
[data-local-suite-skills-tab] .lsk-search-icon {
  display: inline-flex; align-items: center; flex: 0 0 auto;
  color: var(--dsw-alias-label-tertiary);
}
[data-local-suite-skills-tab] .lsk-search input {
  flex: 1; min-width: 0; border: 0; outline: 0; background: transparent;
  font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-search input::placeholder { color: var(--dsw-alias-label-tertiary); }

[data-local-suite-skills-tab] .lsk-advanced {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  padding: 10px 14px; border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px; background: var(--dsw-alias-bg-layer-1);
}
[data-local-suite-skills-tab] .lsk-advanced label {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 12px; color: var(--dsw-alias-label-secondary); cursor: pointer;
}
[data-local-suite-skills-tab] .lsk-advanced select {
  height: 28px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px; background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px;
}
[data-local-suite-skills-tab] .lsk-advanced input[type="checkbox"] {
  accent-color: var(--dsw-alias-label-primary); margin: 0;
}
[data-local-suite-skills-tab] .lsk-advanced .lsk-btn { margin-left: auto; height: 28px; }

[data-local-suite-skills-tab] .lsk-chips-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
}
[data-local-suite-skills-tab] .lsk-chips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
[data-local-suite-skills-tab] .lsk-chip {
  border: 1px solid transparent; border-radius: 999px; background: transparent;
  padding: 5px 10px; font: inherit; font-size: 12px; line-height: 1.3;
  color: var(--dsw-alias-label-secondary); white-space: nowrap; cursor: pointer;
  transition: background .15s ease, color .15s ease, border-color .15s ease;
}
[data-local-suite-skills-tab] .lsk-chip:hover {
  background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-chip[aria-pressed="true"] {
  border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font-weight: 500;
}
[data-local-suite-skills-tab] .lsk-subtle {
  font-size: 11px; color: var(--dsw-alias-label-tertiary);
}

[data-local-suite-skills-tab] .lsk-meta {
  display: flex; flex-direction: column; gap: 2px;
  font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
}
[data-local-suite-skills-tab] .lsk-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px;
}
[data-local-suite-skills-tab] .lsk-card {
  display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: 14px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1); box-sizing: border-box;
  transition: border-color .15s ease, box-shadow .15s ease;
}
[data-local-suite-skills-tab] .lsk-card:hover {
  border-color: var(--dsw-alias-border-l2); box-shadow: var(--dsw-elevation-soft);
}
[data-local-suite-skills-tab] .lsk-card-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
[data-local-suite-skills-tab] .lsk-avatar {
  flex: 0 0 auto; width: 32px; height: 32px; border-radius: 9px;
  display: grid; place-items: center; font-size: 14px; font-weight: 700;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-avatar.is-project {
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-card-title-wrap {
  flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px;
}
[data-local-suite-skills-tab] .lsk-card-title {
  display: flex; align-items: center; gap: 4px; min-width: 0;
  font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-card-title strong {
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
[data-local-suite-skills-tab] .lsk-star { color: var(--dsw-alias-label-secondary); font-size: 12px; }
[data-local-suite-skills-tab] .lsk-card-sub {
  font-size: 11px; color: var(--dsw-alias-label-tertiary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
[data-local-suite-skills-tab] .lsk-card-action { height: 26px; padding: 0 10px; font-size: 11px; }
[data-local-suite-skills-tab] .lsk-card-tags { display: flex; flex-wrap: wrap; gap: 4px; }
[data-local-suite-skills-tab] .lsk-pill {
  display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 16px;
  white-space: nowrap;
}
[data-local-suite-skills-tab] .lsk-pill-current {
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-pill-warn {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent);
  color: var(--dsw-alias-state-error-primary);
}
[data-local-suite-skills-tab] .lsk-card-desc {
  margin: 0; flex: 1; font-size: 12px; line-height: 1.55;
  color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
}
[data-local-suite-skills-tab] .lsk-card-path {
  font-size: 10px; line-height: 1.4; color: var(--dsw-alias-label-tertiary);
  font-family: var(--dsw-font-family-monospace, monospace);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
[data-local-suite-skills-tab] .lsk-card-path.is-project {
  color: var(--dsw-alias-label-secondary);
}
[data-local-suite-skills-tab] .lsk-card-note {
  font-size: 11px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere;
}
[data-local-suite-skills-tab] .lsk-card-foot {
  display: flex; align-items: center; flex-wrap: wrap; gap: 4px;
  padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l1);
}
[data-local-suite-skills-tab] .lsk-mini-btn {
  border: 0; background: transparent; padding: 3px 6px; border-radius: 6px;
  font: inherit; font-size: 11px; color: var(--dsw-alias-label-secondary);
  cursor: pointer; white-space: nowrap;
}
[data-local-suite-skills-tab] .lsk-mini-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-more-actions {
  display: flex; flex-wrap: wrap; gap: 4px; width: 100%; padding-top: 4px;
}
[data-local-suite-skills-tab] .lsk-empty {
  display: flex; align-items: center; justify-content: center; gap: 10px;
  padding: 36px 16px; border: 1px dashed var(--dsw-alias-border-l1);
  border-radius: 12px; font-size: 12px; color: var(--dsw-alias-label-secondary);
}
[data-local-suite-skills-tab] .lsk-pager {
  display: flex; align-items: center; justify-content: center; gap: 10px;
  padding-top: 4px; font-size: 12px; color: var(--dsw-alias-label-secondary);
}
[data-local-suite-skills-tab] .lsk-add-wrap { position: relative; }
[data-local-suite-skills-tab] .lsk-btn-split {
  gap: 0; padding: 0; overflow: hidden;
}
[data-local-suite-skills-tab] .lsk-btn-split > span:first-child {
  padding: 0 12px;
}
[data-local-suite-skills-tab] .lsk-btn-split > span:last-child {
  padding: 0 9px;
  border-left: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary-foreground) 25%, transparent);
  display: inline-flex; align-items: center; justify-content: center;
}
[data-local-suite-skills-tab] .lsk-add-menu {
  position: absolute; right: 0; top: calc(100% + 6px); z-index: 30;
  min-width: 300px; padding: 8px; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-base); box-shadow: var(--dsw-elevation-soft);
  display: flex; flex-direction: column; gap: 2px;
}
[data-local-suite-skills-tab] .lsk-add-item {
  display: flex; align-items: flex-start; gap: 10px;
  border: 0; background: transparent; padding: 10px 12px; border-radius: 8px;
  text-align: left; font: inherit;
  color: var(--dsw-alias-label-primary); cursor: pointer;
}
[data-local-suite-skills-tab] .lsk-add-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
[data-local-suite-skills-tab] .lsk-add-icon {
  flex: 0 0 auto; margin-top: 1px;
  color: var(--dsw-alias-label-secondary);
}
[data-local-suite-skills-tab] .lsk-add-text { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
[data-local-suite-skills-tab] .lsk-add-title { font-size: 13px; font-weight: 600; line-height: 1.3; }
[data-local-suite-skills-tab] .lsk-add-sub { font-size: 11px; line-height: 1.4; color: var(--dsw-alias-label-secondary); }
[data-local-suite-skills-tab] .lsk-code {
  max-height: 46vh; overflow: auto; padding: 12px; margin: 0;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family-monospace, monospace); font-size: 11px;
  line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere;
}
[data-local-suite-skills-tab] .lsk-repo-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 6px 0; border-bottom: 1px solid var(--dsw-alias-border-l1);
  font-size: 12px; color: var(--dsw-alias-label-primary);
}
[data-local-suite-skills-tab] .lsk-preset-grid {
  display: flex; flex-wrap: wrap; gap: 6px;
}
[data-local-suite-skills-tab] .lsk-preset {
  display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 11px; cursor: pointer;
}
[data-local-suite-skills-tab] .lsk-preset:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
}
[data-local-suite-skills-tab] .lsk-preset:disabled { opacity: .55; cursor: default; }
[data-local-suite-skills-tab] .lsk-preset-meta { color: var(--dsw-alias-label-secondary); }
[data-local-suite-skills-tab] .lsk-mode-switch {
  display: inline-flex; align-items: center; gap: 2px; padding: 2px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1);
}
[data-local-suite-skills-tab] .lsk-mode-btn {
  height: 24px; padding: 0 12px; box-sizing: border-box;
  border: 0; border-radius: 999px; background: transparent;
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; cursor: pointer;
}
[data-local-suite-skills-tab] .lsk-mode-btn:hover { color: var(--dsw-alias-label-primary); }
[data-local-suite-skills-tab] .lsk-mode-btn[aria-pressed="true"] {
  background: var(--dsw-alias-interactive-bg-hover-solid);
  color: var(--dsw-alias-label-primary); font-weight: 600;
}
[data-local-suite-skills-tab] .lsk-expert-card {
  display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: 14px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1); box-sizing: border-box;
}
[data-local-suite-skills-tab] .lsk-expert-skills { display: flex; flex-wrap: wrap; gap: 4px; }
[data-local-suite-skills-tab] .lsk-expert-skill {
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary);
  padding: 2px 8px; font: inherit; font-size: 10px; line-height: 16px;
  font-family: var(--dsw-font-family-monospace, monospace); cursor: pointer;
}
[data-local-suite-skills-tab] .lsk-expert-skill:hover {
  background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary);
}

/* Composer skill picker (conversation.input.right) */
.lsk-pick-host { display: inline-flex; align-items: center; }
.lsk-pick-trigger {
  position: relative; display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; padding: 0; box-sizing: border-box;
  border: 1px solid transparent; border-radius: var(--dsw-radius-sm);
  background: transparent; color: var(--dsw-alias-label-secondary);
  cursor: pointer; transition: background .15s ease, color .15s ease;
}
.lsk-pick-trigger:hover, .lsk-pick-trigger[aria-expanded="true"], .lsk-pick-trigger.is-active {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.lsk-pick-count {
  position: absolute; top: -3px; right: -3px; min-width: 14px; height: 14px; padding: 0 3px;
  box-sizing: border-box; border-radius: 999px;
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
  font-size: 10px; font-weight: 600; line-height: 14px; text-align: center;
}
.lsk-pick-panel {
  z-index: 2147483006; position: fixed;
  width: 344px; max-width: calc(100vw - 16px); max-height: calc(100vh - 16px);
  display: flex; flex-direction: column; overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-elevation-prominent);
  font-family: var(--dsw-font-family); font-size: 12px;
}
.lsk-pick-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 10px 12px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.lsk-pick-title { font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.lsk-pick-head-actions { display: flex; align-items: center; gap: 4px; }
.lsk-pick-mini {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 24px; height: 24px; padding: 0 6px; box-sizing: border-box;
  border: 0; border-radius: var(--dsw-radius-xs); background: transparent;
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer;
}
.lsk-pick-mini:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.lsk-pick-search {
  display: flex; align-items: center; gap: 8px; margin: 8px 12px; padding: 0 10px;
  height: 30px; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
}
.lsk-pick-search:focus-within { border-color: var(--dsw-alias-border-l2); }
.lsk-pick-search input {
  flex: 1; min-width: 0; border: 0; outline: 0; background: transparent;
  font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary);
}
.lsk-pick-search input::placeholder { color: var(--dsw-alias-label-tertiary); }
.lsk-pick-chips { display: flex; align-items: center; gap: 6px; padding: 0 12px 8px; flex-wrap: wrap; }
.lsk-pick-chip {
  height: 24px; padding: 0 8px; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
  background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 11px; cursor: pointer;
}
.lsk-pick-chip:hover { color: var(--dsw-alias-label-primary); }
.lsk-pick-chip.is-active {
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-interactive-bg-hover-solid);
  color: var(--dsw-alias-label-primary);
}
.lsk-pick-list {
  flex: 1 1 auto; min-height: 0;
  display: flex; flex-direction: column; gap: 2px;
  max-height: 320px; overflow-y: auto; padding: 0 8px 8px;
}
.lsk-pick-row {
  display: flex; align-items: flex-start; gap: 8px; width: 100%;
  padding: 8px; box-sizing: border-box; text-align: left;
  border: 1px solid transparent; border-radius: var(--dsw-radius-xs);
  background: transparent; color: var(--dsw-alias-label-primary);
  font: inherit; cursor: pointer;
}
.lsk-pick-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
.lsk-pick-row.is-active {
  border-color: var(--dsw-alias-border-l1);
  background: var(--dsw-alias-interactive-bg-hover-solid);
}
.lsk-pick-check {
  flex: 0 0 16px; width: 16px; height: 16px; margin-top: 1px;
  display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 4px;
  font-size: 11px; line-height: 1; color: var(--dsw-alias-label-primary-foreground);
}
.lsk-pick-row.is-active .lsk-pick-check {
  background: var(--dsw-alias-button-primary-fill); border-color: transparent;
}
.lsk-pick-body { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.lsk-pick-name {
  font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.lsk-pick-badges { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.lsk-pick-badge {
  padding: 1px 5px; border-radius: 4px; font-size: 10px;
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary);
}
.lsk-pick-badge.is-cur { color: var(--dsw-alias-label-primary); }
.lsk-pick-badge.is-fav { color: var(--dsw-alias-state-warn-primary); }
.lsk-pick-desc {
  font-size: 11px; color: var(--dsw-alias-label-secondary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 280px;
}
.lsk-pick-state { padding: 20px 12px; text-align: center; color: var(--dsw-alias-label-secondary); }
.lsk-pick-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 8px 12px; border-top: 1px solid var(--dsw-alias-border-l1);
}
.lsk-pick-foot span { flex: 1 1 auto; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.4; }
.lsk-pick-done {
  height: 24px; padding: 0 10px; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-xs);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 11px; cursor: pointer;
}
.lsk-pick-done:hover { background: var(--dsw-alias-interactive-bg-hover); }
.lsk-pick-tabs {
  display: flex; gap: 2px; margin: 8px 12px 0; padding: 2px;
  border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-1);
}
.lsk-pick-tab {
  flex: 1 1 0; min-width: 0; height: 26px;
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  border: 1px solid transparent; border-radius: var(--dsw-radius-xs);
  background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 12px; cursor: pointer;
}
.lsk-pick-tab:hover { color: var(--dsw-alias-label-primary); }
.lsk-pick-tab.is-active {
  border-color: var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary); font-weight: 600;
}
.lsk-pick-tab-count {
  min-width: 14px; height: 14px; padding: 0 4px; box-sizing: border-box;
  border-radius: 999px; background: var(--dsw-alias-interactive-bg-hover-solid);
  font-size: 10px; font-weight: 600; line-height: 14px;
  color: var(--dsw-alias-label-secondary);
}
.lsk-pick-notice {
  margin: 0 12px 8px; padding: 6px 8px; border-radius: var(--dsw-radius-xs);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary);
  font-size: 11px; line-height: 1.5; overflow-wrap: anywhere;
}
.lsk-pick-notice.is-error { color: var(--dsw-alias-state-warn-primary); }
.lsk-pick-section {
  padding: 4px 8px 2px; font-size: 11px; font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.lsk-pick-section:not(:first-child) {
  margin-top: 6px; padding-top: 10px; border-top: 1px solid var(--dsw-alias-border-l1);
}
.lsk-pick-expert.is-active {
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-interactive-bg-hover-solid);
}
.lsk-pick-expert-name { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.lsk-pick-expert-desc {
  font-size: 11px; color: var(--dsw-alias-label-secondary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 280px;
}
.lsk-pick-expert-skills {
  font-size: 10px; line-height: 1.5; color: var(--dsw-alias-label-tertiary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 280px;
}
.lsk-pick-conn { position: relative; display: flex; flex-direction: column; }
.lsk-pick-conn.is-dragging { opacity: .45; }
.lsk-pick-conn.is-drop-before::before,
.lsk-pick-conn.is-drop-after::after {
  content: ''; position: absolute; left: 8px; right: 8px; height: 2px; z-index: 2;
  border-radius: 2px; background: var(--dsw-alias-label-primary); pointer-events: none;
}
.lsk-pick-conn.is-drop-before::before { top: -1px; }
.lsk-pick-conn.is-drop-after::after { bottom: -1px; }
.lsk-pick-conn-main {
  display: flex; align-items: flex-start; gap: 8px;
  padding: 8px; border-radius: var(--dsw-radius-xs);
}
.lsk-pick-conn-main:hover { background: var(--dsw-alias-interactive-bg-hover); }
.lsk-pick-conn-move {
  flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center;
  width: 12px; height: 16px; margin: 1px -5px 0 -3px; padding: 0;
  border: 0; border-radius: var(--dsw-radius-xs); background: transparent;
  color: var(--dsw-alias-label-tertiary); cursor: grab;
}
.lsk-pick-conn-move:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
.lsk-pick-conn-move:active { cursor: grabbing; }
.lsk-pick-conn-move:focus-visible { outline: 2px solid var(--dsw-alias-border-l2); outline-offset: 1px; }
.lsk-pick-conn-check {
  flex: 0 0 16px; width: 16px; height: 16px; margin-top: 1px; padding: 0;
  display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 4px;
  background: transparent; color: transparent;
  font: inherit; font-size: 11px; line-height: 1; cursor: pointer;
}
.lsk-pick-conn-check:hover { background: var(--dsw-alias-interactive-bg-hover); }
.lsk-pick-conn-check.is-checked {
  background: var(--dsw-alias-button-primary-fill); border-color: transparent;
  color: var(--dsw-alias-label-primary-foreground);
}
.lsk-pick-conn-check:disabled { opacity: .45; cursor: default; }
.lsk-pick-conn-check:focus-visible { outline: 2px solid var(--dsw-alias-border-l2); outline-offset: 1px; }
.lsk-pick-conn-hide {
  flex: 0 0 auto; height: 20px; margin-top: -1px; padding: 0 4px;
  border: 0; border-radius: var(--dsw-radius-xs); background: transparent;
  color: var(--dsw-alias-label-tertiary); font: inherit; font-size: 10px;
  white-space: nowrap; cursor: pointer;
}
.lsk-pick-conn-hide:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.lsk-pick-conn-hide:focus-visible { outline: 2px solid var(--dsw-alias-border-l2); outline-offset: 1px; }
.lsk-pick-conn.is-hidden .lsk-pick-conn-body { opacity: .55; }
.lsk-pick-conn-body { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.lsk-pick-conn-name {
  display: flex; align-items: center; gap: 4px; flex-wrap: wrap;
  font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary);
}
.lsk-pick-conn-name .lsk-pick-badge { font-weight: 400; }
.lsk-pick-conn-state {
  font-size: 11px; line-height: 1.4; color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.lsk-pick-conn.is-on .lsk-pick-conn-state { color: var(--dsw-alias-label-primary); }
.lsk-pick-conn.is-failed .lsk-pick-conn-state { color: var(--dsw-alias-state-warn-primary); }
.lsk-pick-switch {
  position: relative; flex: 0 0 auto; width: 30px; height: 18px; margin-top: 1px;
  padding: 0; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1); cursor: pointer;
  transition: background .15s ease, border-color .15s ease;
}
.lsk-pick-switch-knob {
  position: absolute; top: 2px; left: 2px; width: 12px; height: 12px;
  border-radius: 50%; background: var(--dsw-alias-label-secondary);
  transition: transform .15s ease, background .15s ease;
}
.lsk-pick-switch.is-on {
  background: var(--dsw-alias-button-primary-fill); border-color: transparent;
}
.lsk-pick-switch.is-on .lsk-pick-switch-knob {
  transform: translateX(12px); background: var(--dsw-alias-label-primary-foreground);
}
.lsk-pick-switch:disabled { opacity: .45; cursor: default; }
.lsk-pick-switch:focus-visible { outline: 2px solid var(--dsw-alias-border-l2); outline-offset: 1px; }
.lsk-pick-conn-confirm {
  display: flex; flex-direction: column; gap: 6px;
  margin: 0 8px 8px; padding: 8px; border-radius: var(--dsw-radius-xs);
  background: var(--dsw-alias-bg-layer-1);
  font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-primary);
}
.lsk-pick-conn-actions { display: flex; justify-content: flex-end; gap: 6px; }
.lsk-pick-conn-btn {
  height: 22px; padding: 0 8px; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-xs);
  background: transparent; color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 11px; cursor: pointer;
}
.lsk-pick-conn-btn:hover { background: var(--dsw-alias-interactive-bg-hover); }
.lsk-pick-conn-btn.is-primary {
  border-color: transparent; background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
}
.lsk-pick-conn-btn.is-primary:hover { opacity: .9; }
`

    function GridIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 14 14', fill: 'currentColor', 'aria-hidden': 'true',
      }, [
        h('rect', { key: 'a', x: 1, y: 1, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'b', x: 5.5, y: 1, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'c', x: 10, y: 1, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'd', x: 1, y: 5.5, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'e', x: 5.5, y: 5.5, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'f', x: 10, y: 5.5, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'g', x: 1, y: 10, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'h', x: 5.5, y: 10, width: 3, height: 3, rx: 0.6 }),
        h('rect', { key: 'i', x: 10, y: 10, width: 3, height: 3, rx: 0.6 }),
      ])
    }

    function SearchIcon() {
      return h('svg', {
        className: 'lsk-search-icon', width: 14, height: 14, viewBox: '0 0 16 16',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', 'aria-hidden': 'true',
      }, [
        h('circle', { key: 'c', cx: 7, cy: 7, r: 4.5 }),
        h('path', { key: 'p', d: 'M10.5 10.5L14 14' }),
      ])
    }

    function SkillMenuIcon({ kind }) {
      const common = {
        className: 'lsk-add-icon', width: 16, height: 16, viewBox: '0 0 16 16',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.5,
        strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
      }
      if (kind === 'create') return h('svg', common, [
        h('path', { key: 'a', d: 'M9.5 1.5H3.5A1.5 1.5 0 0 0 2 3v10a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 14 13V6z' }),
        h('path', { key: 'b', d: 'M9.5 1.5V6H14M8 9v4M6 11h4' }),
      ])
      if (kind === 'market') return h('svg', common, [
        h('path', { key: 'a', d: 'M2 5.5h12M3 5.5l1-3h8l1 3M3.5 5.5v8a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-8M6 9.5h4' }),
      ])
      return h('svg', common, [
        h('path', { key: 'a', d: 'M2 4.5h12M2 8h12M2 11.5h12' }),
        h('circle', { key: 'b', cx: 5.5, cy: 4.5, r: 1.5, fill: 'var(--dsw-alias-bg-base)' }),
        h('circle', { key: 'c', cx: 10.5, cy: 8, r: 1.5, fill: 'var(--dsw-alias-bg-base)' }),
        h('circle', { key: 'd', cx: 6.5, cy: 11.5, r: 1.5, fill: 'var(--dsw-alias-bg-base)' }),
      ])
    }

    function Modal({ title, onClose, children, wide, closeLabel }) {
      const dialogRef = useRef(null)
      const closeRef = useRef(onClose)
      closeRef.current = onClose
      useEffect(() => {
        const previous = document.activeElement
        const dialog = dialogRef.current
        const focusables = () => Array.from(dialog
          ? dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
          : []).filter((element) => !element.disabled)
        const initial = dialog && (dialog.querySelector('[data-autofocus]') ?? focusables()[0])
        if (initial && typeof initial.focus === 'function') initial.focus()
        const onKey = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            closeRef.current()
            return
          }
          if (event.key !== 'Tab') return
          const list = focusables()
          if (list.length === 0) return
          const first = list[0]
          const last = list[list.length - 1]
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('keydown', onKey, true)
          if (previous && previous !== document.body && typeof previous.focus === 'function' && document.contains(previous)) {
            try { previous.focus() } catch {}
          }
        }
      }, [])
      return h('div', {
        role: 'presentation',
        style: {
          position: 'fixed', inset: 0, zIndex: 2147483005, display: 'flex',
          alignItems: 'center', justifyContent: 'center', background: 'var(--dsw-alias-bg-mask-1)',
        },
        onClick: onClose,
      }, h('div', {
        ref: dialogRef, role: 'dialog', 'aria-modal': 'true', 'aria-label': title,
        style: {
          width: wide ? 'min(760px, calc(100vw - 32px))' : 'min(440px, calc(100vw - 32px))',
          maxHeight: '80vh', overflow: 'auto', boxSizing: 'border-box', padding: 16,
          borderRadius: 'var(--dsw-radius-lg)', border: '1px solid var(--dsw-alias-border-l2)',
          background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)',
          boxShadow: 'var(--dsw-elevation-prominent)', fontFamily: 'var(--dsw-font-family)',
        },
        onClick: (event) => event.stopPropagation(),
      }, [
        h('div', {
          key: 'head', style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
        }, [
          h('strong', { key: 'title', style: { fontSize: 14 } }, title),
          h('button', {
            key: 'close', type: 'button', 'aria-label': closeLabel || 'Close',
            style: buttonStyle(false), onClick: onClose,
          }, '×'),
        ]),
        children,
      ]))
    }

    function RefreshButton(props) {
      const [done, setDone] = useState(false)
      const timer = useRef(null)
      useEffect(() => () => clearTimeout(timer.current), [])
      return h('button', {
        type: 'button',
        className: props.className || 'lsk-btn',
        style: props.style,
        'data-refresh-state': done ? 'done' : 'idle',
        title: done ? (props.doneTitle || '已重新扫描列表') : (props.title || '重新扫描当前列表'),
        onClick: (event) => {
          event.stopPropagation()
          try { props.onClick?.() } catch {}
          setDone(true)
          clearTimeout(timer.current)
          timer.current = setTimeout(() => setDone(false), 1200)
        },
      }, done ? (props.doneLabel || '已刷新') : (props.label || '刷新'))
    }

    class SkillsTabBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }
      static getDerivedStateFromError(error) {
        return { error }
      }
      componentDidCatch(error, info) {
        console.error('[dsh-local-suite] skills tab render failed', error, info)
      }
      render() {
        if (this.state.error !== null) {
          const message = this.state.error instanceof Error ? this.state.error.message : String(this.state.error)
          return h('div', {
            role: 'alert',
            className: 'lsk-empty',
            style: { margin: 16, color: 'var(--dsw-alias-state-error-primary)' },
          }, [
            h('span', { key: 'msg' }, `${tOrDefault(this.props.t, 'loadFailed')} · ${message}`),
            h('button', {
              key: 'retry', type: 'button', className: 'lsk-btn',
              onClick: () => this.setState({ error: null }),
            }, '重试'),
          ])
        }
        return this.props.children
      }
    }

    function tOrDefault(t, key) {
      try { return typeof t === 'function' ? t(key) : key } catch { return key }
    }

    function SkillsTab(props) {
      const { t, ctx } = props
      const settings = useSkillSettings()
      const [skills, setSkills] = useState([])
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState('')
      const [query, setQuery] = useState('')
      const [filter, setFilter] = useState(settings.defaultFilter)
      const [scopeFilter, setScopeFilter] = useState(settings.defaultScope)
      const [sort, setSort] = useState(settings.defaultSort)
      const [page, setPage] = useState(1)
      const [token, setToken] = useState(0)
      const [detail, setDetail] = useState(null)
      const [createOpen, setCreateOpen] = useState(false)
      const [newName, setNewName] = useState('')
      const [newDesc, setNewDesc] = useState('')
      const [newRoot, setNewRoot] = useState('')
      const [notice, setNotice] = useState('')
      const [complete, setComplete] = useState(true)
      const [lastRefresh, setLastRefresh] = useState('')
      const [roots, setRoots] = useState([])
      const [rootInfo, setRootInfo] = useState([])
      const [currentProject, setCurrentProject] = useState(null)
      const [detailNotice, setDetailNotice] = useState('')
      const [detailError, setDetailError] = useState(false)
      const [restore, setRestore] = useState(null)
      const [deleteTarget, setDeleteTarget] = useState(null)
      const [busy, setBusy] = useState(false)
      const [expanded, setExpanded] = useState(new Set())
      const [filtersOpen, setFiltersOpen] = useState(false)
      const [view, setView] = useState('installed')
      const [addMenuOpen, setAddMenuOpen] = useState(false)
      const [marketQuery, setMarketQuery] = useState('')
      const [marketSource, setMarketSource] = useState('all')
      const [marketCategory, setMarketCategory] = useState('all')
      const [categories, setCategories] = useState([])
      const [marketRows, setMarketRows] = useState([])
      const [presets, setPresets] = useState([])
      const [marketErrors, setMarketErrors] = useState([])
      const [marketLoading, setMarketLoading] = useState(false)
      const [marketToken, setMarketToken] = useState(0)
      const [repoModalOpen, setRepoModalOpen] = useState(false)
      const [repoList, setRepoList] = useState([])
      const [repoInput, setRepoInput] = useState('')
      const [repoType, setRepoType] = useState('github')
      const [skillsmpKey, setSkillsmpKey] = useState('')
      const [githubToken, setGithubToken] = useState('')
      const [marketPreview, setMarketPreview] = useState(null)
      const [installTarget, setInstallTarget] = useState(null)
      const [tabMode, setTabMode] = useState('skills')
      const [expertQuery, setExpertQuery] = useState('')
      // A ref guards against same-frame double clicks: state updates are async.
      const busyRef = useRef(false)
      const detailRequestRef = useRef(0)

      useEffect(() => { if (!settings.expertMode) setTabMode('skills') }, [settings.expertMode])
      useEffect(() => { setFilter(settings.defaultFilter) }, [settings.defaultFilter])
      useEffect(() => { setScopeFilter(settings.defaultScope) }, [settings.defaultScope])
      useEffect(() => {
        if (!['all', 'project', 'global'].includes(scopeFilter)) setScopeFilter('all')
      }, [scopeFilter])
      useEffect(() => { setSort(settings.defaultSort) }, [settings.defaultSort])
      useEffect(() => { setPage(1) }, [settings.pageSize, settings.includeNoPath])

      const REPOS_KEY = 'dsh-local-suite:skill-repos:v1'
      useEffect(() => {
        try {
          const saved = JSON.parse(localStorage.getItem(REPOS_KEY) || '{}')
          setRepoList(Array.isArray(saved.repos) ? saved.repos : [])
          setSkillsmpKey(typeof saved.skillsmpKey === 'string' ? saved.skillsmpKey : '')
          setGithubToken(typeof saved.githubToken === 'string' ? saved.githubToken : '')
        } catch {}
      }, [])
      function saveRepos(nextRepos, nextKey, nextToken = githubToken) {
        setRepoList(nextRepos)
        setSkillsmpKey(nextKey)
        setGithubToken(nextToken)
        try {
          localStorage.setItem(REPOS_KEY, JSON.stringify({ repos: nextRepos, skillsmpKey: nextKey, githubToken: nextToken }))
        } catch {}
        setMarketToken((value) => value + 1)
      }
      useEffect(() => {
        if (view !== 'market') return
        const controller = new AbortController()
        setMarketLoading(true)
        setMarketErrors([])
        const allowedHosts = repoList.filter((item) => item.type === 'catalog')
          .map((item) => { try { return new URL(item.value).hostname } catch { return '' } })
          .filter(Boolean)
        post('/api/local-suite/skill-market-search', {
          query: marketQuery.trim(),
          sources: marketSource === 'all'
            ? ['zhAll', 'curated', 'mine']
            : [marketSource === 'zhAll' || marketSource === 'curated' || marketSource === 'mine' ? marketSource : 'mine'],
          repos: repoList.filter((item) => item.type === 'github').map((item) => item.value),
          catalogs: repoList.filter((item) => item.type === 'catalog').map((item) => item.value),
          skillsmpKey: skillsmpKey.trim(),
          githubToken: githubToken.trim(),
          allowedHosts,
          limit: 160,
        }, controller.signal)
          .then((value) => {
            setMarketRows(Array.isArray(value.skills) ? value.skills : [])
            setMarketErrors(Array.isArray(value.errors) ? value.errors : [])
            if (Array.isArray(value.presets)) setPresets(value.presets)
            if (Array.isArray(value.categories)) setCategories(value.categories)
          })
          .catch((failure) => {
            if (controller.signal.aborted) return
            setMarketRows([])
            setMarketErrors([friendlyError(failure, t)])
          })
          .finally(() => { if (!controller.signal.aborted) setMarketLoading(false) })
        return () => controller.abort()
      }, [view, marketQuery, marketSource, marketToken, repoList, skillsmpKey, githubToken, t])

      function openMarketPreview(item) {
        setMarketPreview({ ...item, loading: true, content: '' })
        let hostname = ''
        try { hostname = new URL(item.rawUrl).hostname } catch { return }
        post('/api/local-suite/skill-market-preview', {
          rawUrl: item.rawUrl,
          allowedHosts: [hostname],
        }).then((value) => {
          setMarketPreview((current) => current && current.rawUrl === item.rawUrl
            ? { ...current, ...value, loading: false } : current)
        }).catch((failure) => {
          setMarketPreview((current) => current && current.rawUrl === item.rawUrl
            ? { ...current, loading: false, error: friendlyError(failure, t) } : current)
        })
      }

      function confirmInstall() {
        const target = installTarget
        if (target === null) return
        let hostname = ''
        try { hostname = new URL(target.rawUrl).hostname } catch { return }
        return withBusy(async () => {
          try {
            await post('/api/local-suite/skill-market-install', {
              rawUrl: target.rawUrl,
              name: target.name,
              allowedHosts: [hostname],
            })
            setNotice(t('installSuccess', { name: target.name }))
            setInstallTarget(null)
            setMarketPreview(null)
            setToken((value) => value + 1)
          } catch (failure) {
            setNotice(friendlyError(failure, t))
          }
        })
      }

      function addRepository() {
        const value = repoInput.trim()
        const isGithub = repoType === 'github'
        const valid = isGithub
          ? /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value)
          : /^https:\/\/[A-Za-z0-9.-]+/.test(value)
        if (!valid) { setNotice(t('repoInputInvalid')); return }
        if (repoList.some((item) => item.type === repoType && item.value === value)) return
        saveRepos([...repoList, { type: repoType, value }], skillsmpKey)
        setRepoInput('')
      }

      useEffect(() => {
        const controller = new AbortController()
        setLoading(true)
        setError('')
        api('/api/local-suite/skills', { signal: controller.signal })
          .then((value) => {
            setSkills(Array.isArray(value.skills) ? value.skills : [])
            setComplete(value.complete !== false)
            setRoots(Array.isArray(value.roots) ? value.roots : [])
            setRootInfo(Array.isArray(value.rootInfo) ? value.rootInfo : [])
            const projects = Array.isArray(value.projects) ? value.projects : []
            setCurrentProject(projects.find((project) => project.current) ?? null)
            setLastRefresh(new Date().toLocaleString())
            setLoading(false)
          })
          .catch((failure) => {
            if (controller.signal.aborted) return
            setError(t('loadFailed') + ' · ' + (failure instanceof Error ? failure.message : String(failure)))
            setLoading(false)
          })
        return () => controller.abort()
      }, [token])

      useEffect(() => {
        if (!settings.autoRefresh) return undefined
        const timer = setInterval(() => setToken((value) => value + 1), settings.refreshSeconds * 1000)
        return () => clearInterval(timer)
      }, [settings.autoRefresh, settings.refreshSeconds])

      // Silent external-change refresh: updates cards and open detail modal in
      // place without toggling `loading` (which would hide the card grid).
      const liveSkillRoots = useMemo(
        () => (Array.isArray(roots) ? roots : []).filter((item) => typeof item === 'string' && item.length > 0).slice(0, 8),
        [roots],
      )
      const detailRef = useRef(detail)
      detailRef.current = detail
      const liveSkillTimerRef = useRef(null)
      const liveSkillRunningRef = useRef(false)
      const liveSkillAgainRef = useRef(false)
      useEffect(() => () => clearTimeout(liveSkillTimerRef.current), [])

      async function refreshSkillsLive() {
        if (liveSkillRunningRef.current) { liveSkillAgainRef.current = true; return }
        liveSkillRunningRef.current = true
        try {
          do {
            liveSkillAgainRef.current = false
            try {
              const value = await api('/api/local-suite/skills')
              setSkills(Array.isArray(value.skills) ? value.skills : [])
              setComplete(value.complete !== false)
              setRoots(Array.isArray(value.roots) ? value.roots : [])
              setRootInfo(Array.isArray(value.rootInfo) ? value.rootInfo : [])
              const projects = Array.isArray(value.projects) ? value.projects : []
              setCurrentProject(projects.find((project) => project.current) ?? null)
              setLastRefresh(new Date().toLocaleString())
              setError('')
            } catch {}
            const held = detailRef.current
            if (held !== null && held.skill && held.skill.path) {
              try {
                const body = await api('/api/local-suite/skill-file?path=' + encodeURIComponent(held.skill.path))
                const cur = detailRef.current
                if (cur === null || cur.skill.path !== held.skill.path) continue
                const bodyDirty = cur.content !== cur.original
                if (!bodyDirty || body.content === cur.original) {
                  setDetail(prev => (prev && prev.skill.path === held.skill.path
                    ? { ...prev, content: body.content, original: body.content, version: body.version, skill: { ...prev.skill, version: body.version } }
                    : prev))
                  setDetailNotice('')
                  setDetailError(false)
                } else if (body.version !== cur.version) {
                  setDetailNotice(t('conflict'))
                  setDetailError(true)
                }
              } catch {
                setDetailNotice(t('notFound'))
                setDetailError(true)
              }
            }
          } while (liveSkillAgainRef.current)
        } finally {
          liveSkillRunningRef.current = false
        }
      }

      suite.liveWatch.useLiveSkillsWatch(liveSkillRoots, () => {
        if (liveSkillTimerRef.current !== null) clearTimeout(liveSkillTimerRef.current)
        liveSkillTimerRef.current = setTimeout(() => {
          liveSkillTimerRef.current = null
          void refreshSkillsLive()
        }, 200)
      }, true)

      const baseSkills = useMemo(
        () => skills.filter((skill) => settings.includeNoPath || skill.path),
        [skills, settings.includeNoPath],
      )
      const filterCounts = useMemo(() => ({
        all: baseSkills.length,
        favorites: baseSkills.filter((skill) => skillMeta(settings, skill).favorite === true).length,
        model: baseSkills.filter((skill) => skill.modelInvocable).length,
        user: baseSkills.filter((skill) => skill.userInvocable).length,
        userOnly: baseSkills.filter((skill) => skill.userInvocable && !skill.modelInvocable).length,
        disabled: baseSkills.filter((skill) => !skill.modelInvocable || !skill.userInvocable).length,
      }), [baseSkills, settings])
      const scopeCounts = useMemo(() => ({
        all: baseSkills.length,
        project: baseSkills.filter((skill) => skill.scope === 'project').length,
        global: baseSkills.filter((skill) => skill.scope === 'global').length,
      }), [baseSkills])
      const advancedActive = sort !== settings.defaultSort
        || settings.showPath !== SKILL_DEFAULTS.showPath
        || settings.showSource !== SKILL_DEFAULTS.showSource
      const filterTabs = [
        ['all', t('all')], ['favorites', t('favorites')], ['model', t('model')],
        ['user', t('user')], ['userOnly', t('userOnly')], ['disabled', t('disabled')],
      ]
      const scopeChips = [
        ['all', t('scopeAll')], ['project', t('scopeProject')], ['global', t('scopeGlobal')],
      ]
      function scopeChipTitle(value) {
        if (value === 'project') return t('scopeHintProject')
        if (value === 'global') return t('scopeHintGlobal')
        return t('scopeHintAll')
      }

      const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase()
        let rows = baseSkills
        if (needle !== '') {
          rows = rows.filter((skill) => {
            const meta = skillMeta(settings, skill)
            const scopeWords = [
              skill.scope === 'project' ? t('scopeProject') : t('scopeGlobal'),
              skill.current ? t('currentBadge') : '',
            ]
            const text = [skill.name, skill.description, skill.whenToUse, skill.path, skill.source, skill.sourceLabel, ...scopeWords, meta.tags, meta.note]
              .filter(Boolean).join(' ').toLowerCase()
            return text.includes(needle)
          })
        }
        if (filter === 'favorites') rows = rows.filter((skill) => skillMeta(settings, skill).favorite === true)
        else if (filter === 'model') rows = rows.filter((skill) => skill.modelInvocable)
        else if (filter === 'user') rows = rows.filter((skill) => skill.userInvocable)
        else if (filter === 'userOnly') rows = rows.filter((skill) => skill.userInvocable && !skill.modelInvocable)
        else if (filter === 'disabled') rows = rows.filter((skill) => !skill.modelInvocable || !skill.userInvocable)
        if (scopeFilter === 'project') rows = rows.filter((skill) => skill.scope === 'project')
        else if (scopeFilter === 'global') rows = rows.filter((skill) => skill.scope === 'global')
        else if (scopeFilter === 'current') rows = rows.filter((skill) => skill.current === true)
        if (sort === 'source') rows.sort((a, b) => a.source.localeCompare(b.source) || a.name.localeCompare(b.name))
        else if (sort === 'scope') rows.sort((a, b) => String(a.scope).localeCompare(String(b.scope)) || a.name.localeCompare(b.name))
        else if (sort === 'nameDesc') rows.sort((a, b) => b.name.localeCompare(a.name))
        else rows.sort((a, b) => a.name.localeCompare(b.name))
        return rows
      }, [baseSkills, query, filter, scopeFilter, sort, settings, t])

      const pages = Math.max(1, Math.ceil(filtered.length / settings.pageSize))
      const currentPage = Math.min(page, pages)
      const rows = filtered.slice((currentPage - 1) * settings.pageSize, currentPage * settings.pageSize)
      const stats = {
        total: filtered.length,
        project: filtered.filter((skill) => skill.scope === 'project').length,
        global: filtered.filter((skill) => skill.scope === 'global').length,
        model: filtered.filter((skill) => skill.modelInvocable).length,
        user: filtered.filter((skill) => skill.userInvocable).length,
        favorites: filtered.filter((skill) => skillMeta(settings, skill).favorite === true).length,
      }
      const duplicateNames = useMemo(() => {
        const counts = new Map()
        for (const skill of skills) counts.set(skill.name, (counts.get(skill.name) ?? 0) + 1)
        return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([name]) => name))
      }, [skills])
      const expertGroups = useMemo(() => {
        if (!settings.expertMode) return []
        const withMeta = baseSkills.map((skill) => {
          const meta = skillMeta(settings, skill)
          return { ...skill, tags: meta.tags, note: meta.note }
        })
        return groupSkillsIntoExperts(withMeta, { withMeta: true }).experts
      }, [baseSkills, settings])
      const ungroupedSkillCount = useMemo(() => {
        const grouped = new Set(expertGroups.flatMap(expert => expert.skills.map(skillMetaKey)))
        return baseSkills.filter(skill => !grouped.has(skillMetaKey(skill))).length
      }, [baseSkills, expertGroups])
      const visibleExpertGroups = useMemo(() => {
        const needle = expertQuery.trim().toLowerCase()
        return expertGroups.filter(expert => needle === '' || [
          expert.name, expert.description,
          ...expert.skills.flatMap(skill => [skill.name, skill.description]),
        ].filter(Boolean).join(' ').toLowerCase().includes(needle))
      }, [expertGroups, expertQuery])

      async function openDetail(skill) {
        if (!skill.path) { setNotice(t('noFile')); return }
        const requestId = ++detailRequestRef.current
        setDetailNotice('')
        setDetailError(false)
        try {
          const value = await api('/api/local-suite/skill-file?path=' + encodeURIComponent(skill.path))
          // Ignore a slow answer if the user has opened another skill since.
          if (detailRequestRef.current !== requestId) return
          const meta = skillMeta(getSkillSettings(), skill)
          const tags = Array.isArray(meta.tags) ? meta.tags.join(', ') : ''
          const note = meta.note || ''
          setDetail({
            skill,
            content: value.content,
            original: value.content,
            version: value.version,
            tags, tagsOriginal: tags,
            note, noteOriginal: note,
          })
        } catch (failure) {
          if (detailRequestRef.current !== requestId) return
          setNotice(friendlyError(failure, t))
        }
      }

      function closeDetail() {
        const dirty = detail !== null && (detail.content !== detail.original
          || detail.tags !== detail.tagsOriginal || detail.note !== detail.noteOriginal)
        if (dirty && !window.confirm(t('discardAsk'))) return
        detailRequestRef.current += 1
        setDetail(null)
        setDetailNotice('')
        setDetailError(false)
      }

      function clearFilters() {
        setQuery('')
        setFilter('all')
        setScopeFilter('all')
        setSort(settings.defaultSort)
        setPage(1)
      }

      async function withBusy(work) {
        if (busyRef.current) return
        busyRef.current = true
        setBusy(true)
        try { await work() } finally {
          busyRef.current = false
          setBusy(false)
        }
      }

      function toggle(skill, key, value) {
        return withBusy(async () => {
          try {
            const result = await post('/api/local-suite/skill-toggle', {
              path: skill.path,
              modelInvocable: key === 'modelInvocable' ? value : skill.modelInvocable,
              userInvocable: key === 'userInvocable' ? value : skill.userInvocable,
            })
            if (result.changed === false) {
              setNotice(t('noChange'))
            } else {
              setSkills((current) => current.map((item) => item === skill
                ? { ...item, [key]: value, version: result.version ?? item.version } : item))
              setNotice(t('toggled') + (result.backupPath ? ' · ' + t('backupDone') : ''))
            }
            setToken((value) => value + 1)
          } catch (failure) {
            setNotice(t('toggleFailed') + ' · ' + friendlyError(failure, t))
          }
        })
      }

      function askDelete(skill) {
        if (!skill.path) { setNotice(t('noFile')); return }
        if (getSkillSettings().confirmDanger) setDeleteTarget(skill)
        else void deleteSkill(skill)
      }

      function deleteSkill(skill) {
        return withBusy(async () => {
          try {
            const result = await post('/api/local-suite/skill-delete', {
              path: skill.path,
              version: skill.version,
            })
            setNotice(t('deleted') + (result.backupPath ? ' · ' + t('backupDone') : ''))
            setRestore(result.backupPath ? { path: skill.path, backupPath: result.backupPath } : null)
            setDeleteTarget(null)
            setToken((value) => value + 1)
          } catch (failure) {
            setNotice(friendlyError(failure, t))
            setDeleteTarget(null)
          }
        })
      }

      function confirmDelete() {
        if (deleteTarget === null) return
        return deleteSkill(deleteTarget)
      }

      function restoreBackup() {
        if (restore === null) return
        const pendingRestore = restore
        return withBusy(async () => {
          try {
            await post('/api/local-suite/skill-restore', pendingRestore)
            setNotice(t('restored'))
            setRestore(null)
            setToken((value) => value + 1)
          } catch (failure) {
            setNotice(friendlyError(failure, t))
          }
        })
      }

      function createSkill() {
        return withBusy(async () => {
          const root = newRoot || defaultSkillRoot()
          if (!root) { setNotice(t('noEditableRoot')); return }
          try {
            await post('/api/local-suite/skill-create', {
              name: newName.trim(), description: newDesc.trim(), root,
            })
            setCreateOpen(false)
            setNewName('')
            setNewDesc('')
            setNotice(t('created'))
            setToken((value) => value + 1)
          } catch (failure) {
            setNotice(friendlyError(failure, t))
          }
        })
      }

      function defaultSkillRoot() {
        const writable = rootInfo.filter((root) => root.editable !== false)
        const current = writable.find((root) => root.current === true && root.scope === 'project')
        return current?.path ?? writable[0]?.path ?? ''
      }

      function writableRoots() {
        return roots.filter((root) => {
          const info = rootInfo.find((item) => item.path === root)
          return !info || info.editable !== false
        })
      }

      function rootLabel(root) {
        const info = rootInfo.find((item) => item.path === root)
        if (!info) return root
        if (info.scope === 'global') return `${t('globalBadge')} · ${info.label || info.path}`
        const cwd = String(info.cwd || '')
        const parts = cwd.split(/[\\/]/).filter(Boolean)
        const workspace = parts[parts.length - 1] || cwd
        const prefix = info.current ? `[${t('currentBadge')}] ` : ''
        return `${prefix}${workspace} · ${info.label || info.path}`
      }

      function saveMeta() {
        if (detail === null) return
        updateSkillMeta(detail.skill, {
          tags: detail.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
          note: detail.note,
        })
        setDetail((current) => current === null ? current : {
          ...current, tagsOriginal: current.tags, noteOriginal: current.note,
        })
        setDetailNotice(t('saved'))
        setDetailError(false)
      }

      function saveDetail() {
        if (detail === null || detail.skill.editable === false) return
        const submitted = detail
        return withBusy(async () => {
          try {
            const result = await post('/api/local-suite/skill-save', {
              path: submitted.skill.path,
              content: submitted.content,
              version: submitted.version,
            })
            const message = t('saved') + (result.backupPath ? ' · ' + t('backupDone') : '')
            setNotice(message)
            setDetailNotice(message)
            setDetailError(false)
            setDetail((current) => {
              if (current === null || current.skill.path !== submitted.skill.path) return current
              const unchanged = current.content === submitted.content
              return {
                ...current,
                version: result.version,
                original: submitted.content,
                // Keep anything typed while the request was in flight.
                content: unchanged ? submitted.content : current.content,
                // Tags and notes live in localStorage and are saved by saveMeta,
                // not by this request, so their dirty markers stay untouched.
              }
            })
            setToken((value) => value + 1)
          } catch (failure) {
            const message = friendlyError(failure, t)
            setNotice(message)
            setDetailNotice(message)
            setDetailError(true)
          }
        })
      }

      const marketSources = [
        ['all', t('sourceAll')], ['zhAll', t('sourceZhAll')],
        ['curated', t('sourceCurated')], ['mine', t('sourceMine')],
      ]
      function marketSourceLabel(source) {
        if (source === 'zh' || source === 'skillhub' || source === 'workbuddy') return t('sourceZhAll')
        if (source === 'curated') return t('sourceCurated')
        if (source === 'github' || source === 'catalog' || source === 'skillsmp') return t('sourceMine')
        return String(source || '')
      }
      const visibleMarketRows = marketRows.filter((item) => marketCategory === 'all' || item.categoryKey === marketCategory)
      const metricLabel = (item) => {
        if (item.installs) return `↓ ${item.installs >= 1000000 ? (item.installs / 1000000).toFixed(1) + 'M' : item.installs >= 1000 ? (item.installs / 1000).toFixed(0) + 'k' : item.installs}`
        if (item.stars) return `★ ${item.stars >= 1000 ? (item.stars / 1000).toFixed(0) + 'k' : item.stars}`
        return ''
      }
      const marketSection = h('div', {
        style: { display: 'contents' }, 'data-local-suite-skill-market': '',
      }, [
        h('div', { key: 'search-row', className: 'lsk-search-row' }, [
          h('div', { key: 'search', className: 'lsk-search' }, [
            SearchIcon(),
            h('input', {
              type: 'search', value: marketQuery, placeholder: t('marketSearch'),
              'aria-label': t('marketSearch'),
              onChange: (event) => setMarketQuery(event.target.value),
            }),
          ]),
        ]),
        h('div', { key: 'chips-row', className: 'lsk-chips-row' }, [
          h('div', { key: 'chips', className: 'lsk-chips', role: 'group', 'aria-label': t('source') },
            marketSources.map(([value, label]) => h('button', {
              key: value, type: 'button', className: 'lsk-chip', 'aria-pressed': marketSource === value,
              onClick: () => setMarketSource(value),
            }, label))),
          h('span', { key: 'count', className: 'lsk-subtle' }, `${visibleMarketRows.length} 项`),
        ]),
        h('div', { key: 'cat-row', className: 'lsk-chips-row' }, [
          h('div', { key: 'cats', className: 'lsk-chips', role: 'group', 'aria-label': t('category') || '分类' },
            [['all', t('categoryAll')], ...categories.map((cat) => [cat.key, cat.label])].map(([value, label]) => h('button', {
              key: value, type: 'button', className: 'lsk-chip', 'aria-pressed': marketCategory === value,
              onClick: () => setMarketCategory(value),
            }, label))),
        ]),
        marketErrors.length > 0
          ? h('div', {
            key: 'errors', className: 'lsk-meta',
            style: { color: 'var(--dsw-alias-state-warn-primary)' },
          }, t('marketErrors', { errors: marketErrors.join('；') })) : null,
        marketLoading ? h('div', { key: 'loading', className: 'lsk-empty', role: 'status' }, t('loading')) : null,
        !marketLoading && visibleMarketRows.length === 0
          ? h('div', { key: 'empty', className: 'lsk-empty' }, t('marketEmpty')) : null,
        h('div', { key: 'grid', className: 'lsk-grid' }, visibleMarketRows.map((item) => {
          const key = item.id || `${item.source}|${item.rawUrl}`
          return h('article', { key, className: 'lsk-card', 'data-market-skill': item.name }, [
            h('div', { key: 'head', className: 'lsk-card-head' }, [
              h('div', { key: 'avatar', className: 'lsk-avatar', 'aria-hidden': 'true' }, item.name.slice(0, 1).toUpperCase()),
              h('div', { key: 'title-wrap', className: 'lsk-card-title-wrap' }, [
                h('div', { key: 'title', className: 'lsk-card-title' },
                  h('strong', { title: item.name }, `/${item.name}`)),
                h('div', { key: 'sub', className: 'lsk-card-sub' }, item.sourceLabel || marketSourceLabel(item.source)),
              ]),
              h('button', {
                type: 'button', className: 'lsk-btn lsk-card-action',
                onClick: () => openMarketPreview(item),
              }, t('preview')),
            ]),
            h('div', { key: 'tags', className: 'lsk-card-tags' }, [
              h('span', { key: 'src', className: 'lsk-pill' }, marketSourceLabel(item.source)),
              item.category ? h('span', { key: 'cat', className: 'lsk-pill' }, item.category) : null,
              metricLabel(item) ? h('span', { key: 'metric', className: 'lsk-pill' }, metricLabel(item)) : null,
            ].filter(Boolean)),
            h('p', { key: 'desc', className: 'lsk-card-desc', title: item.description }, item.description || t('noDescription')),
            h('div', { key: 'foot', className: 'lsk-card-foot' }, [
              h('button', {
                type: 'button', className: 'lsk-mini-btn',
                onClick: () => openMarketPreview(item),
              }, t('preview')),
              h('button', {
                type: 'button', className: 'lsk-mini-btn',
                onClick: () => setInstallTarget(item),
              }, t('install')),
            ]),
          ])
        })),
      ])

      return h('div', { className: 'lsk-root', 'data-local-suite-skills-tab': '' }, [
        h('div', { key: 'head', className: 'lsk-head' }, [
          h('div', { key: 'main', className: 'lsk-head-main' }, [
            h('span', { key: 'icon', className: 'lsk-head-icon' }, GridIcon()),
            h('h2', { key: 'title', className: 'lsk-title' }, view === 'market' ? t('marketTitle') : t('title')),
            h('span', { key: 'desc', className: 'lsk-desc' }, view === 'market' ? t('marketDesc') : t('desc')),
          ]),
          h('div', { key: 'actions', className: 'lsk-head-actions' }, [
            view === 'market'
              ? h('button', {
                key: 'back', type: 'button', className: 'lsk-btn',
                onClick: () => setView('installed'),
              }, t('backToSkills')) : null,
            view === 'market'
              ? h('button', {
                key: 'repos', type: 'button', className: 'lsk-btn',
                onClick: () => setRepoModalOpen(true),
              }, t('manageRepos')) : null,
            h(RefreshButton, {
              className: 'lsk-btn', title: t('refresh'), doneTitle: t('refresh'),
              label: t('refresh'), doneLabel: t('refreshed'),
              onClick: () => { setToken((value) => value + 1); setMarketToken((value) => value + 1) },
            }),
            h('div', { key: 'add', className: 'lsk-add-wrap' }, [
              h('button', {
                type: 'button', className: 'lsk-btn lsk-btn-primary lsk-btn-split',
                'aria-expanded': addMenuOpen, 'aria-haspopup': 'menu',
                onClick: () => setAddMenuOpen((value) => !value),
              }, [h('span', null, '+ ' + t('addSkill')), h('span', null, '▾')]),
              addMenuOpen ? h('div', { key: 'menu', className: 'lsk-add-menu', role: 'menu' }, [
                h('button', {
                  type: 'button', className: 'lsk-add-item', role: 'menuitem',
                  onClick: () => {
                    setAddMenuOpen(false)
                    setNewRoot(defaultSkillRoot())
                    setCreateOpen(true)
                  },
                }, [
                  h(SkillMenuIcon, { key: 'icon', kind: 'create' }),
                  h('span', { key: 'text', className: 'lsk-add-text' }, [
                    h('span', { key: 'title', className: 'lsk-add-title' }, t('create')),
                    h('span', { key: 'sub', className: 'lsk-add-sub' }, t('createHint')),
                  ]),
                ]),
                h('button', {
                  type: 'button', className: 'lsk-add-item', role: 'menuitem',
                  onClick: () => { setAddMenuOpen(false); setView('market') },
                }, [
                  h(SkillMenuIcon, { key: 'icon', kind: 'market' }),
                  h('span', { key: 'text', className: 'lsk-add-text' }, [
                    h('span', { key: 'title', className: 'lsk-add-title' }, t('fromMarket')),
                    h('span', { key: 'sub', className: 'lsk-add-sub' }, t('fromMarketHint')),
                  ]),
                ]),
                h('button', {
                  type: 'button', className: 'lsk-add-item', role: 'menuitem',
                  onClick: () => { setAddMenuOpen(false); setRepoModalOpen(true) },
                }, [
                  h(SkillMenuIcon, { key: 'icon', kind: 'repos' }),
                  h('span', { key: 'text', className: 'lsk-add-text' }, [
                    h('span', { key: 'title', className: 'lsk-add-title' }, t('manageRepos')),
                    h('span', { key: 'sub', className: 'lsk-add-sub' }, t('manageReposHint')),
                  ]),
                ]),
              ]) : null,
            ]),
          ]),
        ]),
        view === 'market' ? marketSection : null,
        view === 'installed' ? h('div', { style: { display: 'contents' } }, [
        h('div', { key: 'subnav', className: 'lsk-subnav' }, [
          h('div', { key: 'tabs', className: 'lsk-subnav-tabs', role: 'tablist', 'aria-label': t('stateFilter') },
            tabMode === 'skills'
              ? filterTabs.map(([value, label]) => h('button', {
                key: value, type: 'button', role: 'tab', className: 'lsk-tab',
                'aria-selected': filter === value,
                onClick: () => { setFilter(value); setPage(1) },
              }, `${label} (${filterCounts[value]})`))
              : [h('h3', { key: 'experts-title', className: 'lsk-title' }, t('expertsTitle')),
                h('span', { key: 'experts-desc', className: 'lsk-desc' }, t('expertsDesc'))]),
          h('div', { key: 'sub-right', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } }, [
            settings.expertMode
              ? h('div', { key: 'mode', className: 'lsk-mode-switch', role: 'group', 'aria-label': t('expertMode') }, [
                h('button', {
                  type: 'button', className: 'lsk-mode-btn',
                  'aria-pressed': tabMode === 'skills' ? 'true' : 'false',
                  onClick: () => setTabMode('skills'),
                }, t('skillListTab')),
                h('button', {
                  type: 'button', className: 'lsk-mode-btn',
                  'aria-pressed': tabMode === 'experts' ? 'true' : 'false',
                  onClick: () => setTabMode('experts'),
                }, t('expertTab')),
              ]) : null,
            lastRefresh
              ? h('span', { key: 'last-refresh', className: 'lsk-subtle' }, t('lastRefresh', { time: lastRefresh }))
              : null,
          ]),
        ]),
        tabMode === 'experts'
          ? h('div', { style: { display: 'contents' }, 'data-local-suite-experts': '' }, [
            h('div', { key: 'search-row', className: 'lsk-search-row' }, [
              h('div', { key: 'search', className: 'lsk-search' }, [
                SearchIcon(),
                h('input', {
                  type: 'search', value: expertQuery, placeholder: t('expertSearch'), 'aria-label': t('expertSearch'),
                  onChange: (event) => setExpertQuery(event.target.value),
                }),
              ]),
            ]),
            loading ? h('div', { key: 'loading', className: 'lsk-empty', role: 'status' }, t('loading')) : null,
            error ? h('div', { key: 'error', role: 'alert', className: 'lsk-empty',
              style: { color: 'var(--dsw-alias-state-error-primary)' },
            }, error) : null,
            !loading && visibleExpertGroups.length === 0
              ? h('div', { key: 'empty', className: 'lsk-empty' }, t('empty')) : null,
            h('div', { key: 'grid', className: 'lsk-grid' }, visibleExpertGroups.map((expert) =>
              h('article', {
                key: expert.id, className: 'lsk-expert-card', 'data-expert-id': expert.id,
              }, [
                h('div', { key: 'head', className: 'lsk-card-head' }, [
                  h('div', { key: 'avatar', className: 'lsk-avatar', 'aria-hidden': 'true' }, expert.name.slice(0, 1)),
                  h('div', { key: 'title-wrap', className: 'lsk-card-title-wrap' }, [
                    h('div', { key: 'title', className: 'lsk-card-title' }, h('strong', null, expert.name)),
                    h('div', { key: 'sub', className: 'lsk-card-sub' }, t('expertSkillCount', { count: expert.skills.length })),
                  ]),
                ]),
                h('p', { key: 'desc', className: 'lsk-card-desc', title: expert.description }, expert.description),
                h('div', { key: 'skills', className: 'lsk-expert-skills' }, expert.skills.map((skill) =>
                  h('button', {
                    key: skillMetaKey(skill), type: 'button', className: 'lsk-expert-skill',
                    'data-skill-name': skill.name,
                    onClick: () => openDetail(skill),
                  }, skill.name),
                )),
              ]),
            )),
            ungroupedSkillCount > 0
              ? h('div', { key: 'ungrouped', className: 'lsk-subtle' }, t('expertUngrouped', { count: ungroupedSkillCount }))
              : null,
          ])
          : h('div', { style: { display: 'contents' } }, [
        h('div', { key: 'search-row', className: 'lsk-search-row' }, [
          h('div', { key: 'search', className: 'lsk-search' }, [
            SearchIcon(),
            h('input', {
              type: 'search', value: query, placeholder: t('search'), 'aria-label': t('search'),
              onChange: (event) => { setQuery(event.target.value); setPage(1) },
            }),
          ]),
          h('button', {
            key: 'filter-toggle', type: 'button',
            className: 'lsk-btn' + (filtersOpen || advancedActive ? ' is-filter-active' : ''),
            'aria-expanded': filtersOpen, 'aria-controls': 'lsk-advanced-filters',
            onClick: () => setFiltersOpen((value) => !value),
          }, [
            h('span', { key: 'label' }, t('filters')),
            advancedActive ? h('span', { key: 'dot', className: 'lsk-filter-dot', 'aria-hidden': 'true' }, '•') : null,
            h('span', { key: 'chevron', className: 'lsk-chevron', 'aria-hidden': 'true' }, filtersOpen ? '▴' : '▾'),
          ]),
        ]),
        filtersOpen
          ? h('div', { key: 'advanced', id: 'lsk-advanced-filters', className: 'lsk-advanced' }, [
            h('label', { key: 'sort' }, [
              h('span', null, t('sort')),
              h('select', {
                value: sort, 'aria-label': t('sort'),
                onChange: (event) => { setSort(event.target.value); setPage(1) },
              }, [
                ['name', t('nameAsc')], ['nameDesc', t('nameDesc')],
                ['source', t('bySource')], ['scope', t('byScope')],
              ].map(([value, label]) => h('option', { key: value, value }, label))),
            ]),
            h('label', { key: 'show-path' }, [
              h(SuiteSwitch, {
                checked: settings.showPath,
                onChange: (checked) => commitSkillSettings({ showPath: checked }),
              }),
              h('span', null, t('showPath')),
            ]),
            h('label', { key: 'show-source' }, [
              h(SuiteSwitch, {
                checked: settings.showSource,
                onChange: (checked) => commitSkillSettings({ showSource: checked }),
              }),
              h('span', null, t('showSource')),
            ]),
            h('button', { type: 'button', className: 'lsk-btn', onClick: clearFilters }, t('clearFilters')),
          ]) : null,
        h('div', { key: 'chips-row', className: 'lsk-chips-row' }, [
          h('div', { key: 'chips', className: 'lsk-chips', role: 'group', 'aria-label': t('scope') },
            scopeChips.map(([value, label]) => h('button', {
              key: value, type: 'button', className: 'lsk-chip', 'aria-pressed': scopeFilter === value,
              title: scopeChipTitle(value),
              onClick: () => { setScopeFilter(value); setPage(1) },
            }, `${label} (${scopeCounts[value]})`))),
          h('span', { key: 'stats', className: 'lsk-subtle' }, t('stats', stats)),
        ]),
        h('div', { key: 'meta', className: 'lsk-meta' }, [
          currentProject
            ? h('div', { key: 'current-project' }, t('currentProject', { cwd: currentProject.cwd, count: currentProject.count }))
            : null,
          !complete ? h('div', { key: 'incomplete' }, t('incomplete')) : null,
        ]),
        loading ? h('div', {
          key: 'loading', role: 'status', 'aria-busy': 'true', className: 'lsk-empty',
        }, t('loading')) : null,
        error ? h('div', { key: 'error', role: 'alert', className: 'lsk-empty',
          style: { color: 'var(--dsw-alias-state-error-primary)' },
        }, error) : null,
        !loading && rows.length === 0
          ? h('div', { key: 'empty', className: 'lsk-empty' }, [
            h('span', null, t('empty')),
            h('button', { type: 'button', className: 'lsk-btn', onClick: clearFilters }, t('clearFilters')),
          ]) : null,
        h('div', { key: 'grid', className: 'lsk-grid' }, rows.map((skill) => {
          const meta = skillMeta(settings, skill)
          const key = skillMetaKey(skill)
          const more = expanded.has(key)
          const scopeText = skill.current
            ? `${t('projectBadge')} · ${t('currentBadge')}`
            : skill.scope === 'project' ? t('projectBadge') : t('globalBadge')
          const toggleMore = () => setExpanded((current) => {
            const next = new Set(current)
            if (next.has(key)) next.delete(key)
            else next.add(key)
            return next
          })
          return h('article', { key, className: 'lsk-card', 'data-skill-name': skill.name }, [
            h('div', { key: 'head', className: 'lsk-card-head' }, [
              h('div', {
                key: 'avatar', className: 'lsk-avatar' + (skill.scope === 'project' ? ' is-project' : ''),
                'aria-hidden': 'true',
              }, skill.name.slice(0, 1).toUpperCase()),
              h('div', { key: 'title-wrap', className: 'lsk-card-title-wrap' }, [
                h('div', { key: 'title', className: 'lsk-card-title' }, [
                  h('strong', { title: skill.name }, `/${skill.name}`),
                  meta.favorite ? h('span', { key: 'favorite', className: 'lsk-star', title: t('favorites') }, '★') : null,
                ]),
                h('div', { key: 'sub', className: 'lsk-card-sub' },
                  settings.showSource ? (skill.sourceLabel || skill.source) : scopeText),
              ]),
              h('button', {
                key: 'detail', type: 'button', className: 'lsk-btn lsk-card-action',
                onClick: () => openDetail(skill),
              }, t('detail')),
            ]),
            h('div', { key: 'tags', className: 'lsk-card-tags' }, [
              h('span', { key: 'scope', className: 'lsk-pill' + (skill.current ? ' lsk-pill-current' : '') }, scopeText),
              skill.modelInvocable ? h('span', { key: 'model', className: 'lsk-pill' }, t('modelBadge')) : null,
              skill.userInvocable
                ? h('span', { key: 'user', className: 'lsk-pill' }, t(skill.modelInvocable ? 'userBadge' : 'userOnlyBadge'))
                : null,
              settings.showSource ? h('span', { key: 'src', className: 'lsk-pill' }, skill.sourceLabel || skill.source) : null,
              Array.isArray(skill.issues) && skill.issues.length > 0
                ? h('span', { key: 'issue', className: 'lsk-pill lsk-pill-warn' }, t('issue')) : null,
              duplicateNames.has(skill.name)
                ? h('span', { key: 'duplicate', className: 'lsk-pill lsk-pill-warn' }, t('duplicateName')) : null,
              ...(meta.tags || []).map((tag) => h('span', { key: 'tag-' + tag, className: 'lsk-pill' }, `#${tag}`)),
            ].filter(Boolean)),
            h('p', { key: 'desc', className: 'lsk-card-desc', title: skill.description }, skill.description),
            (settings.showPath || skill.scope === 'project') && skill.path
              ? h('div', {
                key: 'path',
                className: 'lsk-card-path' + (skill.scope === 'project' ? ' is-project' : ''),
                title: skill.path,
              }, skill.path)
              : null,
            meta.note ? h('div', { key: 'note', className: 'lsk-card-note' }, meta.note) : null,
            h('div', { key: 'foot', className: 'lsk-card-foot' }, [
              skill.editable !== false && skill.path
                ? h('button', {
                  key: 'model-toggle', type: 'button', className: 'lsk-mini-btn',
                  onClick: () => toggle(skill, 'modelInvocable', !skill.modelInvocable),
                }, skill.modelInvocable ? t('disableModel') : t('enableModel')) : null,
              skill.editable !== false && skill.path
                ? h('button', {
                  key: 'user-toggle', type: 'button', className: 'lsk-mini-btn',
                  onClick: () => toggle(skill, 'userInvocable', !skill.userInvocable),
                }, skill.userInvocable ? t('disableUser') : t('enableUser')) : null,
              h('button', {
                key: 'more', type: 'button', className: 'lsk-mini-btn', 'aria-expanded': more,
                onClick: toggleMore,
              }, t('more') + (more ? ' ▴' : ' ▾')),
              more ? h('div', { key: 'more-actions', className: 'lsk-more-actions' }, [
                h('button', {
                  type: 'button', className: 'lsk-mini-btn',
                  onClick: () => updateSkillMeta(skill, { favorite: meta.favorite !== true }),
                }, meta.favorite ? t('unfavorite') : t('favorite')),
                skill.path && ctx.sidebarRight
                  ? h('button', {
                    type: 'button', className: 'lsk-mini-btn',
                    onClick: () => ctx.sidebarRight.openTab('local-suite-folder', {
                      params: { path: directoryOf(skill.path), title: skill.name },
                    }),
                  }, t('openDir')) : null,
                h('button', {
                  type: 'button', className: 'lsk-mini-btn',
                  onClick: () => void copyText(skill.name, t).then(setNotice),
                }, t('copyName')),
                skill.path
                  ? h('button', {
                    type: 'button', className: 'lsk-mini-btn',
                    onClick: () => void copyText(skill.path, t).then(setNotice),
                  }, t('copyPath')) : null,
                skill.editable !== false && skill.path
                  ? h('button', { type: 'button', className: 'lsk-mini-btn', onClick: () => askDelete(skill) }, t('delete')) : null,
              ]) : null,
            ].filter(Boolean)),
          ])
        })),
        pages > 1 ? h('div', { key: 'pager', className: 'lsk-pager' }, [
          h('button', { type: 'button', className: 'lsk-btn', disabled: currentPage <= 1, onClick: () => setPage(currentPage - 1) }, t('prev')),
          h('span', null, t('page', { page: currentPage, pages })),
          h('button', { type: 'button', className: 'lsk-btn', disabled: currentPage >= pages, onClick: () => setPage(currentPage + 1) }, t('next')),
        ]) : null,
        ]),
        ]) : null,
        notice || restore
          ? h('div', {
            key: 'notice', role: 'status',
            style: {
              position: 'fixed', right: 16, bottom: 16, zIndex: 2147483006,
              display: 'flex', alignItems: 'center', gap: 10, maxWidth: 'min(520px, calc(100vw - 32px))',
              fontSize: 12, padding: '8px 10px', borderRadius: 'var(--dsw-radius-xs)',
              border: '1px solid var(--dsw-alias-border-l2)',
              background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)',
              boxShadow: 'var(--dsw-elevation-prominent)',
            },
          }, [
            h('span', null, notice),
            restore
              ? h('button', {
                type: 'button', style: buttonStyle(false), onClick: restoreBackup,
              }, t('restore')) : null,
          ]) : null,
        detail
          ? h(Modal, {
            key: 'detail', title: `/${detail.skill.name}`, wide: true, onClose: closeDetail, closeLabel: t('close'),
          }, [
            h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } }, [
              detailNotice
                ? h('div', {
                  role: detailError ? 'alert' : 'status',
                  style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' },
                }, detailNotice) : null,
              h('label', { style: { fontSize: 12 } }, [
                h('span', null, t('tags')),
                h('input', {
                  type: 'text', value: detail.tags, style: fieldStyle,
                  onChange: (event) => setDetail({ ...detail, tags: event.target.value }),
                }),
              ]),
              h('label', { style: { fontSize: 12 } }, [
                h('span', null, t('note')),
                h('textarea', {
                  value: detail.note, rows: 2, style: fieldStyle,
                  onChange: (event) => setDetail({ ...detail, note: event.target.value }),
                }),
              ]),
              h('label', { style: { fontSize: 12 } }, [
                h('span', null, t('body')),
                h('textarea', {
                  value: detail.content, rows: 14, spellCheck: false, readOnly: detail.skill.editable === false,
                  'aria-readonly': detail.skill.editable === false,
                  style: {
                    ...fieldStyle, fontFamily: 'var(--dsw-font-family-monospace, monospace)', lineHeight: 1.5,
                    opacity: detail.skill.editable === false ? 0.75 : 1,
                  },
                  onChange: (event) => setDetail({ ...detail, content: event.target.value }),
                }),
              ]),
              h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } }, [
                h('button', {
                  type: 'button', style: buttonStyle(false), disabled: busy,
                  onClick: saveMeta,
                }, t('saveMeta')),
                h('button', {
                  type: 'button', style: buttonStyle(true), disabled: busy || detail.skill.editable === false,
                  onClick: saveDetail,
                }, t('save')),
              ]),
            ]),
          ]) : null,
        createOpen
          ? h(Modal, {
            key: 'create', title: t('create'), onClose: () => setCreateOpen(false), closeLabel: t('close'),
          }, h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } }, [
            h('label', { style: { fontSize: 12 } }, [
              h('span', null, t('root')),
              h('select', {
                value: newRoot, style: fieldStyle, 'aria-label': t('root'),
                onChange: (event) => setNewRoot(event.target.value),
              }, writableRoots().length === 0
                ? [h('option', { key: 'none', value: '' }, t('noEditableRoot'))]
                : writableRoots().map((root) => h('option', { key: root, value: root }, rootLabel(root)))),
            ]),
            h('label', { style: { fontSize: 12 } }, [
              h('span', null, t('newName')),
              h('input', { type: 'text', value: newName, style: fieldStyle, onChange: (event) => setNewName(event.target.value) }),
            ]),
            h('label', { style: { fontSize: 12 } }, [
              h('span', null, t('newDesc')),
              h('input', { type: 'text', value: newDesc, style: fieldStyle, onChange: (event) => setNewDesc(event.target.value) }),
            ]),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } }, [
              h('button', { type: 'button', style: buttonStyle(false), onClick: () => setCreateOpen(false) }, t('cancel')),
              h('button', {
                type: 'button', style: buttonStyle(true),
                disabled: busy || newName.trim() === '' || writableRoots().length === 0,
                onClick: createSkill,
              }, t('confirm')),
            ]),
          ])) : null,
        deleteTarget
          ? h(Modal, {
            key: 'delete', title: t('delete'), onClose: () => setDeleteTarget(null), closeLabel: t('close'),
          }, h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } }, [
            h('div', { style: { fontSize: 13, lineHeight: 1.6 } },
              t('deleteAskSafe', { name: deleteTarget.name })),
            h('div', { style: { fontSize: 11, opacity: 0.75, overflowWrap: 'anywhere' } }, deleteTarget.path),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } }, [
              h('button', { type: 'button', style: buttonStyle(false), onClick: () => setDeleteTarget(null) }, t('cancel')),
              h('button', {
                type: 'button', style: buttonStyle(true), disabled: busy, 'data-autofocus': '', onClick: confirmDelete,
              }, t('delete')),
            ]),
          ])) : null,
        repoModalOpen
          ? h(Modal, {
            key: 'repos', title: t('manageRepos'), wide: true,
            onClose: () => setRepoModalOpen(false), closeLabel: t('close'),
          }, h('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } }, [
            h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.5 } }, t('repoManageDesc')),
            h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } }, [
              h('select', {
                value: repoType, 'aria-label': t('source'), style: { ...fieldStyle, width: 140 },
                onChange: (event) => setRepoType(event.target.value),
              }, [
                ['github', t('sourceGithub')], ['catalog', t('sourceCatalog')],
              ].map(([value, label]) => h('option', { key: value, value }, label))),
              h('input', {
                type: 'text', value: repoInput, placeholder: t('repoPlaceholder'),
                style: { ...fieldStyle, flex: '1 1 240px' },
                onChange: (event) => setRepoInput(event.target.value),
                onKeyDown: (event) => { if (event.key === 'Enter') addRepository() },
              }),
              h('button', { type: 'button', style: buttonStyle(true), onClick: addRepository }, t('repoAdd')),
            ]),
            presets.length > 0
              ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } }, [
                h('div', { style: { fontSize: 12, fontWeight: 600 } }, t('presetRepos')),
                h('div', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, t('presetHint')),
                h('div', { className: 'lsk-preset-grid' }, presets.map((preset) => {
                  const added = repoList.some((item) => item.type === 'github' && item.value === preset.repo)
                  return h('button', {
                    key: preset.repo, type: 'button', className: 'lsk-preset',
                    disabled: added, title: preset.description,
                    onClick: () => saveRepos([...repoList, { type: 'github', value: preset.repo }], skillsmpKey),
                  }, [
                    h('span', null, preset.label || preset.repo),
                    h('span', { className: 'lsk-preset-meta' },
                      added ? t('presetAdded') : (preset.stars ? `★ ${(preset.stars / 1000).toFixed(0)}k` : preset.repo)),
                  ])
                })),
              ]) : null,
            repoList.length === 0
              ? h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)' } }, t('repoListEmpty'))
              : h('div', null, repoList.map((item) => h('div', { key: item.type + ':' + item.value, className: 'lsk-repo-row' }, [
                h('span', null, `${item.type === 'github' ? t('sourceGithub') : t('sourceCatalog')} · ${item.value}`),
                h('button', {
                  type: 'button', className: 'lsk-mini-btn',
                  onClick: () => saveRepos(repoList.filter((entry) => entry !== item), skillsmpKey),
                }, t('repoRemove')),
              ]))),
            h('label', { style: { fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 } }, [
              h('span', null, t('skillsmpKey')),
              h('input', {
                type: 'password', value: skillsmpKey, autoComplete: 'off', style: fieldStyle,
                onChange: (event) => setSkillsmpKey(event.target.value),
                onBlur: () => saveRepos(repoList, skillsmpKey, githubToken),
                onKeyDown: (event) => { if (event.key === 'Enter') saveRepos(repoList, skillsmpKey, githubToken) },
              }),
            ]),
            h('label', { style: { fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 } }, [
              h('span', null, t('githubToken')),
              h('input', {
                type: 'password', value: githubToken, autoComplete: 'off', style: fieldStyle,
                onChange: (event) => setGithubToken(event.target.value),
                onBlur: () => saveRepos(repoList, skillsmpKey, githubToken),
                onKeyDown: (event) => { if (event.key === 'Enter') saveRepos(repoList, skillsmpKey, githubToken) },
              }),
            ]),
          ])) : null,
        marketPreview
          ? h(Modal, {
            key: 'preview', title: t('previewTitle'), wide: true,
            onClose: () => setMarketPreview(null), closeLabel: t('close'),
          }, h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } }, [
            h('div', { style: { fontSize: 14, fontWeight: 600 } }, `/${marketPreview.name || marketPreview.rawUrl}`),
            marketPreview.description
              ? h('div', { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, marketPreview.description)
              : null,
            h('div', { style: { fontSize: 11, opacity: 0.75, overflowWrap: 'anywhere' } }, marketPreview.rawUrl),
            marketPreview.error
              ? h('div', { role: 'alert', style: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, marketPreview.error)
              : marketPreview.loading
                ? h('div', { role: 'status', style: { fontSize: 12 } }, t('loading'))
                : h('pre', { className: 'lsk-code' }, marketPreview.content),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } }, [
              h('button', { type: 'button', style: buttonStyle(false), onClick: () => setMarketPreview(null) }, t('cancel')),
              h('button', {
                type: 'button', style: buttonStyle(true),
                disabled: busy || marketPreview.loading || Boolean(marketPreview.error),
                onClick: () => setInstallTarget(marketPreview),
              }, t('install')),
            ]),
          ])) : null,
        installTarget
          ? h(Modal, {
            key: 'install', title: t('install'),
            onClose: () => setInstallTarget(null), closeLabel: t('close'),
          }, h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } }, [
            h('div', { style: { fontSize: 13, lineHeight: 1.6 } },
              t('installAsk', { name: installTarget.name, source: installTarget.sourceLabel || installTarget.rawUrl })),
            h('div', { style: { fontSize: 11, opacity: 0.75, overflowWrap: 'anywhere' } }, installTarget.rawUrl),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } }, [
              h('button', { type: 'button', style: buttonStyle(false), onClick: () => setInstallTarget(null) }, t('cancel')),
              h('button', {
                type: 'button', style: buttonStyle(true), disabled: busy, 'data-autofocus': '',
                onClick: confirmInstall,
              }, t('install')),
            ]),
          ])) : null,
      ])
    }

    function SkillToggle(props) {
      return h('label', {
        style: {
          display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0',
          borderBottom: '1px solid var(--dsw-alias-border-l1)', cursor: 'pointer',
        },
      }, [
        h(SuiteSwitch, {
          setting: props.setting, checked: props.checked,
          onChange: props.onChange,
        }),
        h('span', { style: { display: 'flex', flexDirection: 'column', gap: 2 } }, [
          h('span', { style: { fontSize: 13, color: 'var(--dsw-alias-label-primary)' } }, props.label),
          h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, props.hint),
        ]),
      ])
    }

    function SkillSettings(props) {
      const { t } = props
      const settings = useSkillSettings()
      const select = (setting, label, value, options, onChange) => h('label', {
        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
      }, [
        h('span', { style: { fontSize: 13, color: 'var(--dsw-alias-label-primary)' } }, label),
        h('select', {
          'data-setting': setting, value: String(value), 'aria-label': label, style: { ...fieldStyle, width: 160 },
          onChange: (event) => onChange(event.target.value),
        }, options.map((option) => h('option', { key: option.value, value: String(option.value) }, option.label))),
      ])
      return h('div', {
        style: { display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 720, fontFamily: 'var(--dsw-font-family)' },
        'data-local-suite-skills-settings': '',
      }, [
        h('div', {
          style: { fontSize: 12, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)', paddingBottom: 8 },
        }, t('settingsDesc')),
        h(SkillToggle, {
          setting: 'tabEnabled', label: t('tabEnabled'), hint: t('tabEnabledHint'),
          checked: settings.tabEnabled,
          onChange: (value) => commitSkillSettings({ tabEnabled: value }),
        }),
        h(SkillToggle, {
          setting: 'composerEnabled', label: t('composerEnabled'), hint: t('composerEnabledHint'),
          checked: settings.composerEnabled,
          onChange: (value) => commitSkillSettings({ composerEnabled: value }),
        }),
        h(SkillToggle, {
          setting: 'expertMode', label: t('expertMode'), hint: t('expertModeHint'),
          checked: settings.expertMode,
          onChange: (value) => commitSkillSettings({ expertMode: value }),
        }),
        select('pageSize', t('pageSize'), settings.pageSize,
          [10, 20, 50, 100, 200].map((value) => ({ value, label: String(value) })),
          (value) => commitSkillSettings({ pageSize: Number(value) })),
        select('defaultFilter', t('defaultFilter'), settings.defaultFilter,
          [['all', t('all')], ['favorites', t('favorites')], ['model', t('model')], ['user', t('user')], ['userOnly', t('userOnly')], ['disabled', t('disabled')]]
            .map(([value, label]) => ({ value, label })),
          (value) => commitSkillSettings({ defaultFilter: value })),
        select('defaultScope', t('defaultScope'), settings.defaultScope,
          [['all', t('scopeAll')], ['project', t('scopeProject')], ['global', t('scopeGlobal')]]
            .map(([value, label]) => ({ value, label })),
          (value) => commitSkillSettings({ defaultScope: value })),
        select('defaultSort', t('defaultSort'), settings.defaultSort,
          [['name', t('nameAsc')], ['nameDesc', t('nameDesc')], ['source', t('bySource')], ['scope', t('byScope')]]
            .map(([value, label]) => ({ value, label })),
          (value) => commitSkillSettings({ defaultSort: value })),
        h(SkillToggle, {
          setting: 'showPath', label: t('showPath'), hint: t('showPath'), checked: settings.showPath,
          onChange: (value) => commitSkillSettings({ showPath: value }),
        }),
        h(SkillToggle, {
          setting: 'showSource', label: t('showSource'), hint: t('showSource'), checked: settings.showSource,
          onChange: (value) => commitSkillSettings({ showSource: value }),
        }),
        h(SkillToggle, {
          setting: 'confirmDanger', label: t('confirmDanger'), hint: t('confirmDanger'), checked: settings.confirmDanger,
          onChange: (value) => commitSkillSettings({ confirmDanger: value }),
        }),
        h(SkillToggle, {
          setting: 'autoRefresh', label: t('autoRefresh'), hint: t('autoRefresh'), checked: settings.autoRefresh,
          onChange: (value) => commitSkillSettings({ autoRefresh: value }),
        }),
        select('refreshSeconds', t('refreshSeconds'), settings.refreshSeconds,
          [5, 15, 30, 60, 300].map((value) => ({ value, label: String(value) })),
          (value) => commitSkillSettings({ refreshSeconds: Number(value) })),
        h(SkillToggle, {
          setting: 'includeNoPath', label: t('includeNoPath'), hint: t('includeNoPath'), checked: settings.includeNoPath,
          onChange: (value) => commitSkillSettings({ includeNoPath: value }),
        }),
        h('div', { style: { display: 'flex', justifyContent: 'flex-end', paddingTop: 10 } },
        h('button', {
          type: 'button', style: buttonStyle(false),
          onClick: () => commitSkillSettings({ ...SKILL_DEFAULTS, meta: getSkillSettings().meta }),
        }, t('reset'))),
      ])
    }

    const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
    const SKILL_TOKEN_RE = /(^|\s)\/([a-z0-9]+(?:-[a-z0-9]+)*)(?=\s|$)/g
    function escapeSkillRegExp(value) {
      return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    }
    function draftSkillTokens(draft) {
      const names = new Set()
      for (const match of String(draft || '').matchAll(SKILL_TOKEN_RE)) {
        if (match[2]) names.add(match[2])
      }
      return names
    }
    function removeSkillTokenFromDraft(draft, name) {
      const text = String(draft || '')
      const re = new RegExp(`(^|\\s)/${escapeSkillRegExp(name)}(?=\\s|$)`, 'g')
      let last = null
      for (const match of text.matchAll(re)) last = match
      if (!last) return text
      let start = last.index + last[1].length
      let end = start + 1 + name.length
      if (text[end] === ' ') end += 1
      else if (text[start - 1] === ' ') start -= 1
      return text.slice(0, start) + text.slice(end)
    }
    function removeSkillTokensFromDraft(draft, names) {
      let text = String(draft || '')
      for (const name of names) {
        const re = new RegExp(`(^|\\s)/${escapeSkillRegExp(name)}(?=\\s|$)`, 'g')
        text = text.replace(re, (_whole, lead) => lead === '' ? '' : ' ')
      }
      return text.replace(/^ +| +$/g, '')
    }
    function appendSkillTokenToDraft(draft, name) {
      const text = String(draft || '')
      const sep = text.length > 0 && !/\s$/.test(text) ? ' ' : ''
      return text + sep + '/' + name + ' '
    }
    function appendSkillTokensToDraft(draft, names) {
      let text = String(draft || '')
      for (const name of names) text = appendSkillTokenToDraft(text, name)
      return text
    }
    function activeExpertIdFromDraft(text, experts) {
      const tokens = draftSkillTokens(text)
      if (tokens.size === 0) return ''
      const owned = new Set()
      for (const expert of experts) {
        for (const skill of expert.skills) owned.add(skill.name)
      }
      for (const expert of experts) {
        const members = expert.skills.map(skill => skill.name)
        if (members.length < 2) continue
        if (!members.every(name => tokens.has(name))) continue
        if ([...tokens].some(name => owned.has(name) && !members.includes(name))) continue
        return expert.id
      }
      return ''
    }
    // Spans below use `detectText` offsets (the coordinate space of native `replaceText`
    // / `captureInsertion`), so they stay exact even when reference chips exist.
    function findSkillTokenSpans(detectText, name) {
      const text = String(detectText || '')
      const re = new RegExp(`(^|\\s)/${escapeSkillRegExp(name)}(?=\\s|$)`, 'g')
      const spans = []
      for (const match of text.matchAll(re)) {
        let start = match.index + match[1].length
        let end = start + 1 + name.length
        if (text[end] === ' ') end += 1
        else if (text[start - 1] === ' ') start -= 1
        spans.push({ start, end })
      }
      return spans
    }
    function removeLastSkillTokenSpan(text, name) {
      const spans = findSkillTokenSpans(text, name)
      const last = spans[spans.length - 1]
      if (!last) return null
      return { text: text.slice(0, last.start) + text.slice(last.end), span: last }
    }
    function computeSkillInsertion(detectText, span, name) {
      const text = String(detectText || '')
      const start = Math.max(0, Math.min(Number(span?.start) || 0, text.length))
      const end = Math.max(start, Math.min(Number(span?.end) || 0, text.length))
      const before = text.slice(0, start)
      const after = text.slice(end)
      const prefix = before.length > 0 && !/\s$/.test(before) ? ' ' : ''
      const tail = after.length > 0 && /^\s/.test(after) ? '' : ' '
      return { text: `${prefix}/${name}${tail}`, span: { start, end } }
    }
    const MCP_TOKEN_RE = /【请调用MCP:([^】\n]+)】/g
    function mcpToken(name) {
      return `【请调用MCP:${name}】`
    }
    function draftMcpTokens(draft) {
      const names = new Set()
      for (const match of String(draft || '').matchAll(MCP_TOKEN_RE)) {
        const name = String(match[1] || '').trim()
        if (name) names.add(name)
      }
      return names
    }
    function findMcpTokenSpans(detectText, name) {
      const text = String(detectText || '')
      const token = mcpToken(name)
      const spans = []
      let from = 0
      while (from <= text.length) {
        const index = text.indexOf(token, from)
        if (index < 0) break
        let start = index
        let end = index + token.length
        if (text[end] === ' ') end += 1
        else if (start > 0 && text[start - 1] === ' ') start -= 1
        spans.push({ start, end })
        from = index + token.length
      }
      return spans
    }
    function removeMcpTokenFromDraft(draft, name) {
      const text = String(draft || '')
      const spans = findMcpTokenSpans(text, name)
      let next = text
      for (let index = spans.length - 1; index >= 0; index -= 1) {
        next = next.slice(0, spans[index].start) + next.slice(spans[index].end)
      }
      return next
    }
    function appendMcpTokenToDraft(draft, name) {
      const text = String(draft || '')
      const sep = text.length > 0 && !/\s$/.test(text) ? ' ' : ''
      return text + sep + mcpToken(name) + ' '
    }
    function computeMcpInsertion(detectText, span, name) {
      const text = String(detectText || '')
      const start = Math.max(0, Math.min(Number(span?.start) || 0, text.length))
      const end = Math.max(start, Math.min(Number(span?.end) || 0, text.length))
      const before = text.slice(0, start)
      const after = text.slice(end)
      const prefix = before.length > 0 && !/\s$/.test(before) ? ' ' : ''
      const tail = after.length > 0 && /^\s/.test(after) ? '' : ' '
      return { text: `${prefix}${mcpToken(name)}${tail}`, span: { start, end } }
    }
    // Same route as DSH's own `/` menu: `slash/input-insert-text` calls
    // DraftEditorRuntime.replaceText without the `Co` skip tag, so `/skill` becomes a
    // blue TextRefNode instead of plain text. Returns null when bridge is unavailable.
    function runNativeComposerReplace(rootCtx, sessionId, span, text) {
      if (!rootCtx || typeof sessionId !== 'string' || sessionId === '') return null
      try {
        const sessions = typeof rootCtx.get === 'function' ? rootCtx.get('sessions') : rootCtx.sessions
        const scoped = sessions && typeof sessions.scope === 'function' ? sessions.scope(sessionId) : null
        if (!scoped || typeof scoped.bail !== 'function') return null
        const result = scoped.bail(scoped, 'slash/input-insert-text', { text, span })
        if (typeof result === 'boolean') return result
        return result === undefined || result !== false
      } catch {
        return null
      }
    }
    function findComposerAnchorElement(triggerEl) {
      if (!triggerEl) return null
      let el = triggerEl.parentElement || null
      let guard = 0
      while (el && guard++ < 16) {
        const tag = el.tagName
        if (tag === 'BODY' || tag === 'HTML') break
        const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null
        const hasEditor = typeof el.querySelector === 'function'
          && el.querySelector('[contenteditable="true"], textarea')
        if (hasEditor && (!rect || rect.width >= 240)) return el
        if (!el.parentElement || el.parentElement === el) break
        el = el.parentElement
      }
      return triggerEl.parentElement || null
    }
    function computePickerAnchorPosition(anchorRect, panelHeight, viewportWidth, viewportHeight, fallbackRect) {
      const vw = Math.max(320, Number(viewportWidth) || 1280)
      const vh = Math.max(240, Number(viewportHeight) || 800)
      const rect = anchorRect && typeof anchorRect.width === 'number'
        ? anchorRect
        : (fallbackRect || { left: 16, right: 360, top: vh - 120, bottom: vh - 64, width: 344 })
      const width = Math.round(Math.max(280, Math.min(Math.max(rect.width || 344, 300), 440, vw - 16)))
      const desired = Math.max(140, Math.min(Number(panelHeight) || 360, 440))
      const left = Math.round(Math.max(8, Math.min(Number(rect.left) || 8, vw - width - 8)))
      const gap = 8
      const spaceAbove = Math.max(0, rect.top - gap * 2)
      const spaceBelow = Math.max(0, vh - rect.bottom - gap * 2)
      let side = 'above'
      if (spaceAbove >= desired) side = 'above'
      else if (spaceBelow >= desired) side = 'below'
      else side = spaceAbove >= spaceBelow ? 'above' : 'below'
      const avail = side === 'above' ? spaceAbove : spaceBelow
      const maxHeight = Math.max(120, Math.min(desired, avail))
      const usedHeight = Math.min(desired, avail)
      const top = Math.round(Math.max(
        gap,
        Math.min(side === 'above' ? rect.top - usedHeight - gap : rect.bottom + gap, Math.max(gap, vh - maxHeight - gap)),
      ))
      return { left, top, width, maxHeight: Math.round(maxHeight) }
    }

    function ComposerSkillIcon() {
      return h('svg', {
        width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.5,
        strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
      }, [
        h('path', { key: 'a', d: 'M7.5 1.75l1.35 3.4 3.4 1.35-3.4 1.35L7.5 11.25 6.15 7.85 2.75 6.5l3.4-1.35z' }),
        h('path', { key: 'b', d: 'M12.25 10.25l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z' }),
      ])
    }

    function useFallbackProjection(selector) { return selector(null) }

    function ComposerSkillPicker({ t, useInput, useProjection, inputActions, sessionId, rootCtx }) {
      const input = typeof useInput === 'function' ? useInput(s => s) : { draft: '', draftRev: 0 }
      const draft = typeof input?.draft === 'string' ? input.draft : ''
      const draftRev = typeof input?.draftRev === 'number' ? input.draftRev : 0
      const hasChips = Array.isArray(input?.occurrences) && input.occurrences.length > 0
      const projectionHook = typeof useProjection === 'function' ? useProjection : useFallbackProjection
      const projection = projectionHook(s => s)
      const detectText = typeof projection?.detectText === 'string' ? projection.detectText : draft
      const [open, setOpen] = useState(false)
      const [panelPos, setPanelPos] = useState(null)
      const [skills, setSkills] = useState([])
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState('')
      const [query, setQuery] = useState('')
      const [scope, setScope] = useState('all')
      const [reload, setReload] = useState(0)
      const [pickerRoots, setPickerRoots] = useState([])
      const [tab, setTab] = useState('skills')
      const [connectors, setConnectors] = useState(null)
      const [connLoading, setConnLoading] = useState(false)
      const [connError, setConnError] = useState('')
      const [connQuery, setConnQuery] = useState('')
      const [connReload, setConnReload] = useState(0)
      const [connBusy, setConnBusy] = useState('')
      const [connNotice, setConnNotice] = useState(null)
      const [pendingStdio, setPendingStdio] = useState(null)
      const [showHidden, setShowHidden] = useState(false)
      const [mcpDragId, setMcpDragId] = useState('')
      const [mcpDrop, setMcpDrop] = useState(null)
      const [expertQuery, setExpertQuery] = useState('')
      const mcpDragRef = useRef('')
      const pickerLiveTimerRef = useRef(null)
      useEffect(() => () => clearTimeout(pickerLiveTimerRef.current), [])
      const settings = useSkillSettings()
      const triggerRef = useRef(null)
      const popoverRef = useRef(null)
      const actionsRef = useRef(inputActions)
      actionsRef.current = inputActions

      useEffect(() => {
        if (!open) return undefined
        const controller = new AbortController()
        let active = true
        setLoading(true)
        setError('')
        api('/api/local-suite/skills', { signal: controller.signal })
          .then((value) => {
            if (!active) return
            const byName = new Map()
            for (const skill of Array.isArray(value.skills) ? value.skills : []) {
              if (!skill || typeof skill.name !== 'string' || !SKILL_NAME_RE.test(skill.name)) continue
              if (skill.userInvocable === false) continue
              const prev = byName.get(skill.name)
              if (!prev || (skill.current && !prev.current) || (skill.scope === 'project' && prev.scope !== 'project')) {
                byName.set(skill.name, skill)
              }
            }
            setSkills([...byName.values()].sort((a, b) => a.name.localeCompare(b.name)))
            setPickerRoots(Array.isArray(value.roots) ? value.roots : [])
            setLoading(false)
          })
          .catch((failure) => {
            if (!active || controller.signal.aborted) return
            setError(failure instanceof Error ? failure.message : String(failure))
            setLoading(false)
          })
        return () => { active = false; controller.abort() }
      }, [open, reload])

      // While the composer picker is open, refresh candidates when skills change on disk.
      suite.liveWatch.useLiveSkillsWatch(open ? pickerRoots : [], () => {
        if (pickerLiveTimerRef.current !== null) clearTimeout(pickerLiveTimerRef.current)
        pickerLiveTimerRef.current = setTimeout(() => {
          pickerLiveTimerRef.current = null
          setReload(value => value + 1)
        }, 250)
      }, open)

      useEffect(() => {
        if (!open || tab !== 'connections') return undefined
        const controller = new AbortController()
        let active = true
        setConnLoading(true)
        setConnError('')
        api('/api/local-suite/connectors', { signal: controller.signal })
          .then((value) => {
            if (!active) return
            if (!value || value.available === false) {
              setConnectors(null)
              setConnError('__unavailable__')
              setConnLoading(false)
              return
            }
            setConnectors({
              revision: typeof value.revision === 'string' ? value.revision : '',
              customAvailable: value.customAvailable === true,
              custom: Array.isArray(value.custom) ? value.custom : [],
            })
            setConnLoading(false)
          })
          .catch((failure) => {
            if (!active || controller.signal.aborted) return
            setConnError(failure instanceof Error ? failure.message : String(failure))
            setConnLoading(false)
          })
        return () => { active = false; controller.abort() }
      }, [open, tab, connReload])

      useEffect(() => {
        if (open) return
        setPendingStdio(null)
        setConnNotice(null)
      }, [open])

      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = (event) => {
          const target = event.target
          if (popoverRef.current && typeof popoverRef.current.contains === 'function'
            && popoverRef.current.contains(target)) return
          if (triggerRef.current && typeof triggerRef.current.contains === 'function'
            && triggerRef.current.contains(target)) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            setOpen(false)
          }
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open])

      const known = useMemo(() => new Set(skills.map((skill) => skill.name)), [skills])
      const selected = useMemo(
        () => [...draftSkillTokens(draft)].filter((name) => known.has(name)),
        [draft, known],
      )
      const selectedSet = useMemo(() => new Set(selected), [selected])
      const selectedMcpNames = useMemo(() => {
        const names = new Set(draftMcpTokens(draft))
        for (const name of draftMcpTokens(detectText)) names.add(name)
        return names
      }, [draft, detectText])
      const selectedMcpCount = selectedMcpNames.size
      const visible = useMemo(() => {
        const needle = query.trim().toLowerCase()
        return skills.filter((skill) => {
          const meta = skillMeta(settings, skill)
          if (scope === 'favorites' && meta.favorite !== true) return false
          if (scope === 'project' && skill.scope !== 'project') return false
          if (scope === 'current' && skill.current !== true) return false
          if (scope === 'global' && skill.scope !== 'global') return false
          const hay = `${skill.name} ${skill.description || ''} ${skill.whenToUse || ''} ${meta.tags || ''}`.toLowerCase()
          return needle === '' || hay.includes(needle)
        })
      }, [skills, query, scope, settings])
      const experts = useMemo(() => {
        if (!settings.expertMode) return []
        const withMeta = skills.map((skill) => {
          const meta = skillMeta(settings, skill)
          return { ...skill, tags: meta.tags, note: meta.note }
        })
        return groupSkillsIntoExperts(withMeta, { withMeta: true }).experts
      }, [skills, settings])
      const expertById = useMemo(() => new Map(experts.map(expert => [expert.id, expert])), [experts])
      const activeExpertId = useMemo(
        () => activeExpertIdFromDraft(detectText, experts),
        [detectText, experts],
      )
      const visibleExperts = useMemo(() => {
        const needle = expertQuery.trim().toLowerCase()
        return experts.filter(expert => needle === '' || [
          expert.name, expert.description,
          ...expert.skills.flatMap(skill => [skill.name, skill.description]),
        ].filter(Boolean).join(' ').toLowerCase().includes(needle))
      }, [experts, expertQuery])
      useEffect(() => {
        if (!settings.expertMode && tab === 'experts') setTab('skills')
      }, [settings.expertMode, tab])

      const orderedCustomConnectors = useMemo(() => {
        const list = connectors && Array.isArray(connectors.custom) ? connectors.custom : []
        const order = Array.isArray(settings.mcpOrder) ? settings.mcpOrder : []
        const rank = new Map()
        for (const id of order) {
          if (typeof id === 'string' && !rank.has(id)) rank.set(id, rank.size)
        }
        return list
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => item && typeof item.id === 'string')
          .sort((a, b) => {
            const ar = rank.has(a.item.id) ? rank.get(a.item.id) : Number.MAX_SAFE_INTEGER
            const br = rank.has(b.item.id) ? rank.get(b.item.id) : Number.MAX_SAFE_INTEGER
            return ar === br ? a.index - b.index : ar - br
          })
          .map(({ item }) => item)
      }, [connectors, settings.mcpOrder])

      const customConnectors = useMemo(() => {
        const needle = connQuery.trim().toLowerCase()
        return orderedCustomConnectors.filter((item) => {
          const hay = `${item.name || ''} ${item.id} ${item.transport || ''} ${item.state || ''}`.toLowerCase()
          return needle === '' || hay.includes(needle)
        })
      }, [orderedCustomConnectors, connQuery])

      const hiddenMcpSet = useMemo(
        () => new Set(Array.isArray(settings.hiddenMcp) ? settings.hiddenMcp : []),
        [settings.hiddenMcp],
      )
      const hiddenConnectorCount = useMemo(() => {
        const list = connectors && Array.isArray(connectors.custom) ? connectors.custom : []
        return list.filter(item => item && typeof item.id === 'string' && hiddenMcpSet.has(item.id)).length
      }, [connectors, hiddenMcpSet])
      const shownCustomConnectors = useMemo(
        () => customConnectors.filter(item => showHidden || !hiddenMcpSet.has(item.id)),
        [customConnectors, showHidden, hiddenMcpSet],
      )

      const moveMcpTo = (draggedId, targetId, after) => {
        const ids = orderedCustomConnectors.map(item => item.id)
        if (draggedId === targetId || !ids.includes(draggedId) || !ids.includes(targetId)) return
        const next = ids.filter(id => id !== draggedId)
        const at = next.indexOf(targetId)
        if (at < 0) return
        next.splice(at + (after ? 1 : 0), 0, draggedId)
        commitSkillSettings({ mcpOrder: next })
      }

      const moveMcpBy = (id, delta) => {
        const visibleIds = shownCustomConnectors.map(item => item.id)
        const at = visibleIds.indexOf(id)
        if (at < 0) return
        const targetId = visibleIds[at + delta]
        if (!targetId) return
        moveMcpTo(id, targetId, delta > 0)
      }

      const mcpDropAfter = (event, id) => {
        const rect = event?.currentTarget?.getBoundingClientRect?.()
        if (rect && typeof event?.clientY === 'number' && rect.height > 0) {
          return event.clientY > rect.top + rect.height / 2
        }
        return Boolean(mcpDrop && mcpDrop.id === id && mcpDrop.after)
      }

      const startMcpDrag = (event, id) => {
        mcpDragRef.current = id
        setMcpDragId(id)
        setMcpDrop(null)
        if (event?.dataTransfer) {
          try {
            event.dataTransfer.setData('text/plain', id)
            event.dataTransfer.effectAllowed = 'move'
          } catch {}
        }
      }

      const overMcp = (event, id) => {
        const source = mcpDragRef.current
        if (!source || source === id) return
        if (event?.preventDefault) event.preventDefault()
        if (event?.dataTransfer) {
          try { event.dataTransfer.dropEffect = 'move' } catch {}
        }
        const after = mcpDropAfter(event, id)
        setMcpDrop(prev => (prev && prev.id === id && prev.after === after ? prev : { id, after }))
      }

      const leaveMcp = (event, id) => {
        const nextTarget = event?.relatedTarget
        if (nextTarget && event?.currentTarget?.contains?.(nextTarget)) return
        setMcpDrop(prev => (prev && prev.id === id ? null : prev))
      }

      const dropMcp = (event, id) => {
        if (event?.preventDefault) event.preventDefault()
        const source = mcpDragRef.current
        const after = mcpDropAfter(event, id)
        mcpDragRef.current = ''
        setMcpDragId('')
        setMcpDrop(null)
        if (source && source !== id) moveMcpTo(source, id, after)
      }

      const endMcpDrag = () => {
        mcpDragRef.current = ''
        setMcpDragId('')
        setMcpDrop(null)
      }

      useEffect(() => {
        if (!open || typeof window === 'undefined') return undefined
        let frame = null
        const update = () => {
          const popover = popoverRef.current
          if (!popover || typeof popover.getBoundingClientRect !== 'function') return
          const anchorEl = findComposerAnchorElement(triggerRef.current)
          const anchorRect = anchorEl && typeof anchorEl.getBoundingClientRect === 'function'
            ? anchorEl.getBoundingClientRect() : null
          const triggerRect = triggerRef.current && typeof triggerRef.current.getBoundingClientRect === 'function'
            ? triggerRef.current.getBoundingClientRect() : null
          const popRect = popover.getBoundingClientRect()
          const next = computePickerAnchorPosition(
            anchorRect, popRect.height || popover.offsetHeight,
            window.innerWidth, window.innerHeight, triggerRect,
          )
          setPanelPos((prev) => (prev && prev.left === next.left && prev.top === next.top
            && prev.width === next.width && prev.maxHeight === next.maxHeight)
            ? prev : next)
        }
        const initTimer = setTimeout(update, 0)
        if (initTimer && typeof initTimer.unref === 'function') initTimer.unref()
        if (typeof requestAnimationFrame === 'function') {
          frame = requestAnimationFrame(() => update())
        }
        if (typeof window.addEventListener === 'function') {
          window.addEventListener('resize', update)
          window.addEventListener('scroll', update, true)
        }
        let observer = null
        if (typeof ResizeObserver === 'function') {
          try {
            observer = new ResizeObserver(update)
            const anchorEl = findComposerAnchorElement(triggerRef.current)
            if (anchorEl) observer.observe(anchorEl)
            if (popoverRef.current) observer.observe(popoverRef.current)
          } catch {
            observer = null
          }
        }
        const poll = setInterval(update, 400)
        if (poll && typeof poll.unref === 'function') poll.unref()
        return () => {
          clearTimeout(initTimer)
          if (frame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
          clearInterval(poll)
          if (observer) observer.disconnect()
          if (typeof window.removeEventListener === 'function') {
            window.removeEventListener('resize', update)
            window.removeEventListener('scroll', update, true)
          }
        }
      }, [open])

      const writeDraft = (nextText) => {
        const actions = actionsRef.current
        if (actions && typeof actions.setDraft === 'function') actions.setDraft(nextText)
      }
      const freshCaretSpan = () => {
        const actions = actionsRef.current
        if (actions && typeof actions.captureInsertion === 'function') {
          const span = actions.captureInsertion()
          if (span && typeof span.draftRev === 'number') return span
        }
        return { start: detectText.length, end: detectText.length, draftRev }
      }
      const nativeBridgeActive = Boolean(rootCtx && typeof sessionId === 'string' && sessionId !== '')
      const toggle = (name) => {
        const actions = actionsRef.current
        if (!actions) return
        // Preferred path: identical to DSH's own `/` menu selection. `slash/input-insert-text`
        // runs replaceText without the Co skip tag, producing a blue TextRefNode in the
        // composer and a blue skill ReferenceChip after sending. Works with chips present.
        if (nativeBridgeActive) {
          if (selectedSet.has(name)) {
            const found = findSkillTokenSpans(detectText, name)
            const last = found[found.length - 1]
            if (last) {
              const caret = freshCaretSpan()
              const ok = runNativeComposerReplace(
                rootCtx, sessionId, { start: last.start, end: last.end, draftRev: caret.draftRev }, '',
              )
              if (ok === true) return
            }
          } else {
            for (let attempt = 0; attempt < 2; attempt += 1) {
              const caret = freshCaretSpan()
              const ins = computeSkillInsertion(detectText, caret, name)
              const ok = runNativeComposerReplace(
                rootCtx, sessionId, { ...ins.span, draftRev: caret.draftRev }, ins.text,
              )
              if (ok === true) return
              if (ok === null) break
            }
          }
        }
        // Fallback when native bridge is unavailable.
        if (hasChips || typeof actions.insertText !== 'function') {
          writeDraft(selectedSet.has(name)
            ? removeSkillTokenFromDraft(draft, name)
            : appendSkillTokenToDraft(draft, name))
          return
        }
        if (selectedSet.has(name)) {
          const re = new RegExp(`(^|\\s)/${escapeSkillRegExp(name)}(?=\\s|$)`, 'g')
          const matches = [...draft.matchAll(re)]
          const last = matches[matches.length - 1]
          if (!last) return
          let start = last.index + last[1].length
          let end = start + 1 + name.length
          if (draft[end] === ' ') end += 1
          else if (draft[start - 1] === ' ') start -= 1
          if (!actions.insertText('', { start, end, draftRev })) {
            writeDraft(removeSkillTokenFromDraft(draft, name))
          }
          return
        }
        const span = typeof actions.captureInsertion === 'function'
          ? actions.captureInsertion()
          : { start: draft.length, end: draft.length, draftRev }
        const before = draft.slice(0, span.start)
        const after = draft.slice(span.end)
        const prefix = before.length > 0 && !/\s$/.test(before) ? ' ' : ''
        const tail = after.length > 0 && /^\s/.test(after) ? '' : ' '
        const insertion = prefix + '/' + name + tail
        if (!actions.insertText(insertion, span)) {
          writeDraft(before + insertion + after)
        }
      }
      const clearSelected = () => {
        if (selected.length === 0) return
        if (nativeBridgeActive) {
          const allSpans = []
          const seen = new Set()
          for (const name of selected) {
            for (const span of findSkillTokenSpans(detectText, name)) {
              const key = `${span.start}:${span.end}`
              if (!seen.has(key)) { seen.add(key); allSpans.push(span) }
            }
          }
          allSpans.sort((a, b) => b.start - a.start)
          let okAll = allSpans.length > 0
          for (const span of allSpans) {
            const caret = freshCaretSpan()
            if (runNativeComposerReplace(
              rootCtx, sessionId, { start: span.start, end: span.end, draftRev: caret.draftRev }, '',
            ) !== true) {
              okAll = false
              break
            }
          }
          if (okAll) return
        }
        writeDraft(removeSkillTokensFromDraft(draft, selected))
      }

      // 单一专家：一次只载入一个专家的全部技能，再次点击取消。
      const applyExpert = (expert) => {
        const actions = actionsRef.current
        if (!actions || !expert || !expertById.has(expert.id)) return
        const deselect = activeExpertId === expert.id
        const ownedNames = [...new Set(experts.flatMap(item => item.skills.map(skill => skill.name)))]
        const insertNames = deselect ? [] : expert.skills.map(skill => skill.name)
        const fallbackNext = appendSkillTokensToDraft(removeSkillTokensFromDraft(draft, ownedNames), insertNames)
        if (nativeBridgeActive) {
          let mirror = String(detectText || '')
          let okAll = true
          for (const name of ownedNames) {
            let removed = removeLastSkillTokenSpan(mirror, name)
            while (removed) {
              const caret = freshCaretSpan()
              if (runNativeComposerReplace(
                rootCtx, sessionId,
                { start: removed.span.start, end: removed.span.end, draftRev: caret.draftRev }, '',
              ) !== true) { okAll = false; break }
              mirror = removed.text
              removed = removeLastSkillTokenSpan(mirror, name)
            }
            if (!okAll) break
          }
          if (okAll) {
            if (insertNames.length === 0) return
            const prefix = mirror.length > 0 && !/\s$/.test(mirror) ? ' ' : ''
            const ins = {
              text: prefix + insertNames.map(name => '/' + name).join(' ') + ' ',
              span: { start: mirror.length, end: mirror.length },
            }
            const caret = freshCaretSpan()
            const ok = runNativeComposerReplace(
              rootCtx, sessionId, { ...ins.span, draftRev: caret.draftRev }, ins.text,
            )
            if (ok === true) return
            if (ok !== null) okAll = false
          }
        }
        writeDraft(fallbackNext)
      }

      const removeMcpSelection = (name) => {
        if (!name || !selectedMcpNames.has(name)) return
        if (nativeBridgeActive) {
          const spans = findMcpTokenSpans(detectText, name)
          let okAll = spans.length > 0
          for (let index = spans.length - 1; index >= 0; index -= 1) {
            const caret = freshCaretSpan()
            const ok = runNativeComposerReplace(
              rootCtx, sessionId,
              { start: spans[index].start, end: spans[index].end, draftRev: caret.draftRev }, '',
            )
            if (ok !== true) {
              okAll = false
              break
            }
          }
          if (okAll) return
        }
        writeDraft(removeMcpTokenFromDraft(draft, name))
      }

      const toggleMcp = (item) => {
        const actions = actionsRef.current
        if (!actions || !item) return
        const name = typeof item.name === 'string' ? item.name.trim() : ''
        if (!name || name.includes('】') || /[\r\n]/.test(name)) return
        setConnNotice(null)
        if (selectedMcpNames.has(name)) {
          removeMcpSelection(name)
          setConnNotice({ tone: 'ok', text: t('connectorDeselectedNotice') })
          return
        }
        if (item.state !== 'on') return
        if (nativeBridgeActive) {
          for (let attempt = 0; attempt < 2; attempt += 1) {
            const caret = freshCaretSpan()
            const ins = computeMcpInsertion(detectText, caret, name)
            const ok = runNativeComposerReplace(
              rootCtx, sessionId, { ...ins.span, draftRev: caret.draftRev }, ins.text,
            )
            if (ok === true) {
              setConnNotice({ tone: 'ok', text: t('connectorSelectedNotice') })
              return
            }
            if (ok === null) break
          }
        }
        if (hasChips || typeof actions.insertText !== 'function') {
          writeDraft(appendMcpTokenToDraft(draft, name))
          setConnNotice({ tone: 'ok', text: t('connectorSelectedNotice') })
          return
        }
        const span = typeof actions.captureInsertion === 'function'
          ? actions.captureInsertion()
          : { start: draft.length, end: draft.length, draftRev }
        const before = draft.slice(0, span.start)
        const after = draft.slice(span.end)
        const prefix = before.length > 0 && !/\s$/.test(before) ? ' ' : ''
        const tail = after.length > 0 && /^\s/.test(after) ? '' : ' '
        const insertion = prefix + mcpToken(name) + tail
        if (!actions.insertText(insertion, span)) {
          writeDraft(before + insertion + after)
        }
        setConnNotice({ tone: 'ok', text: t('connectorSelectedNotice') })
      }

      const clearSelectedMcp = () => {
        if (selectedMcpCount === 0) return
        if (nativeBridgeActive) {
          const allSpans = []
          for (const name of selectedMcpNames) {
            for (const span of findMcpTokenSpans(detectText, name)) allSpans.push(span)
          }
          allSpans.sort((a, b) => b.start - a.start)
          let okAll = allSpans.length > 0
          for (const span of allSpans) {
            const caret = freshCaretSpan()
            const ok = runNativeComposerReplace(
              rootCtx, sessionId, { start: span.start, end: span.end, draftRev: caret.draftRev }, '',
            )
            if (ok !== true) {
              okAll = false
              break
            }
          }
          if (okAll) return
        }
        let next = draft
        for (const name of selectedMcpNames) next = removeMcpTokenFromDraft(next, name)
        writeDraft(next)
      }

      const setMcpHidden = (id, hide) => {
        if (typeof id !== 'string' || id === '') return
        const current = Array.isArray(getSkillSettings().hiddenMcp) ? getSkillSettings().hiddenMcp : []
        const next = hide
          ? [...current.filter(value => value !== id), id]
          : current.filter(value => value !== id)
        commitSkillSettings({ hiddenMcp: next })
        setPendingStdio(null)
      }

      const scopeChips = [
        ['all', t('pickerAll')], ['current', t('pickerProject')],
        ['global', t('globalBadge')], ['favorites', t('favorites')],
      ]

      const connectorLabel = (item) => (item.name || item.id)

      const toggleConnector = (item, enabled) => {
        const busyKey = item.id
        if (connBusy !== '') return Promise.resolve()
        const name = connectorLabel(item)
        setConnNotice(null)
        setPendingStdio(null)
        setConnBusy(busyKey)
        return post('/api/local-suite/connector-toggle', { kind: 'server', id: item.id, enabled })
          .then(() => {
            if (!enabled) removeMcpSelection(item.name)
            setConnNotice({ tone: 'ok', text: t(enabled ? 'connectorToggledOn' : 'connectorToggledOff', { name }) })
          })
          .catch((failure) => {
            const message = failure instanceof Error ? failure.message : String(failure)
            setConnNotice({ tone: 'error', text: t('connectorToggleFailed', { error: message }) })
          })
          .finally(() => {
            setConnBusy('')
            setConnReload((value) => value + 1)
          })
      }

      const requestConnectorToggle = (item, enabled) => {
        if (connBusy !== '') return
        if (enabled && item.transport === 'stdio') {
          setConnNotice(null)
          setPendingStdio(item.id)
          return
        }
        void toggleConnector(item, enabled)
      }

      const renderConnectorRow = (item) => {
        const on = item.state === 'on'
        const failed = item.state === 'failed'
        const editable = item.editable === true
        const label = connectorLabel(item)
        const serverName = typeof item.name === 'string' ? item.name.trim() : ''
        const hidden = hiddenMcpSet.has(item.id)
        const selected = serverName !== '' && selectedMcpNames.has(serverName)
        const canSelect = on || selected
        const stateText = failed
          ? `${t('connectorFailed')}${item.error ? ' · ' + item.error : ''}`
          : (on ? t('connectorEnabled') : t('connectorDisabled'))
        const disabledHint = editable ? undefined : t('connectorNotEditable')
        const dragged = mcpDragId === item.id
        const dropAfter = mcpDragId !== '' && mcpDragId !== item.id && mcpDrop && mcpDrop.id === item.id
          ? mcpDrop.after : null
        return h('div', {
          key: item.id,
          className: 'lsk-pick-conn' + (on ? ' is-on' : '') + (failed ? ' is-failed' : '')
            + (hidden ? ' is-hidden' : '') + (selected ? ' is-selected' : '')
            + (dragged ? ' is-dragging' : '')
            + (dropAfter === true ? ' is-drop-after' : dropAfter === false ? ' is-drop-before' : ''),
          'data-connector-kind': 'server', 'data-connector-id': item.id, 'data-connector-state': item.state,
          onDragOver: (event) => overMcp(event, item.id),
          onDragLeave: (event) => leaveMcp(event, item.id),
          onDrop: (event) => dropMcp(event, item.id),
        }, [
          h('div', { key: 'main', className: 'lsk-pick-conn-main', title: disabledHint }, [
            h('button', {
              key: 'move', type: 'button', className: 'lsk-pick-conn-move',
              draggable: true,
              title: t('connectorMoveHint'),
              'aria-label': t('connectorMoveLabel', { name: label }),
              'data-connector-move': item.id,
              onDragStart: (event) => startMcpDrag(event, item.id),
              onDragEnd: endMcpDrag,
              onKeyDown: (event) => {
                if (event?.key !== 'ArrowUp' && event?.key !== 'ArrowDown') return
                if (event.preventDefault) event.preventDefault()
                if (event.stopPropagation) event.stopPropagation()
                moveMcpBy(item.id, event.key === 'ArrowUp' ? -1 : 1)
              },
            }, h('svg', {
              width: 8, height: 14, viewBox: '0 0 8 14', fill: 'currentColor', 'aria-hidden': 'true',
            }, [3, 7, 11].flatMap(y => [
              h('circle', { key: `l${y}`, cx: 2, cy: y, r: 1.05 }),
              h('circle', { key: `r${y}`, cx: 6, cy: y, r: 1.05 }),
            ]))),
            h('button', {
              key: 'pick', type: 'button', role: 'checkbox',
              className: 'lsk-pick-conn-check' + (selected ? ' is-checked' : ''),
              'aria-checked': selected ? 'true' : 'false',
              'aria-label': t(selected ? 'connectorDeselectLabel' : 'connectorSelectLabel', { name: label }),
              title: on || selected ? undefined : t('connectorSelectNeedsOn'),
              disabled: !canSelect || connBusy !== '',
              'data-connector-pick': item.id,
              onClick: (event) => {
                if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                toggleMcp(item)
              },
            }, selected ? '✓' : ''),
            h('span', { key: 'body', className: 'lsk-pick-conn-body' }, [
              h('span', { key: 'name', className: 'lsk-pick-conn-name' }, [
                h('span', { key: 'text' }, label),
                h('span', { key: 'kind', className: 'lsk-pick-badge' },
                  t('connectorBadgeCustom')),
                item.transport
                  ? h('span', { key: 'transport', className: 'lsk-pick-badge' },
                    item.transport === 'streamable-http' ? 'HTTP' : String(item.transport))
                  : null,
                hidden ? h('span', { key: 'hidden', className: 'lsk-pick-badge' }, t('connectorHiddenBadge')) : null,
                selected ? h('span', { key: 'selected', className: 'lsk-pick-badge' }, t('connectorSelectBadge')) : null,
              ]),
              h('span', { key: 'state', className: 'lsk-pick-conn-state' }, stateText),
            ]),
            h('button', {
              key: 'hide', type: 'button', className: 'lsk-pick-conn-hide',
              title: t(hidden ? 'connectorUnhideLabel' : 'connectorHideLabel', { name: label }),
              'aria-label': t(hidden ? 'connectorUnhideLabel' : 'connectorHideLabel', { name: label }),
              'data-connector-hide': item.id,
              onClick: (event) => {
                if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                setMcpHidden(item.id, !hidden)
              },
            }, t(hidden ? 'connectorUnhide' : 'connectorHide')),
            h('button', {
              key: 'switch', type: 'button', role: 'switch',
              className: 'lsk-pick-switch' + (on ? ' is-on' : ''),
              'aria-checked': on ? 'true' : 'false',
              'aria-label': t(on ? 'connectorDisableLabel' : 'connectorEnableLabel', { name: label }),
              title: disabledHint,
              disabled: !editable || connBusy !== '',
              'data-connector-switch': 'server',
              onClick: (event) => {
                if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                requestConnectorToggle(item, !on)
              },
            }, h('span', { key: 'knob', className: 'lsk-pick-switch-knob', 'aria-hidden': 'true' })),
          ]),
          pendingStdio === item.id
            ? h('div', { key: 'confirm', className: 'lsk-pick-conn-confirm' }, [
              h('span', { key: 'ask' }, t('connectorStdioAsk', { name: label })),
              h('div', { key: 'actions', className: 'lsk-pick-conn-actions' }, [
                h('button', {
                  key: 'cancel', type: 'button', className: 'lsk-pick-conn-btn',
                  'data-connector-confirm-cancel': item.id,
                  onClick: () => setPendingStdio(null),
                }, t('cancel')),
                h('button', {
                  key: 'ok', type: 'button', className: 'lsk-pick-conn-btn is-primary',
                  'data-connector-confirm': item.id,
                  onClick: () => { void toggleConnector(item, true) },
                }, t('connectorEnable')),
              ]),
            ])
            : null,
        ])
      }

      const renderConnectionList = () => {
        if (connLoading || (!connectors && !connError)) {
          return h('div', { key: 'loading', className: 'lsk-pick-state' }, t('connectorLoading'))
        }
        if (connError) {
          return h('div', { key: 'error', className: 'lsk-pick-state' },
            connError === '__unavailable__' ? t('connectorUnavailable') : `${t('connectorError')} · ${connError}`)
        }
        if (shownCustomConnectors.length === 0) {
          return h('div', { key: 'empty', className: 'lsk-pick-state' }, t('connectorEmpty'))
        }
        const nodes = []
        if (shownCustomConnectors.length > 0) {
          nodes.push(h('div', { key: 'sec-custom', className: 'lsk-pick-section' },
            `${t('connectorCustom')} · ${shownCustomConnectors.length}`))
          for (const item of shownCustomConnectors) nodes.push(renderConnectorRow(item))
        }
        return nodes
      }

      const pickerTabs = [
        ['skills', t('pickerTabSkills'), selected.length],
        ...(settings.expertMode ? [['experts', t('pickerTabExperts'), activeExpertId ? 1 : 0]] : []),
        ['connections', t('pickerTabConnectors'), selectedMcpCount],
      ]

      return h('span', { className: 'lsk-pick-host', 'data-local-suite-skill-picker': '' }, [
        h('button', {
          key: 'trigger', ref: triggerRef, type: 'button',
          className: 'lsk-pick-trigger' + (selected.length + selectedMcpCount > 0 ? ' is-active' : ''),
          title: t('pickerTitle'), 'aria-label': t('pickerTitle'),
          'aria-haspopup': 'dialog', 'aria-expanded': open ? 'true' : 'false',
          'data-local-suite-skill-picker-trigger': '',
          onMouseDown: (event) => event.preventDefault(),
          onClick: (event) => {
            setOpen((value) => !value)
          },
        }, [
          h(ComposerSkillIcon, { key: 'icon' }),
          selected.length + selectedMcpCount > 0
            ? h('span', { key: 'count', className: 'lsk-pick-count' }, selected.length + selectedMcpCount)
            : null,
        ]),
        open && typeof createPortal === 'function'
          ? createPortal(h('div', {
            ref: popoverRef, role: 'dialog', 'aria-label': t('pickerTitle'),
            className: 'lsk-pick-panel', 'data-local-suite-skill-picker': 'panel',
            'data-anchor': 'composer',
            style: {
              left: panelPos ? panelPos.left : 8,
              top: panelPos ? panelPos.top : 8,
              width: panelPos ? panelPos.width : 344,
              maxHeight: panelPos ? `${panelPos.maxHeight}px` : undefined,
              visibility: panelPos ? 'visible' : 'hidden',
            },
          }, [
            h('div', { key: 'head', className: 'lsk-pick-head' }, [
              h('span', { key: 'title', className: 'lsk-pick-title' }, t('pickerTitle')),
              h('div', { key: 'actions', className: 'lsk-pick-head-actions' }, [
                h('button', {
                  key: 'refresh', type: 'button', className: 'lsk-pick-mini',
                  title: t('pickerRefresh'), 'aria-label': t('pickerRefresh'),
                  onClick: () => {
                    if (tab === 'skills' || tab === 'experts') setReload((value) => value + 1)
                    else setConnReload((value) => value + 1)
                  },
                }, '↻'),
                tab === 'skills' && selected.length > 0
                  ? h('button', { key: 'clear', type: 'button', className: 'lsk-pick-mini', onClick: clearSelected }, t('pickerClear'))
                  : null,
                tab === 'experts' && activeExpertId
                  ? h('button', {
                    key: 'clear-expert', type: 'button', className: 'lsk-pick-mini',
                    onClick: () => applyExpert(expertById.get(activeExpertId)),
                  }, t('pickerClear')) : null,
                tab === 'connections' && selectedMcpCount > 0
                  ? h('button', { key: 'clear-mcp', type: 'button', className: 'lsk-pick-mini', onClick: clearSelectedMcp }, t('pickerClear'))
                  : null,
                h('button', {
                  key: 'close', type: 'button', className: 'lsk-pick-mini',
                  'aria-label': t('close'), onClick: () => setOpen(false),
                }, '×'),
              ]),
            ]),
            h('div', { key: 'tabs', className: 'lsk-pick-tabs', role: 'tablist', 'aria-label': t('pickerTitle') }, [
              ...pickerTabs.map(([value, label, count]) => h('button', {
                key: value, type: 'button', role: 'tab',
                'aria-selected': tab === value ? 'true' : 'false',
                className: 'lsk-pick-tab' + (tab === value ? ' is-active' : ''),
                'data-picker-tab': value,
                onClick: () => { setPendingStdio(null); setTab(value) },
              }, [
                h('span', { key: 'label' }, label),
                count > 0 ? h('span', { key: 'count', className: 'lsk-pick-tab-count' }, count) : null,
              ])),
            ]),
            h('div', { key: 'search', className: 'lsk-pick-search' }, [
              h(SearchIcon, { key: 'icon' }),
              h('input', {
                key: 'input', type: 'search',
                value: tab === 'skills' ? query : tab === 'experts' ? expertQuery : connQuery,
                placeholder: tab === 'skills' ? t('pickerSearch')
                  : tab === 'experts' ? t('expertSearch') : t('connectorSearch'),
                'aria-label': tab === 'skills' ? t('pickerSearch')
                  : tab === 'experts' ? t('expertSearch') : t('connectorSearch'),
                onChange: (event) => {
                  if (tab === 'skills') setQuery(event.target.value)
                  else if (tab === 'experts') setExpertQuery(event.target.value)
                  else setConnQuery(event.target.value)
                },
              }),
            ]),
            ...(tab === 'experts'
              ? [
                h('div', { key: 'experts', className: 'lsk-pick-list', 'data-expert-list': '' },
                  loading
                    ? h('div', { key: 'loading', className: 'lsk-pick-state' }, t('pickerLoading'))
                    : error
                      ? h('div', { key: 'error', className: 'lsk-pick-state' }, t('pickerError') + ' · ' + error)
                      : visibleExperts.length === 0
                        ? h('div', { key: 'empty', className: 'lsk-pick-state' }, t('empty'))
                        : visibleExperts.map((expert) => {
                          const active = activeExpertId === expert.id
                          return h('button', {
                            key: expert.id, type: 'button', role: 'checkbox',
                            'aria-checked': active ? 'true' : 'false',
                            className: 'lsk-pick-row lsk-pick-expert' + (active ? ' is-active' : ''),
                            'data-expert-id': expert.id,
                            onClick: () => applyExpert(expert),
                          }, [
                            h('span', { key: 'check', className: 'lsk-pick-check', 'aria-hidden': 'true' }, active ? '✓' : ''),
                            h('span', { key: 'body', className: 'lsk-pick-body' }, [
                              h('span', { key: 'name', className: 'lsk-pick-expert-name' }, expert.name),
                              h('span', { key: 'badges', className: 'lsk-pick-badges' }, [
                                h('span', { key: 'count', className: 'lsk-pick-badge' },
                                  t('expertSkillCount', { count: expert.skills.length })),
                              ]),
                              expert.description
                                ? h('span', { key: 'desc', className: 'lsk-pick-expert-desc', title: expert.description }, expert.description)
                                : null,
                              h('span', { key: 'skills', className: 'lsk-pick-expert-skills' },
                                expert.skills.map(skill => skill.name).join(' · ')),
                            ]),
                          ])
                        })),
                h('div', { key: 'foot', className: 'lsk-pick-foot' }, [
                  h('span', { key: 'hint' }, t('expertHint')),
                  h('button', {
                    key: 'done', type: 'button', className: 'lsk-pick-done',
                    onClick: () => setOpen(false),
                  }, t('pickerDone')),
                ]),
              ]
              : tab === 'skills'
              ? [
                h('div', { key: 'scopes', className: 'lsk-pick-chips' },
                  scopeChips.map(([value, label]) => h('button', {
                    key: value, type: 'button',
                    className: 'lsk-pick-chip' + (scope === value ? ' is-active' : ''),
                    'aria-pressed': scope === value ? 'true' : 'false',
                    onClick: () => setScope(value),
                  }, label))),
                h('div', { key: 'list', className: 'lsk-pick-list' },
                  loading
                    ? h('div', { key: 'loading', className: 'lsk-pick-state' }, t('pickerLoading'))
                    : error
                      ? h('div', { key: 'error', className: 'lsk-pick-state' }, t('pickerError') + ' · ' + error)
                      : visible.length === 0
                        ? h('div', { key: 'empty', className: 'lsk-pick-state' }, t('pickerEmpty'))
                        : visible.map((skill) => {
                          const active = selectedSet.has(skill.name)
                          const meta = skillMeta(settings, skill)
                          return h('button', {
                            key: skill.name, type: 'button', role: 'checkbox',
                            'aria-checked': active ? 'true' : 'false',
                            className: 'lsk-pick-row' + (active ? ' is-active' : ''),
                            'data-skill-name': skill.name,
                            onClick: () => toggle(skill.name),
                          }, [
                            h('span', { key: 'check', className: 'lsk-pick-check', 'aria-hidden': 'true' }, active ? '✓' : ''),
                            h('span', { key: 'body', className: 'lsk-pick-body' }, [
                              h('span', { key: 'name', className: 'lsk-pick-name' }, skill.name),
                              h('span', { key: 'badges', className: 'lsk-pick-badges' }, [
                                skill.current
                                  ? h('span', { key: 'cur', className: 'lsk-pick-badge is-cur' }, t('currentBadge'))
                                  : skill.scope === 'project'
                                    ? h('span', { key: 'proj', className: 'lsk-pick-badge' }, t('projectBadge'))
                                    : h('span', { key: 'glob', className: 'lsk-pick-badge' }, t('globalBadge')),
                                meta.favorite ? h('span', { key: 'fav', className: 'lsk-pick-badge is-fav' }, '★') : null,
                                !skill.modelInvocable
                                  ? h('span', { key: 'uonly', className: 'lsk-pick-badge' }, t('userOnlyBadge'))
                                  : null,
                              ]),
                              skill.description
                                ? h('span', { key: 'desc', className: 'lsk-pick-desc', title: skill.description }, skill.description)
                                : null,
                            ]),
                          ])
                        })),
                h('div', { key: 'foot', className: 'lsk-pick-foot' }, [
                  h('span', { key: 'hint' }, t('pickerHint')),
                  h('button', {
                    key: 'done', type: 'button', className: 'lsk-pick-done',
                    onClick: () => setOpen(false),
                  }, t('pickerDone')),
                ]),
              ]
              : [
                connNotice
                  ? h('div', {
                    key: 'notice',
                    className: 'lsk-pick-notice' + (connNotice.tone === 'error' ? ' is-error' : ''),
                    role: connNotice.tone === 'error' ? 'alert' : 'status',
                  }, connNotice.text)
                  : null,
                hiddenConnectorCount > 0 || showHidden
                  ? h('div', { key: 'hidden-tools', className: 'lsk-pick-chips' }, [
                    h('button', {
                      key: 'toggle-hidden', type: 'button',
                      className: 'lsk-pick-chip' + (showHidden ? ' is-active' : ''),
                      'aria-pressed': showHidden ? 'true' : 'false',
                      'data-connector-hidden-toggle': showHidden ? 'hide' : 'show',
                      onClick: () => setShowHidden(value => !value),
                    }, t(showHidden ? 'connectorCollapseHidden' : 'connectorShowHidden', { count: hiddenConnectorCount })),
                  ])
                  : null,
                h('div', { key: 'list', className: 'lsk-pick-list', 'data-connector-list': '' },
                  renderConnectionList()),
                h('div', { key: 'foot', className: 'lsk-pick-foot' }, [
                  h('span', { key: 'hint' }, t('connectorHint')),
                  h('button', {
                    key: 'done', type: 'button', className: 'lsk-pick-done',
                    onClick: () => setOpen(false),
                  }, t('pickerDone')),
                ]),
              ]),
          ]), document.body)
          : null,
      ])
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight'],
      apply(ctx) {
        ctx.effect(() => {
          const disposers = []
          try {
            disposers.push(ctx.locale.register(NS, dictionaries))
          } catch (error) {
            if (!/already has locale/.test(String(error))) throw error
          }
          return () => { for (const dispose of disposers) dispose() }
        }, 'skills: dictionaries')
        ctx.effect(() => {
          const style = document.createElement('style')
          style.id = SKILLS_STYLE_ID
          style.textContent = SKILLS_CSS
          document.head.appendChild(style)
          return () => { style.remove() }
        }, 'skills: styles')
        const t = ctx.locale.bind(NS)
        const render = () => h(SkillsTabBoundary, { t }, h(SkillsTab, { t, ctx }))

        let disposeTab = null
        const syncTab = () => {
          const enabled = getSkillSettings().tabEnabled
          if (enabled && disposeTab === null) {
            disposeTab = ctx.slots.inject('plugins.tab', () => ctx.slots.register(
              { name: 'plugins.tab', id: 'local-suite-skills', order: 2, label: () => t('tab'), locale: NS },
              render,
            ))
          } else if (!enabled && disposeTab !== null) {
            const dispose = disposeTab
            disposeTab = null
            dispose()
          }
        }
        ctx.effect(() => {
          syncTab()
          const unsubscribe = subscribeSkillSettings(syncTab)
          return () => {
            unsubscribe()
            if (disposeTab !== null) disposeTab()
          }
        }, 'skills: plugins tab')

        let disposeComposer = null
        const syncComposer = () => {
          const enabled = getSkillSettings().composerEnabled
          if (enabled && disposeComposer === null) {
            disposeComposer = ctx.slots.inject('conversation.input.right', () => ctx.slots.register(
              { name: 'conversation.input.right', id: 'local-suite-composer-skills', order: 60, label: () => t('pickerTitle') },
              (props) => h(ComposerSkillPicker, { ...props, t, rootCtx: ctx }),
            ))
          } else if (!enabled && disposeComposer !== null) {
            const dispose = disposeComposer
            disposeComposer = null
            dispose()
          }
        }
        ctx.effect(() => {
          syncComposer()
          const unsubscribe = subscribeSkillSettings(syncComposer)
          return () => {
            unsubscribe()
            if (disposeComposer !== null) disposeComposer()
          }
        }, 'skills: composer picker')

        if (suite && typeof suite.registerSettingsTab === 'function') {
          const disposeSettingsTab = suite.registerSettingsTab({
            id: 'skills',
            order: 30,
            label: () => t('settingsNav'),
            render: (props) => h(SkillSettings, { ...props, t }),
          })
          ctx.effect(() => disposeSettingsTab, 'skills: settings tab')
        }
      },
    }
    }

    return {
      inject: [],
      expertGroups: EXPERT_GROUPS_API,
      apply(ctx) {
        const mountGated = (id, make, key) => {
          let fork
          const sync = () => {
            if (getSuiteSwitch(key)) {
              if (fork === undefined) {
                try { fork = ctx.plugin(make(require, suite)) }
                catch (error) { console.error('[dsh-local-suite] feature failed: ' + id, error) }
              }
            } else if (fork !== undefined) {
              const old = fork
              fork = undefined
              Promise.resolve(old).then((instance) => { try { instance?.dispose?.() } catch {} }).catch(() => {})
            }
          }
          sync()
          ctx.effect(() => subscribeSuiteSwitches(sync), 'dsh-local-suite-skills:gate:' + id)
        }
        const mount = (id, make) => {
          try { ctx.plugin(make(require, suite)) }
          catch (error) { console.error('[dsh-local-suite] feature failed: ' + id, error) }
        }
        mountGated('skills-manager', make_skills, 'skills')
      },
    }
  },
})
