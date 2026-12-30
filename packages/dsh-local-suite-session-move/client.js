// dsh-local-suite-session-move — client half (session-move).
window.__ModuleLoader__.load({
  id: 'dsh-local-suite-session-move',
  factory(require) {
    const { suite, suiteReact, SuiteSwitch, GroupedSettings, SettingsTabBoundary, SettingsTabBody, getSuiteSwitches, getSuiteSwitch, setSuiteSwitch, subscribeSuiteSwitches, getDragSettings, setDragSettings, subscribeDragSettings, getReferenceCollapse, setReferenceCollapse, subscribeReferenceCollapse } = require('dsh-local-suite-hub')

    // ---- feature: session-move ----
    function make_session_move(require, suite) {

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
        if (!result.ok) {
          const code = result.error?.code
          throw new Error(`${result.error?.message ?? '命令失败'}${code ? ` (${code})` : ''}`)
        }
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
        if (workspace !== undefined && current !== null && current.sessionId === drag.sessionId
          && current.targetKey === drag.targetKey) {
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
        // Always claim the drop: letting it fall through would let the browser
        // insert the dragged text/plain session id into whatever is focused.
        event.preventDefault()
        const target = workspaceTargetAt(event.clientX, event.clientY)
        if (target === null) {
          endDrag()
          return
        }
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
      return drag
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
              : `${request.t('moved')} · ${request.targetTitle}`,
          },
        })
      } catch (error) {
        publishOverlay({
          confirm: null,
          toast: { kind: 'error', text: error instanceof Error ? error.message : String(error) },
        })
      }
    }

    function SessionDragSettings({ t }) {
      const current = useSyncExternalStore(subscribeDragSettings, getDragSettings, getDragSettings)
      return h('div', {
        'data-local-suite-session-drag-settings': '',
        style: { display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 720 },
      }, [
        h('label', {
          style: {
            display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer',
            fontSize: 12, color: 'var(--dsw-alias-label-primary)',
          },
        }, [
          h(SuiteSwitch, {
            key: 'input', checked: current.enabled !== false,
            onChange: (checked) => setDragSettings({ enabled: checked }),
          }),
          h('span', { key: 'label' }, t('dragSettingLabel')),
        ]),
        h('div', { key: 'hint', style: { fontSize: 11, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)' } }, t('dragSettingHint')),
      ])
    }

    function DragHandle(props) {
      const { sessionId, t, ctx } = props
      const dragSettings = useSyncExternalStore(subscribeDragSettings, getDragSettings, getDragSettings)
      const sessionState = typeof props.useSessions === 'function'
        ? props.useSessions((state) => state)
        : null
      const liveIds = sessionState?.ids ?? []
      const byId = sessionState?.byId ?? {}
      const executorId = liveIds.find((id) => (byId[id]?.retainedBy?.mainView ?? 0) > 0)
        ?? liveIds[0]
        ?? sessionId
      const row = byId[sessionId]
      // Resident sessions can move safely once the archive-manager overlay is
      // installed (it detaches and re-attaches the agent); only a running turn
      // must hide the handle.
      const isRunning = row?.running === true
      // Only release the drag this handle started: other rows unmounting while a
      // drag is in flight must not cancel it.
      const dragRef = useRef(null)
      useEffect(() => () => {
        if (dragRef.current !== null && activeDrag === dragRef.current) endDrag()
        dragRef.current = null
      }, [])
      if (dragSettings.enabled === false || isRunning) return null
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
          const transfer = event.dataTransfer
          if (transfer !== null && transfer !== undefined) {
            transfer.effectAllowed = 'move'
            transfer.setData(MOVE_MIME, sessionId)
            transfer.setData('text/plain', sessionId)
          }
          dragRef.current = beginDrag(sessionId, ctx, t, executorId)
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
            border: '2px solid var(--dsw-alias-button-info-fill)',
            borderRadius: 'var(--dsw-radius-sm)',
            background: 'color-mix(in srgb, var(--dsw-alias-button-info-fill) 12%, transparent)',
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            padding: '0 10px',
          },
        }, h('span', {
          style: {
            fontSize: 11,
            color: 'var(--dsw-alias-button-info-fill)',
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
      const optionButtons = () => [...(rootRef.current?.querySelectorAll('button[role="option"]') ?? [])]
      const closeAndFocus = () => {
        setOpen(false)
        rootRef.current?.querySelector('button[role="combobox"]')?.focus()
      }

      // Opening the listbox (click, Enter, Space or ArrowDown) moves focus to the
      // selected option so keyboard users land inside the menu.
      useEffect(() => {
        if (!open) return
        const buttons = optionButtons()
        const index = options.findIndex((item) => item.value === value)
        ;(buttons[index >= 0 ? index : 0] ?? buttons[0])?.focus()
      }, [open, options.length])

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
            if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              setOpen(true)
            } else if (event.key === 'Escape' && open) {
              event.preventDefault()
              closeAndFocus()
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
          ? h('div', {
            key: 'popup',
            role: 'listbox',
            style: popupStyle,
            onKeyDown: (event) => {
              const buttons = optionButtons()
              const current = buttons.indexOf(document.activeElement)
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault()
                const step = event.key === 'ArrowDown' ? 1 : -1
                const next = buttons.length === 0 ? -1 : (current + step + buttons.length) % buttons.length
                if (next >= 0) buttons[next].focus()
              } else if (event.key === 'Home' || event.key === 'End') {
                event.preventDefault()
                const next = event.key === 'Home' ? 0 : buttons.length - 1
                if (next >= 0) buttons[next].focus()
              } else if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                closeAndFocus()
              } else if (event.key === 'Tab') {
                // Hand focus back to the combobox first; the browser then moves
                // it on from there instead of dropping it on <body>.
                closeAndFocus()
              }
            },
          }, options.map((item) => (
              h('button', {
                key: item.value,
                type: 'button',
                role: 'option',
                tabIndex: -1,
                'aria-selected': item.value === value,
                style: optionStyle(item.value === value),
                onClick: () => {
                  onChange(item.value)
                  closeAndFocus()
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

    return {
      inject: ['slots', 'locale', 'remote.commands', 'uiSession', 'sessions'],
      apply(ctx) {
        const dictionaries = {
          zh: {
            nav: '跨工作区移动会话',
            busy: '处理中…',
            moved: '会话已移动',
            alreadyThere: '会话已经在该工作区',
            dragHint: '拖到工作区上移动会话',
            dragSettingLabel: '显示会话拖动手柄',
            dragSettingHint: '在左侧会话行显示 ⠿ 手柄（运行中的任务除外），直接拖到目标工作区或虚拟分组即可移动会话；不需要单独的移动会话设置标签。',
            dropTarget: '松开后确认移动',
            confirmTitle: '确认跨工作区移动',
            confirmBody: '把会话 {id} 移到「{target}」？会改写持久化表头、迁移日志目录并更新工作区归属。',
            cancel: '取消',
            confirm: '确认移动',
            ungroupedRefused: '不能移动到“未分组”；请选择真实工作区或虚拟分组。',
          },
          en: {
            nav: 'Move session across workspaces',
            busy: 'Working…',
            moved: 'Session moved',
            alreadyThere: 'The session is already in that workspace',
            dragHint: 'Drag onto a workspace to move this session',
            dragSettingLabel: 'Show session drag handles',
            dragSettingHint: 'Shows a ⠿ handle on sidebar sessions (except while running); drag it onto a workspace or virtual group to move the session. No separate move-settings tab.',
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
        if (suite && typeof suite.registerSettingsSection === 'function') {
          const disposeSettingsSection = suite.registerSettingsSection({
            id: 'session-drag',
            tab: 'general',
            order: 10,
            title: () => t('nav'),
            render: () => h(SessionDragSettings, { t }),
          })
          ctx.effect(() => disposeSettingsSection, 'session-move: general settings section')
        }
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
    }

    return {
      inject: [],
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
          ctx.effect(() => subscribeSuiteSwitches(sync), 'dsh-local-suite-session-move:gate:' + id)
        }
        const mount = (id, make) => {
          try { ctx.plugin(make(require, suite)) }
          catch (error) { console.error('[dsh-local-suite] feature failed: ' + id, error) }
        }
        mount('session-move', make_session_move)
      },
    }
  },
})
