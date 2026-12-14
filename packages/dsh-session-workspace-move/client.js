window.__ModuleLoader__.load({
  id: 'dsh-session-workspace-move',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useRef, useState, useSyncExternalStore } = React

    const NS = 'session-workspace-move'
    const MOVE_MIME = 'application/x-dsh-session-move'

    let overlayState = { hover: null, confirm: null, toast: null }
    const overlayListeners = new Set()
    function subscribeOverlay(listener) {
      overlayListeners.add(listener)
      return () => overlayListeners.delete(listener)
    }
    function getOverlay() { return overlayState }
    function publishOverlay(patch) {
      overlayState = { ...overlayState, ...patch }
      for (const listener of overlayListeners) listener()
    }

    let activeDrag = null

    function remoteCommands(ctx) {
      const attempts = [
        () => ctx.get('remote.commands'),
        () => ctx.get('remote')?.commands,
        () => ctx.remote?.commands,
      ]
      for (const attempt of attempts) {
        try {
          const candidate = attempt()
          if (candidate !== undefined && candidate !== null) return candidate
        } catch {}
      }
      throw new Error('命令通道不可用：remote.commands 尚未就绪')
    }

    function executeCommand(ctx, sessionId, line) {
      if (!sessionId) throw new Error('缺少执行会话')
      return remoteCommands(ctx).execute(sessionId, line, []).then((result) => {
        if (!result.ok) throw new Error(`${result.error?.message ?? '命令失败'} (${result.error?.code ?? ''})`)
        return parseCommandValue(result.value)
      })
    }

    async function refreshMovedSession(ctx, sessionId) {
      try {
        if (typeof ctx?.sessions?.refreshProjections === 'function') {
          await ctx.sessions.refreshProjections(sessionId)
        }
      } catch {
        // A projection refresh is best-effort; the durable move already succeeded.
      }
    }

    function workspaceTargetAt(clientX, clientY) {
      const element = document.elementFromPoint(clientX, clientY)
      const row = element?.closest?.('[data-row-key^="workspace:"]')
      if (!row) return null
      const key = row.getAttribute('data-row-key').slice('workspace:'.length)
      const rect = row.getBoundingClientRect()
      const label = row.textContent?.trim().replace(/\s+/g, ' ').slice(0, 80) || key
      return {
        key,
        ungrouped: key === '',
        title: label,
        rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
      }
    }

    function endDrag() {
      if (activeDrag === null) return
      document.removeEventListener('dragover', activeDrag.onDragOver)
      document.removeEventListener('drop', activeDrag.onDrop)
      document.removeEventListener('dragend', activeDrag.onDragEnd)
      activeDrag = null
      publishOverlay({ hover: null })
    }

    async function loadWorkspaceTitle(drag) {
      try {
        const data = await executeCommand(drag.ctx, drag.executorId, '/session-move list')
        const workspace = (data?.workspaces ?? []).find((item) => String(item.id) === drag.targetKey)
        const current = getOverlay().confirm
        if (workspace !== undefined && current !== null && current.sessionId === drag.sessionId) {
          publishOverlay({ confirm: { ...current, targetTitle: workspace.title } })
        }
      } catch {
        // The key remains a readable fallback title.
      }
    }

    function beginDrag(sessionId, ctx, t, executorId) {
      endDrag()
      const drag = { sessionId, ctx, t, executorId, targetKey: null, onDragOver: null, onDrop: null, onDragEnd: null }
      drag.onDragOver = (event) => {
        if (activeDrag !== drag) return
        const target = workspaceTargetAt(event.clientX, event.clientY)
        if (target === null) {
          publishOverlay({ hover: null })
          return
        }
        event.preventDefault()
        if (event.dataTransfer !== null) event.dataTransfer.dropEffect = 'move'
        publishOverlay({ hover: target })
      }
      drag.onDrop = (event) => {
        if (activeDrag !== drag) return
        const target = workspaceTargetAt(event.clientX, event.clientY)
        if (target === null) return
        event.preventDefault()
        if (target.ungrouped) {
          publishOverlay({ hover: null, toast: { kind: 'error', text: t('ungroupedRefused') } })
          endDrag()
          return
        }
        drag.targetKey = target.key
        publishOverlay({
          hover: null,
          confirm: {
            sessionId,
            executorId,
            targetKey: target.key,
            targetTitle: target.title,
            ctx,
            t,
            busy: false,
          },
        })
        void loadWorkspaceTitle(drag)
        endDrag()
      }
      drag.onDragEnd = () => { endDrag() }
      activeDrag = drag
      document.addEventListener('dragover', drag.onDragOver)
      document.addEventListener('drop', drag.onDrop)
      document.addEventListener('dragend', drag.onDragEnd)
    }

    async function confirmMove() {
      const request = getOverlay().confirm
      if (request === null || request.busy) return
      publishOverlay({ confirm: { ...request, busy: true } })
      try {
        const payload = JSON.stringify({
          action: 'move',
          sessionId: request.sessionId,
          target: request.targetKey,
        })
        const result = await executeCommand(request.ctx, request.executorId, `/session-move ${payload}`)
        await refreshMovedSession(request.ctx, request.sessionId)
        publishOverlay({
          confirm: null,
          toast: {
            kind: 'ok',
            text: result.changed === false
              ? request.t('alreadyThere')
              : `${request.t('moved')}：${request.targetTitle}`,
          },
        })
      } catch (error) {
        publishOverlay({
          confirm: null,
          toast: { kind: 'error', text: error instanceof Error ? error.message : String(error) },
        })
      }
    }

    function DragHandle(props) {
      const { sessionId, t, ctx } = props
      const sessionState = typeof props.useSessions === 'function'
        ? props.useSessions((state) => state)
        : null
      const liveIds = sessionState?.ids ?? []
      const byId = sessionState?.byId ?? {}
      const executorId = liveIds.find((id) => (byId[id]?.retainedBy?.mainView ?? 0) > 0)
        ?? liveIds[0]
        ?? sessionId
      const row = byId[sessionId]
      const isLive = row?.running === true || (row?.retainedBy?.mainView ?? 0) > 0
      useEffect(() => () => endDrag(), [])
      if (isLive) return null
      return h('button', {
        type: 'button',
        draggable: true,
        tabIndex: -1,
        title: t('dragHint'),
        'aria-label': t('dragHint'),
        style: {
          border: '1px solid var(--dsw-alias-border-l2)',
          borderRadius: 'var(--dsw-radius-xs)',
          background: 'transparent',
          color: 'var(--dsw-alias-label-secondary)',
          cursor: 'grab',
          font: 'inherit',
          lineHeight: 1,
          padding: '2px 5px',
        },
        onClick: (event) => event.stopPropagation(),
        onDragStart: (event) => {
          event.stopPropagation()
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData(MOVE_MIME, sessionId)
          event.dataTransfer.setData('text/plain', sessionId)
          beginDrag(sessionId, ctx, t, executorId)
        },
        onDragEnd: (event) => {
          event.stopPropagation()
          endDrag()
        },
      }, '⠿')
    }

    function ConfirmOverlay(props) {
      const { t } = props
      const state = useSyncExternalStore(subscribeOverlay, getOverlay)
      useEffect(() => {
        if (state.toast === null) return undefined
        const timer = setTimeout(() => publishOverlay({ toast: null }), 4200)
        return () => clearTimeout(timer)
      }, [state.toast])
      const hover = state.hover
      const confirm = state.confirm
      const toast = state.toast
      const confirmOpen = confirm !== null
      const dialogRef = useRef(null)
      useEffect(() => {
        if (!confirmOpen) return undefined
        const previous = document.activeElement
        dialogRef.current?.focus()
        return () => { if (previous instanceof HTMLElement) previous.focus() }
      }, [confirmOpen])
      return h(React.Fragment, null, [
        hover ? h('div', {
          key: 'hover',
          'aria-hidden': 'true',
          style: {
            position: 'fixed',
            top: hover.rect.top,
            left: hover.rect.left,
            width: hover.rect.width,
            height: hover.rect.height,
            zIndex: 2147483000,
            boxSizing: 'border-box',
            border: '2px solid var(--dsw-alias-brand-primary)',
            borderRadius: 'var(--dsw-radius-sm)',
            background: 'color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent)',
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            padding: '0 10px',
          },
        }, h('span', {
          style: {
            fontSize: 11,
            color: 'var(--dsw-alias-brand-primary)',
            background: 'var(--dsw-alias-bg-overlay)',
            borderRadius: 'var(--dsw-radius-xs)',
            padding: '2px 6px',
          },
        }, t('dropTarget'))) : null,
        confirm ? h('div', {
          key: 'backdrop',
          style: {
            position: 'fixed', inset: 0, zIndex: 2147483001,
            background: 'var(--dsw-alias-bg-mask-1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          },
          onClick: () => { if (!confirm.busy) publishOverlay({ confirm: null }) },
        }, h('div', {
          ref: dialogRef,
          tabIndex: -1,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': t('confirmTitle'),
          onKeyDown: (event) => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              if (!confirm.busy) publishOverlay({ confirm: null })
              return
            }
            if (event.key !== 'Tab') return
            const focusables = [...(event.currentTarget.querySelectorAll('button:not([disabled])') ?? [])]
            if (focusables.length === 0) {
              event.preventDefault()
              event.currentTarget.focus()
              return
            }
            const first = focusables[0]
            const last = focusables[focusables.length - 1]
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault()
              last.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault()
              first.focus()
            }
          },
          style: {
            width: 'min(420px, calc(100vw - 32px))',
            boxSizing: 'border-box',
            padding: 18,
            borderRadius: 'var(--dsw-radius-lg)',
            border: '1px solid var(--dsw-alias-border-l2)',
            background: 'var(--dsw-alias-bg-overlay)',
            color: 'var(--dsw-alias-label-primary)',
            boxShadow: 'var(--dsw-elevation-prominent)',
          },
          onClick: (event) => event.stopPropagation(),
        }, [
          h('div', { key: 'title', style: { fontSize: 15, fontWeight: 600, marginBottom: 10 } }, t('confirmTitle')),
          h('div', { key: 'body', style: { fontSize: 13, lineHeight: 1.6, overflowWrap: 'anywhere' } },
            t('confirmBody', { id: confirm.sessionId, target: confirm.targetTitle })),
          h('div', { key: 'actions', style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 } }, [
            h('button', {
              key: 'cancel', type: 'button',
              disabled: confirm.busy,
              style: buttonStyle(false),
              onClick: () => publishOverlay({ confirm: null }),
            }, t('cancel')),
            h('button', {
              key: 'ok', type: 'button',
              disabled: confirm.busy,
              style: buttonStyle(true),
              onClick: () => void confirmMove(),
            }, confirm.busy ? t('busy') : t('confirm')),
          ]),
        ])) : null,
        toast ? h('div', {
          key: 'toast',
          role: 'status',
          style: {
            ...messageStyle(toast.kind),
            position: 'fixed',
            left: '50%',
            bottom: 24,
            transform: 'translateX(-50%)',
            zIndex: 2147483002,
            maxWidth: 'min(520px, calc(100vw - 32px))',
            boxShadow: 'var(--dsw-elevation-soft)',
          },
        }, toast.text) : null,
      ])
    }

    function readCommandValue(value) {
      if (value === undefined || value === null) return ''
      if (typeof value === 'string') return value
      if (typeof value.text === 'string') return value.text
      return JSON.stringify(value)
    }

    /** Unwrap /session-move's JSON payload, including the command result envelope. */
    function parseCommandValue(value) {
      const text = readCommandValue(value)
      let outer
      try {
        outer = JSON.parse(text)
      } catch {
        outer = undefined
      }
      const payload = outer?.result ?? outer
      if (payload?.kind === 'error') throw new Error(payload.text || '命令失败')
      const bodyText = typeof payload?.text === 'string' ? payload.text : text
      try {
        return JSON.parse(bodyText)
      } catch {
        return bodyText
      }
    }

    function sectionStyle() {
      return { display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 720 }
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
        borderRadius: 'var(--dsw-radius-sm)',
        border: '1px solid var(--dsw-alias-border-l2)',
        background: 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-primary)',
        caretColor: 'var(--dsw-alias-label-primary)',
        colorScheme: 'light dark',
        font: 'inherit',
      }
    }

    function SelectField({ value, onChange, options, ariaLabel }) {
      const [open, setOpen] = useState(false)
      const rootRef = useRef(null)
      const selected = options.find((item) => item.value === value)

      useEffect(() => {
        if (!open) return undefined
        function onPointerDown(event) {
          if (!rootRef.current?.contains(event.target)) setOpen(false)
        }
        function onKeyDown(event) {
          if (event.key === 'Escape') {
            event.stopPropagation()
            setOpen(false)
            rootRef.current?.querySelector('button[role="combobox"]')?.focus()
          }
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open])

      const controlStyle = {
        ...inputStyle(),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        textAlign: 'left',
        cursor: 'pointer',
      }
      const popupStyle = {
        position: 'absolute',
        top: 'calc(100% + 4px)',
        left: 0,
        right: 0,
        zIndex: 30,
        boxSizing: 'border-box',
        maxHeight: 240,
        overflowY: 'auto',
        padding: 4,
        borderRadius: 'var(--dsw-radius-sm)',
        border: '1px solid var(--dsw-alias-border-l2)',
        background: 'var(--dsw-alias-bg-overlay)',
        color: 'var(--dsw-alias-label-primary)',
        boxShadow: 'var(--dsw-elevation-prominent)',
      }
      const optionStyle = (active) => ({
        display: 'block',
        width: '100%',
        boxSizing: 'border-box',
        padding: '7px 9px',
        border: 0,
        borderRadius: 'var(--dsw-radius-xs)',
        background: active ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
        color: 'var(--dsw-alias-label-primary)',
        textAlign: 'left',
        cursor: 'pointer',
        font: 'inherit',
        overflowWrap: 'anywhere',
      })

      return h('div', { ref: rootRef, style: { position: 'relative' } }, [
        h('button', {
          key: 'control',
          type: 'button',
          role: 'combobox',
          'aria-label': ariaLabel,
          'aria-haspopup': 'listbox',
          'aria-expanded': open,
          style: controlStyle,
          onClick: () => setOpen((current) => !current),
          onKeyDown: (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              setOpen((current) => !current)
            }
          },
        }, [
          h('span', {
            key: 'value',
            style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
          }, selected?.label ?? ''),
          h('span', {
            key: 'caret',
            style: { flex: '0 0 auto', color: 'var(--dsw-alias-label-secondary)' },
          }, open ? '▴' : '▾'),
        ]),
        open
          ? h('div', { key: 'popup', role: 'listbox', style: popupStyle }, options.map((item) => (
              h('button', {
                key: item.value,
                type: 'button',
                role: 'option',
                'aria-selected': item.value === value,
                style: optionStyle(item.value === value),
                onClick: () => {
                  onChange(item.value)
                  setOpen(false)
                  rootRef.current?.querySelector('button[role="combobox"]')?.focus()
                },
              }, item.label)
            )))
          : null,
      ])
    }

    function buttonStyle(primary) {
      return {
        padding: '8px 14px',
        borderRadius: 'var(--dsw-radius-sm)',
        border: '1px solid var(--dsw-alias-border-l2)',
        background: primary ? 'var(--dsw-alias-button-primary-fill)' : 'transparent',
        color: primary ? 'var(--dsw-alias-label-primary-foreground)' : 'var(--dsw-alias-label-primary)',
        cursor: 'pointer',
        font: 'inherit',
      }
    }

    function messageStyle(kind) {
      return {
        fontSize: 12,
        lineHeight: 1.5,
        padding: '8px 10px',
        borderRadius: 'var(--dsw-radius-sm)',
        background: kind === 'error'
          ? 'color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent)'
          : 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-primary)',
        borderLeft: kind === 'error'
          ? '3px solid var(--dsw-alias-state-error-primary)'
          : undefined,
        overflowWrap: 'anywhere',
      }
    }

    function MoveSection(props) {
      const t = props.t
      const ctx = props.ctx
      const sessionState = typeof props.useSessions === 'function'
        ? props.useSessions((state) => ({ ids: state.ids, byId: state.byId }))
        : null
      const availableSessionIds = sessionState?.ids ?? []
      const idsKey = availableSessionIds.join(',')

      const [executorId, setExecutorId] = useState('')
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
          label: `${workspace.title}${workspace.virtual ? ` · ${t('virtualTag')}` : ''}`,
        }))
      }, [data, t])

      const selected = useMemo(
        () => (data?.sessions ?? []).find((session) => session.id === sessionId),
        [data, sessionId],
      )
      const selectedState = selected?.state ?? (selected?.live ? 'resident' : 'cold')

      useEffect(() => {
        if (executorId !== '' || availableSessionIds.length === 0) return
        const preferred = availableSessionIds.find((id) => (sessionState?.byId?.[id]?.retainedBy?.mainView ?? 0) > 0)
          ?? availableSessionIds[0]
        setExecutorId(preferred)
      }, [idsKey, executorId])

      async function run(line) {
        if (!executorId) throw new Error(t('noSession'))
        const result = await remoteCommands(ctx).execute(executorId, line, [])
        if (!result.ok) throw new Error(`${result.error?.message ?? t('fail')} (${result.error?.code ?? ''})`)
        return parseCommandValue(result.value)
      }

      async function refresh(silent = false) {
        setBusy(true)
        if (!silent) setMessage({ kind: 'info', text: '' })
        try {
          const next = await run('/session-move list')
          setData(next)
          if (!silent) {
            setMessage({ kind: 'info', text: `${t('loaded')}：${next.workspaces?.length ?? 0} / ${next.sessions?.length ?? 0}` })
          }
        } catch (error) {
          if (!silent) setMessage({ kind: 'error', text: error instanceof Error ? error.message : String(error) })
        } finally {
          setBusy(false)
        }
      }

      useEffect(() => {
        if (executorId) void refresh()
      }, [executorId])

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
          await refresh(true)
          setMessage({ kind: 'info', text: `${t('groupCreated')}：${result.workspace?.title ?? ''}` })
        } catch (error) {
          setMessage({ kind: 'error', text: error instanceof Error ? error.message : String(error) })
        } finally {
          setBusy(false)
        }
      }

      async function freeze() {
        if (!sessionId.trim()) {
          setMessage({ kind: 'error', text: t('moveRequired') })
          return
        }
        setBusy(true)
        setMessage({ kind: 'info', text: '' })
        try {
          const payload = JSON.stringify({ action: 'freeze', sessionId: sessionId.trim() })
          const result = await run(`/session-move ${payload}`)
          await refresh(true)
          const text = result.reason === 'turnCancelled'
            ? t('frozen')
            : result.reason === 'coldAlready'
              ? t('coldAlready')
              : result.reason === 'idleAlready'
                ? t('idleAlready')
                : result.reason === 'noLiveAgent'
                  ? t('noLiveAgent')
                  : t('frozen')
          setMessage({ kind: 'info', text: `${text} · ${t(`state.${result.state ?? 'cold'}`)}` })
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
        if (selectedState === 'running') {
          setMessage({ kind: 'error', text: t('runningRefused') })
          return
        }
        if (selectedState === 'resident') {
          setMessage({ kind: 'error', text: t('residentRefused') })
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
          await refresh(true)
          await refreshMovedSession(ctx, sessionId.trim())
          setMessage({
            kind: 'info',
            text: result.changed === false
              ? t('alreadyThere')
              : `${t('moved')}：${result.from} → ${result.to}`,
          })
        } catch (error) {
          setMessage({ kind: 'error', text: error instanceof Error ? error.message : String(error) })
        } finally {
          setBusy(false)
        }
      }

      return h('div', { style: sectionStyle() }, [
        h('style', { key: 'styles' }, [
          '.swm-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:1}',
          '.swm-input{color-scheme:light dark}',
        ].join('\n')),
        h('div', { key: 'desc', style: messageStyle('info') }, t('desc')),
        h('div', { key: 'row0', style: rowStyle() }, [
          h('label', { key: 'l0', style: labelStyle() }, t('executor')),
          h(SelectField, {
            key: 'i0',
            value: executorId,
            ariaLabel: t('executor'),
            options: [
              { value: '', label: t('choose') },
              ...availableSessionIds.slice(0, 50).map((id) => ({ value: id, label: id })),
            ],
            onChange: setExecutorId,
          }),
        ]),
        h('div', { key: 'row1', style: rowStyle() }, [
          h('label', { key: 'l1', style: labelStyle() }, t('sessionId')),
          h('input', {
            key: 'i1', className: 'swm-input', style: inputStyle(), value: sessionId,
            placeholder: t('sessionPlaceholder'),
            'aria-label': t('sessionId'),
            onChange: (event) => setSessionId(event.currentTarget.value),
          }),
        ]),
        h('div', { key: 'row2', style: rowStyle() }, [
          h('label', { key: 'l2', style: labelStyle() }, t('target')),
          h(SelectField, {
            key: 'i2',
            value: target,
            ariaLabel: t('target'),
            options: [
              { value: '', label: t('choose') },
              ...targets.map((item) => ({ value: item.value, label: item.label })),
            ],
            onChange: setTarget,
          }),
        ]),
        h('div', { key: 'row3', style: rowStyle() }, [
          h('label', { key: 'l3', style: labelStyle() }, t('group')),
          h('input', {
            key: 'i3', className: 'swm-input', style: inputStyle(), value: groupName,
            placeholder: t('groupPlaceholder'),
            'aria-label': t('group'),
            onChange: (event) => setGroupName(event.currentTarget.value),
          }),
        ]),
        h('div', { key: 'actions', style: { display: 'flex', gap: 8, flexWrap: 'wrap' } }, [
          h('button', {
            key: 'refresh', type: 'button', style: buttonStyle(false),
            disabled: busy || !executorId, onClick: () => void refresh(),
          }, t('refresh')),
          h('button', {
            key: 'group', type: 'button', style: buttonStyle(false),
            disabled: busy || !executorId, onClick: () => void createGroup(),
          }, t('createGroup')),
          h('button', {
            key: 'freeze', type: 'button', style: buttonStyle(false),
            disabled: busy || !executorId || !sessionId.trim(), onClick: () => void freeze(),
          }, t('freeze')),
          h('button', {
            key: 'move', type: 'button', style: buttonStyle(true),
            disabled: busy || !executorId || selectedState !== 'cold',
            onClick: () => void move(),
          }, busy ? t('busy') : t('move')),
        ]),
        message.text ? h('div', { key: 'msg', style: messageStyle(message.kind) }, message.text) : null,
        h('details', { key: 'detail', style: { fontSize: 12, opacity: 0.85, minWidth: 0 } }, [
          h('summary', { key: 'sum' }, `${t('sessions')}：${data?.total ?? data?.sessions?.length ?? 0}`),
          h('div', {
            key: 'list',
            style: { marginTop: 6, maxHeight: 220, overflow: 'auto', minWidth: 0, overflowWrap: 'anywhere' },
          }, (data?.sessions ?? []).length === 0
            ? h('div', { key: 'empty', style: { padding: '3px 0', opacity: 0.7 } }, t('noSessions'))
            : (data.sessions ?? []).map((session) => h('div', {
            key: session.id,
            style: {
              padding: '3px 0',
              cursor: 'pointer',
              opacity: session.state === 'cold' ? 1 : 0.6,
              overflowWrap: 'anywhere',
            },
            title: session.location ?? '',
            onClick: () => setSessionId(session.id),
          }, `${session.id.slice(0, 8)} · ${session.cwd ?? t('noCwd')} · ${t(`state.${session.state ?? (session.live ? 'resident' : 'cold')}`)}`))),
        ]),
      ])
    }

    return {
      inject: ['slots', 'locale', 'remote.commands', 'uiSession', 'sessions'],
      apply(ctx) {
        const dictionaries = {
          zh: {
            nav: '跨工作区移动会话',
            desc: '把冷会话移到另一个工作区或虚拟分组：改写持久化表头、迁移日志目录并更新工作区归属。运行中的会话不支持移动。',
            executor: '命令执行会话',
            sessionId: '要移动的会话 ID',
            sessionPlaceholder: '从侧栏复制 Session ID，或从下方列表选择',
            target: '目标工作区 / 虚拟分组',
            virtualTag: '虚拟分组',
            choose: '请选择…',
            group: '新建虚拟分组',
            groupPlaceholder: '例如：DSH 插件工作区 / 工具脚本',
            createGroup: '创建分组',
            refresh: '刷新列表',
            move: '移动会话',
            busy: '处理中…',
            loaded: '已载入工作区 / 会话',
            sessions: '会话列表',
            noSessions: '暂无列表数据，请先选择执行会话并点「刷新列表」。',
            noCwd: '无工作目录',
            live: '运行中',
            runningRefused: '会话有运行中的任务，不能移动。请先点“冻结任务”取消任务，再关闭该会话标签页使其变冷。',
            residentRefused: '会话仍驻留在内存中（不是冷会话）。请先关闭该会话的标签页或断开连接，再移动。',
            freeze: '冻结任务',
            frozen: '已取消运行中的任务',
            coldAlready: '会话已是冷会话，无需冻结',
            idleAlready: '会话当前空闲，没有运行中的任务可取消',
            noLiveAgent: '没有运行中的 Agent，会话可能已是冷会话',
            'state.running': '运行中',
            'state.resident': '驻留内存（未变冷）',
            'state.cold': '冷会话（可移动）',
            noSession: '请先在上方选择一个执行会话；命令需要它作为入口。',
            groupRequired: '请先填写虚拟分组名称。',
            moveRequired: '请选择会话和目标工作区。',
            liveRefused: '运行中的会话不能移动，请另选冷会话。',
            groupCreated: '虚拟分组已创建',
            moved: '会话已移动',
            alreadyThere: '会话已经在该工作区',
            fail: '操作失败',
            dragHint: '拖到工作区上移动会话',
            dropTarget: '松开后确认移动',
            confirmTitle: '确认跨工作区移动',
            confirmBody: '把会话 {id} 移到「{target}」？会改写持久化表头、迁移日志目录并更新工作区归属。',
            cancel: '取消',
            confirm: '确认移动',
            ungroupedRefused: '不能移动到“未分组”；请选择真实工作区或虚拟分组。',
          },
          en: {
            nav: 'Move session across workspaces',
            desc: 'Move a cold session into another workspace or virtual group: rewrite the durable header, relocate the log directory, and update membership. Running sessions are refused.',
            executor: 'Command executor session',
            sessionId: 'Session ID to move',
            sessionPlaceholder: 'Copy a Session ID from the sidebar, or pick one below',
            target: 'Target workspace / group',
            virtualTag: 'virtual group',
            choose: 'Choose…',
            group: 'New virtual group',
            groupPlaceholder: 'e.g. Plugin work / tooling',
            createGroup: 'Create group',
            refresh: 'Refresh',
            move: 'Move session',
            busy: 'Working…',
            loaded: 'Loaded workspaces / sessions',
            sessions: 'Sessions',
            noSessions: 'No list data yet. Choose an executor session and click Refresh.',
            noCwd: 'no cwd',
            live: 'running',
            runningRefused: 'This session has a running turn. Click Freeze to cancel it, then close the session tab so it becomes cold before moving.',
            residentRefused: 'This session is still resident in memory (not cold). Close its tab or disconnect it before moving.',
            freeze: 'Freeze turn',
            frozen: 'Running turn cancelled',
            coldAlready: 'The session is already cold; no freeze needed',
            idleAlready: 'The session is idle; no running turn to cancel',
            noLiveAgent: 'No live Agent; the session may already be cold',
            'state.running': 'running',
            'state.resident': 'resident (not cold)',
            'state.cold': 'cold (movable)',
            noSession: 'Choose an executor session above; the command needs one as its entry point.',
            groupRequired: 'Enter a virtual group name first.',
            moveRequired: 'Choose a session and a target workspace.',
            liveRefused: 'Running sessions cannot be moved; pick a cold session.',
            groupCreated: 'Virtual group created',
            moved: 'Session moved',
            alreadyThere: 'The session is already in that workspace',
            fail: 'Operation failed',
            dragHint: 'Drag onto a workspace to move this session',
            dropTarget: 'Release to confirm the move',
            confirmTitle: 'Confirm cross-workspace move',
            confirmBody: 'Move session {id} to “{target}”? This rewrites the durable header, relocates the log directory, and updates workspace membership.',
            cancel: 'Cancel',
            confirm: 'Move session',
            ungroupedRefused: 'Cannot move to “Ungrouped”; choose a real workspace or virtual group.',
          },
        }
        ctx.effect(() => {
          const disposers = []
          try {
            disposers.push(ctx.locale.register(NS, dictionaries))
          } catch (error) {
            // Re-activation or a hot reload can hand us the same namespace twice;
            // that must not take the whole plugin down with it.
            if (!/already has locale/.test(String(error))) throw error
          }
          return () => {
            for (const dispose of disposers) dispose()
          }
        }, 'session-move: dictionaries')
        const t = ctx.locale.bind(NS)
        const register = (slot, options, render) => {
          try {
            ctx.slots.inject(slot, () => ctx.slots.register(options, render))
          } catch (error) {
            console.error(`[session-workspace-move] could not register ${slot}`, error)
          }
        }
        register('settings.section', {
          name: 'settings.section',
          id: 'session-workspace-move',
          order: 88,
          label: () => t('nav'),
          locale: NS,
        }, (props) => h(MoveSection, { ...props, t, ctx }))
        register('sidebar.workspaces.session.row.action', {
          name: 'sidebar.workspaces.session.row.action',
          id: 'session-workspace-move.drag',
          order: 300,
          locale: NS,
        }, (props) => h(DragHandle, { ...props, t, ctx }))
        register('shell.overlay', {
          name: 'shell.overlay',
          id: 'session-workspace-move.confirm',
          order: 300,
          locale: NS,
        }, () => h(ConfirmOverlay, { t, ctx }))
      },
    }
  },
})
