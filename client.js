window.__ModuleLoader__.load({
  id: 'dsh-session-workspace-move',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useState } = React

    const NS = 'session-workspace-move'

    function readCommandValue(value) {
      if (value === undefined || value === null) return ''
      if (typeof value === 'string') return value
      if (typeof value.text === 'string') return value.text
      if (value.result && typeof value.result.text === 'string') return value.result.text
      return JSON.stringify(value)
    }

    function parseCommandValue(value) {
      const text = readCommandValue(value)
      const start = text.indexOf('{')
      const bracket = text.indexOf('[')
      const at = start < 0 ? bracket : bracket < 0 ? start : Math.min(start, bracket)
      if (at < 0) throw new Error(text || '命令没有返回内容')
      return JSON.parse(text.slice(at))
    }

    function sectionStyle() {
      return {
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        maxWidth: 720,
      }
    }

    function rowStyle() {
      return { display: 'flex', flexDirection: 'column', gap: 6 }
    }

    function labelStyle() {
      return { fontSize: 13, fontWeight: 600, opacity: 0.9 }
    }

    function inputStyle() {
      return {
        width: '100%',
        boxSizing: 'border-box',
        padding: '8px 10px',
        borderRadius: 8,
        border: '1px solid var(--dsw-alias-border, rgba(128,128,128,.35))',
        background: 'var(--dsw-alias-surface, transparent)',
        color: 'var(--dsw-alias-text, inherit)',
        font: 'inherit',
      }
    }

    function buttonStyle(primary) {
      return {
        padding: '8px 14px',
        borderRadius: 8,
        border: primary
          ? '1px solid var(--dsw-alias-accent, #3b82f6)'
          : '1px solid var(--dsw-alias-border, rgba(128,128,128,.35))',
        background: primary ? 'var(--dsw-alias-accent, #3b82f6)' : 'transparent',
        color: primary ? 'var(--dsw-alias-on-accent, #fff)' : 'inherit',
        cursor: 'pointer',
        font: 'inherit',
      }
    }

    function messageStyle(kind) {
      return {
        fontSize: 12,
        lineHeight: 1.5,
        padding: '8px 10px',
        borderRadius: 8,
        background: kind === 'error'
          ? 'var(--dsw-alias-danger-surface, rgba(200,60,60,.12))'
          : 'var(--dsw-alias-surface-subtle, rgba(128,128,128,.08))',
        color: kind === 'error'
          ? 'var(--dsw-alias-danger, #d93025)'
          : 'var(--dsw-alias-text-muted, inherit)',
        wordBreak: 'break-word',
      }
    }

    function MoveSection(props) {
      const t = props.t
      const ctx = props.ctx
      const sessionState = props.useSessions
        ? props.useSessions((state) => ({
          ids: state.ids,
          byId: state.byId,
        }))
        : null
      const availableSessionIds = sessionState?.ids ?? []
      const executor = props.sessionId || availableSessionIds[0]

      const [sessionId, setSessionId] = useState('')
      const [target, setTarget] = useState('')
      const [groupName, setGroupName] = useState('')
      const [data, setData] = useState(null)
      const [message, setMessage] = useState({ kind: 'info', text: '' })
      const [busy, setBusy] = useState(false)

      const targets = useMemo(() => {
        const rows = data?.workspaces ?? []
        return rows.map((workspace) => ({
          value: workspace.id,
          label: `${workspace.title}${workspace.virtual ? ' · 虚拟分组' : ''}`,
        }))
      }, [data])

      async function run(line) {
        if (!executor) throw new Error(t('noSession'))
        const result = await ctx.remote.commands.execute(executor, line, [])
        if (!result.ok) throw new Error(`${result.error?.message ?? t('fail')} (${result.error?.code ?? ''})`)
        return parseCommandValue(result.value)
      }

      async function refresh() {
        setBusy(true)
        setMessage({ kind: 'info', text: '' })
        try {
          const next = await run('/session-move list')
          setData(next)
          setMessage({ kind: 'info', text: `${t('loaded')}：${next.workspaces?.length ?? 0} / ${next.sessions?.length ?? 0}` })
        } catch (error) {
          setMessage({ kind: 'error', text: error instanceof Error ? error.message : String(error) })
        } finally {
          setBusy(false)
        }
      }

      useEffect(() => {
        if (executor) void refresh()
      }, [executor])

      async function createGroup() {
        if (!groupName.trim()) {
          setMessage({ kind: 'error', text: t('groupRequired') })
          return
        }
        setBusy(true)
        try {
          const payload = JSON.stringify({ action: 'group', name: groupName.trim() })
          const result = await run(`/session-move ${payload}`)
          setTarget(result.workspace?.id ?? target)
          setGroupName('')
          await refresh()
          setMessage({ kind: 'info', text: `${t('groupCreated')}：${result.workspace?.title ?? ''}` })
        } catch (error) {
          setMessage({ kind: 'error', text: error instanceof Error ? error.message : String(error) })
        } finally {
          setBusy(false)
        }
      }

      async function move() {
        if (!sessionId.trim() || !target) {
          setMessage({ kind: 'error', text: t('moveRequired') })
          return
        }
        setBusy(true)
        setMessage({ kind: 'info', text: '' })
        try {
          const payload = JSON.stringify({
            action: 'move',
            sessionId: sessionId.trim(),
            target,
            createGroup: false,
          })
          const result = await run(`/session-move ${payload}`)
          setMessage({
            kind: 'info',
            text: result.changed === false
              ? t('alreadyThere')
              : `${t('moved')}：${result.from} → ${result.to}`,
          })
          await refresh()
        } catch (error) {
          setMessage({ kind: 'error', text: error instanceof Error ? error.message : String(error) })
        } finally {
          setBusy(false)
        }
      }

      return h('div', { style: sectionStyle() }, [
        h('div', { key: 'desc', style: messageStyle('info') }, t('desc')),
        h('div', { key: 'row1', style: rowStyle() }, [
          h('label', { key: 'l1', style: labelStyle() }, t('sessionId')),
          h('input', {
            key: 'i1',
            style: inputStyle(),
            value: sessionId,
            placeholder: t('sessionPlaceholder'),
            'aria-label': t('sessionId'),
            onChange: (event) => setSessionId(event.currentTarget.value),
          }),
        ]),
        h('div', { key: 'row2', style: rowStyle() }, [
          h('label', { key: 'l2', style: labelStyle() }, t('target')),
          h('select', {
            key: 'i2',
            style: inputStyle(),
            value: target,
            'aria-label': t('target'),
            onChange: (event) => setTarget(event.currentTarget.value),
          }, [
            h('option', { key: 'empty', value: '' }, t('choose')),
            ...targets.map((item) => h('option', { key: item.value, value: item.value }, item.label)),
          ]),
        ]),
        h('div', { key: 'row3', style: rowStyle() }, [
          h('label', { key: 'l3', style: labelStyle() }, t('group')),
          h('input', {
            key: 'i3',
            style: inputStyle(),
            value: groupName,
            placeholder: t('groupPlaceholder'),
            'aria-label': t('group'),
            onChange: (event) => setGroupName(event.currentTarget.value),
          }),
        ]),
        h('div', { key: 'actions', style: { display: 'flex', gap: 8, flexWrap: 'wrap' } }, [
          h('button', {
            key: 'refresh', type: 'button', style: buttonStyle(false),
            disabled: busy, onClick: () => void refresh(),
          }, t('refresh')),
          h('button', {
            key: 'group', type: 'button', style: buttonStyle(false),
            disabled: busy, onClick: () => void createGroup(),
          }, t('createGroup')),
          h('button', {
            key: 'move', type: 'button', style: buttonStyle(true),
            disabled: busy, onClick: () => void move(),
            'data-genui-primary-action': 'true',
          }, busy ? t('busy') : t('move')),
        ]),
        message.text ? h('div', { key: 'msg', style: messageStyle(message.kind) }, message.text) : null,
        data ? h('details', { key: 'detail', style: { fontSize: 12, opacity: 0.85 } }, [
          h('summary', { key: 'sum' }, `${t('sessions')}：${data.total ?? data.sessions?.length ?? 0}`),
          h('div', { key: 'list', style: { marginTop: 6, maxHeight: 220, overflow: 'auto' } },
            (data.sessions ?? []).map((session) => h('div', {
              key: session.id,
              style: { padding: '3px 0', cursor: 'pointer' },
              title: session.location ?? '',
              onClick: () => setSessionId(session.id),
            }, `${session.id.slice(0, 8)} · ${session.cwd ?? t('noCwd')}${session.live ? ` · ${t('live')}` : ''}`))),
        ]) : null,
      ])
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.commands', 'uiSession'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          zh: {
            nav: '跨工作区移动会话',
            desc: '把冷会话移到另一个工作区或虚拟分组：改写持久化表头、迁移日志目录并更新工作区归属。运行中的会话不支持移动。',
            sessionId: '会话 ID',
            sessionPlaceholder: '从侧栏复制 Session ID，或从下方列表选择',
            target: '目标工作区 / 虚拟分组',
            choose: '请选择…',
            group: '新建虚拟分组',
            groupPlaceholder: '例如：DSH 插件工作区 / 工具脚本',
            createGroup: '创建分组',
            refresh: '刷新列表',
            move: '移动会话',
            busy: '处理中…',
            loaded: '已载入工作区 / 会话',
            sessions: '会话列表',
            noCwd: '无工作目录',
            live: '运行中',
            noSession: '请先打开一个会话，命令需要它作为执行入口。',
            groupRequired: '请先填写虚拟分组名称。',
            moveRequired: '请选择会话和目标工作区。',
            groupCreated: '虚拟分组已创建',
            moved: '会话已移动',
            alreadyThere: '会话已经在该工作区',
            fail: '操作失败',
          },
          en: {
            nav: 'Move session across workspaces',
            desc: 'Move a cold session into another workspace or virtual group: rewrite the durable header, relocate the log directory, and update membership. Running sessions are refused.',
            sessionId: 'Session ID',
            sessionPlaceholder: 'Copy a Session ID from the sidebar, or pick one below',
            target: 'Target workspace / group',
            choose: 'Choose…',
            group: 'New virtual group',
            groupPlaceholder: 'e.g. Plugin work / tooling',
            createGroup: 'Create group',
            refresh: 'Refresh',
            move: 'Move session',
            busy: 'Working…',
            loaded: 'Loaded workspaces / sessions',
            sessions: 'Sessions',
            noCwd: 'no cwd',
            live: 'running',
            noSession: 'Open a session first; the command needs one as its entry point.',
            groupRequired: 'Enter a virtual group name first.',
            moveRequired: 'Choose a session and a target workspace.',
            groupCreated: 'Virtual group created',
            moved: 'Session moved',
            alreadyThere: 'The session is already in that workspace',
            fail: 'Operation failed',
          },
        }), 'session-move: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'session-workspace-move',
          order: 88,
          label: () => t('nav'),
          locale: NS,
        }, (props) => h(MoveSection, { ...props, t, ctx })))
      },
    }
  },
})
