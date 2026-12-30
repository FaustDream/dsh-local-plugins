// dsh-local-suite-files — client half (workspace-show-files, file-editor).
window.__ModuleLoader__.load({
  id: 'dsh-local-suite-files',
  factory(require) {
    const { suite, suiteReact, SuiteSwitch, GroupedSettings, SettingsTabBoundary, SettingsTabBody, getSuiteSwitches, getSuiteSwitch, setSuiteSwitch, subscribeSuiteSwitches, getDragSettings, setDragSettings, subscribeDragSettings, getReferenceCollapse, setReferenceCollapse, subscribeReferenceCollapse } = require('dsh-local-suite-hub')

    // ---- feature: workspace-show-files ----
    function make_workspace_show_files(require, suite) {

    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useSyncExternalStore, useRef } = React

    const NS = 'local-suite-show-files'
    const ICON_KEY = 'local-suite-show-files.folder'
    const DELETE_ICON_KEY = 'local-suite-show-files.delete'
    const FOLDER_ID = 'local-suite-folder'
    const FOLDER_KIND = 'local-suite-folder'
    const ARCHIVE_ID = 'local-suite-workspace-archives'
    const ARCHIVE_KIND = 'local-suite-workspace-archives'
    const suiteSwitchStore = { subscribe: subscribeSuiteSwitches, getSnapshot: getSuiteSwitches }
    const SETTINGS_KEY = 'dsh-local-suite:folder-tree:v1'
    const CREATE_PATH = '/api/local-suite/folder-create'
    const RENAME_PATH = '/api/local-suite/folder-rename'
    const DELETE_PATH = '/api/local-suite/folder-delete'
    const ARCHIVE_LIST_PATH = '/api/local-suite/workspace-archives'
    const ARCHIVE_RESTORE_PATH = '/api/local-suite/workspace-archives-restore'
    const DEFAULT_SETTINGS = Object.freeze({
      menuEnabled: true,
      archivedMenuEnabled: true,
      archivedScopeEnabled: true,
      folderToChat: true,
      showHidden: true,
      sort: 'folders-first',
      maxEntries: 2000,
      showSize: false,
      compact: false,
      opsEnabled: true,
      deleteEnabled: true,
    })

    const dictionaries = {
      zh: {
        menu: '显示当前文件夹的所有文件',
        failure: '无法显示该文件夹的文件，请重试。',
        archivedMenu: '显示当前工作区归档对话',
        hideArchivedMenu: '隐藏已归档',
        archivedFailure: '无法显示该工作区的归档对话，请重试。',
        archivedTitle: '工作区归档对话',
        archivedLoading: '读取归档对话中…',
        archivedEmpty: '当前工作区没有归档对话',
        archivedReload: '刷新',
        refreshed: '已刷新',
        archivedRestore: '恢复并打开',
        archivedRestoring: '恢复中…',
        archivedRestoreFailed: '恢复失败：{error}',
        archivedCount: '共 {n} 条归档对话',
        archivedMenuEnabled: '在工作区菜单中显示「归档对话」',
        archivedMenuEnabledHint: '关闭后，左侧工作区右键 /「更多」菜单不再显示「显示当前工作区归档对话」。',
        archivedScopeEnabled: '归档对话仅显示当前工作区',
        archivedScopeEnabledHint: '开启后，显示归档时其他工作区的归档会话不会显示，且不会折叠任何工作区；关闭则使用 DSH 原生全局归档视图。',
         addFolderToChat: '添加文件夹到对话',
         addCurrentFolderToChat: '添加当前文件夹到对话',
         addToChatFailed: '无法把文件夹加入对话，请重试。',
        title: '文件夹文件',
        up: '返回上级',
        empty: '文件夹为空',
        loading: '读取中…',
        openFailed: '无法读取该文件夹',
        settingsNav: '文件夹预览',
        settingsDesc: '这些选项只影响当前会话右侧栏的文件夹预览，不会新建或切换会话。',
        menuEnabled: '在工作区菜单中显示',
        menuEnabledHint: '关闭后，左侧工作区右键 /「更多」菜单不再显示「显示当前文件夹的所有文件」。',
        folderToChat: '在文件夹操作菜单显示「添加到对话」',
        folderToChatHint: '这是本插件的目录专用动作，与 DSH 内置的文件动作分开；开启后每行「⋯」菜单与顶部「新建」菜单会出现目录引用动作。',
        showHidden: '显示隐藏文件（. 开头）',
        showHiddenHint: '默认开启，可显示 .git、.gitignore 等条目。',
        sort: '排序方式',
        sortHint: '选择文件列表的排列顺序。',
        sortNameAsc: '名称 A → Z',
        sortNameDesc: '名称 Z → A',
        sortFoldersFirst: '文件夹优先',
        maxEntries: '最多显示条目',
        maxEntriesHint: '最多显示的条目数，范围 100–2000；本地读取上限为 2000 项。',
        showSize: '显示文件大小',
        showSizeHint: '在文件右侧显示文件系统返回的大小；目录不显示。',
        compact: '紧凑行距',
        compactHint: '缩小列表行高，一屏可看到更多文件。',
        opsEnabled: '显示文件操作',
        opsEnabledHint: '在顶部显示「新建」菜单、每行显示「⋯」操作菜单（重命名 / 删除 / 添加到对话）。',
        deleteEnabled: '右键菜单显示删除',
        deleteEnabledHint: '在工作区文件与文件夹的右键菜单中提供「删除」动作；删除前会二次确认，且不可撤销。',
        new: '新建',
        newFile: '新建文件',
        newFolder: '新建文件夹',
        rename: '重命名',
        delete: '删除',
        actions: '操作',
        nameLabel: '名称',
        namePlaceholder: '输入名称',
        confirm: '确定',
        cancel: '取消',
        busy: '处理中…',
        deleteConfirm: '确定删除「{name}」吗？此操作不可撤销。',
        invalidName: '名称无效：不能包含 / 或 \\，不能以空格或句点结尾。',
        createFailed: '创建失败：{error}',
        renameFailed: '重命名失败：{error}',
        deleteFailed: '删除失败：{error}',
        deleteMenuFailed: '无法删除，请重试。',
        created: '已创建',
        renamed: '已重命名',
        deleted: '已删除',
        reset: '恢复默认',
        status: '显示 {shown} / {total} 项',
        truncated: '内容过多，仅显示前 {limit} 项。',
        truncatedServer: '目录条目超过 2000 项，仅读取前 2000 项。',
      },
      en: {
        menu: 'Show all files in this folder',
        failure: 'Could not show the files. Try again.',
        archivedMenu: 'Show archived conversations for this workspace',
        hideArchivedMenu: 'Hide archived conversations',
        archivedFailure: 'Could not show archived conversations for this workspace. Try again.',
        archivedTitle: 'Workspace archived conversations',
        archivedLoading: 'Loading archived conversations…',
        archivedEmpty: 'No archived conversations in this workspace',
        archivedReload: 'Refresh',
        refreshed: 'Refreshed',
        archivedRestore: 'Restore and open',
        archivedRestoring: 'Restoring…',
        archivedRestoreFailed: 'Restore failed: {error}',
        archivedCount: '{n} archived conversations',
        archivedMenuEnabled: 'Show “archived conversations” in workspace menu',
        archivedMenuEnabledHint: 'Turn off to remove “Show archived conversations for this workspace” from the workspace right-click / More menu.',
        archivedScopeEnabled: 'Scope archived conversations to the clicked workspace',
        archivedScopeEnabledHint: 'When on, archived sessions of other workspaces stay hidden without folding them; when off, DSH’s global archived view is used.',
         addFolderToChat: 'Add folder to chat',
         addCurrentFolderToChat: 'Add current folder to chat',
         addToChatFailed: 'Could not add the folder to the chat. Try again.',
        title: 'Folder files',
        up: 'Up one level',
        empty: 'Folder is empty',
        loading: 'Loading…',
        openFailed: 'Could not read the folder',
        settingsNav: 'Folder preview',
        settingsDesc: 'These options affect only the folder preview in the current session’s right sidebar; no session is opened or switched.',
        menuEnabled: 'Show in workspace menu',
        menuEnabledHint: 'Turn off to remove “Show all files in this folder” from the workspace right-click / More menu.',
        folderToChat: 'Show “Add to chat” in folder action menus',
        folderToChatHint: 'This plugin’s directory-only action, separate from DSH’s built-in file action; when on, the directory reference appears in each row’s “⋯” menu and the top “New” menu.',
        showHidden: 'Show hidden files (dot-prefixed)',
        showHiddenHint: 'On by default, so .git, .gitignore and similar entries appear.',
        sort: 'Sort order',
        sortHint: 'Choose how entries are ordered.',
        sortNameAsc: 'Name A → Z',
        sortNameDesc: 'Name Z → A',
        sortFoldersFirst: 'Folders first',
        maxEntries: 'Maximum entries',
        maxEntriesHint: 'How many entries to display per folder, from 100 to 2000; the local read cap is 2000.',
        showSize: 'Show file sizes',
        showSizeHint: 'Show the filesystem size to the right of files; directories are omitted.',
        compact: 'Compact rows',
        compactHint: 'Reduce row height so more files fit on screen.',
        opsEnabled: 'Show file actions',
        opsEnabledHint: 'Show a “New” menu at the top and a “⋯” menu on each row (rename / delete / add to chat).',
        deleteEnabled: 'Show Delete in right-click menu',
        deleteEnabledHint: 'Offer a “Delete” action in the workspace right-click menu for files and folders; deletion asks for confirmation and cannot be undone.',
        new: 'New',
        newFile: 'New file',
        newFolder: 'New folder',
        rename: 'Rename',
        delete: 'Delete',
        actions: 'Actions',
        nameLabel: 'Name',
        namePlaceholder: 'Enter a name',
        confirm: 'Confirm',
        cancel: 'Cancel',
        busy: 'Working…',
        deleteConfirm: 'Delete “{name}”? This cannot be undone.',
        invalidName: 'Invalid name: cannot contain / or \\, or end with a space or dot.',
        createFailed: 'Create failed: {error}',
        renameFailed: 'Rename failed: {error}',
        deleteFailed: 'Delete failed: {error}',
        deleteMenuFailed: 'Could not delete. Try again.',
        created: 'Created',
        renamed: 'Renamed',
        deleted: 'Deleted',
        reset: 'Restore defaults',
        status: 'Showing {shown} / {total}',
        truncated: 'Too many entries; showing the first {limit}.',
        truncatedServer: 'This folder has more than 2000 entries; only the first 2000 were read.',
      },
    }

    function normalizeSettings(raw) {
      const value = raw !== null && typeof raw === 'object' ? raw : {}
      const sort = ['name-asc', 'name-desc', 'folders-first'].includes(value.sort)
        ? value.sort
        : DEFAULT_SETTINGS.sort
      const number = Number(value.maxEntries)
      const maxEntries = Number.isFinite(number)
        ? Math.max(100, Math.min(2000, Math.round(number)))
        : DEFAULT_SETTINGS.maxEntries
      return {
        menuEnabled: value.menuEnabled !== false,
        archivedMenuEnabled: value.archivedMenuEnabled !== false,
        archivedScopeEnabled: value.archivedScopeEnabled !== false,
        folderToChat: value.folderToChat !== false,
        showHidden: value.showHidden !== false,
        sort,
        maxEntries,
        showSize: value.showSize === true,
        compact: value.compact === true,
        opsEnabled: value.opsEnabled !== false,
        deleteEnabled: value.deleteEnabled !== false,
      }
    }

    function readSettings() {
      try {
        const raw = localStorage.getItem(SETTINGS_KEY)
        return normalizeSettings(raw === null ? null : JSON.parse(raw))
      } catch {
        return { ...DEFAULT_SETTINGS }
      }
    }

    let settings = null
    const settingsListeners = new Set()
    function getSettings() {
      if (settings === null) settings = readSettings()
      return settings
    }
    function subscribeSettings(listener) {
      settingsListeners.add(listener)
      return () => { settingsListeners.delete(listener) }
    }
    function commitSettings(patch) {
      const next = normalizeSettings({ ...getSettings(), ...patch })
      settings = next
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)) } catch {}
      for (const listener of [...settingsListeners]) {
        try { listener() } catch {}
      }
      return next
    }
    function useFolderSettings() {
      return useSyncExternalStore(subscribeSettings, getSettings, getSettings)
    }

    // Right-click delete is launched from a context-menu action, which is not
    // a React component. A tiny store carries the pending request to a
    // confirmation dialog mounted as a shell overlay; a separate revision
    // lets every open folder tree reload after a successful delete.
    let deleteRequest = null
    const deleteListeners = new Set()
    function subscribeDelete(listener) { deleteListeners.add(listener); return () => deleteListeners.delete(listener) }
    function getDelete() { return deleteRequest }
    function emitDelete(request) {
      deleteRequest = request
      for (const listener of [...deleteListeners]) { try { listener() } catch {} }
    }
    let treeRevision = 0
    const treeListeners = new Set()
    function subscribeTree(listener) { treeListeners.add(listener); return () => treeListeners.delete(listener) }
    function getTreeRevision() { return treeRevision }
    function bumpTree() {
      treeRevision += 1
      for (const listener of [...treeListeners]) { try { listener() } catch {} }
    }

    function formatSize(size) {
      if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) return ''
      if (size < 1024) return `${size} B`
      const units = ['KB', 'MB', 'GB', 'TB']
      let value = size / 1024
      let unit = 0
      while (value >= 1024 && unit < units.length - 1) {
        value /= 1024
        unit += 1
      }
      return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
    }

    function sortEntries(entries, mode) {
      const rows = Array.isArray(entries) ? entries.slice() : []
      const byName = (a, b) => String(a.name).localeCompare(String(b.name), undefined, {
        numeric: true,
        sensitivity: 'base',
      })
      if (mode === 'folders-first') {
        rows.sort((a, b) => Number(b.type === 'directory') - Number(a.type === 'directory') || byName(a, b))
      } else if (mode === 'name-desc') {
        rows.sort((a, b) => -byName(a, b))
      } else if (mode === 'name-asc') {
        rows.sort(byName)
      }
      return rows
    }

    function controlText(label, hint) {
      return h('span', { style: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 } }, [
        h('span', { style: { fontSize: 13, color: 'var(--dsw-alias-label-primary)' } }, label),
        hint
          ? h('span', { style: { fontSize: 11, lineHeight: 1.45, color: 'var(--dsw-alias-label-secondary)' } }, hint)
          : null,
      ])
    }

    function ToggleControl(props) {
      return h('label', {
        style: {
          display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0',
          cursor: 'pointer', borderBottom: '1px solid var(--dsw-alias-border-l1)',
        },
      }, [
        h(SuiteSwitch, {
          setting: props.setting,
          checked: props.checked,
          onChange: props.onChange,
        }),
        controlText(props.label, props.hint),
      ])
    }

    function SelectControl(props) {
      return h('label', {
        style: {
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          padding: '8px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)',
        },
      }, [
        controlText(props.label, props.hint),
        h('select', {
          'data-setting': props.setting,
          value: String(props.value),
          onChange: (event) => props.onChange(event.currentTarget.value),
          'aria-label': props.label,
          style: {
            flex: '0 0 auto', maxWidth: 180, padding: '5px 8px', font: 'inherit', fontSize: 12,
            border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
            background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
          },
        }, props.options.map((option) => h('option', {
          key: option.value, value: String(option.value),
        }, option.label))),
      ])
    }

    function FolderSettings(props) {
      const { t } = props
      const settings = useFolderSettings()
      return h('div', {
        style: { display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 720, fontFamily: 'var(--dsw-font-family)' },
        'data-local-suite-folder-settings': '',
      }, [
        h('div', {
          key: 'desc',
          style: {
            fontSize: 12, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)',
            padding: '4px 0 10px',
          },
        }, t('settingsDesc')),
        h(ToggleControl, {
          key: 'menuEnabled', setting: 'menuEnabled',
          label: t('menuEnabled'), hint: t('menuEnabledHint'),
          checked: settings.menuEnabled,
          onChange: (value) => commitSettings({ menuEnabled: value }),
        }),
        h(ToggleControl, {
          key: 'archivedMenuEnabled', setting: 'archivedMenuEnabled',
          label: t('archivedMenuEnabled'), hint: t('archivedMenuEnabledHint'),
          checked: settings.archivedMenuEnabled,
          onChange: (value) => commitSettings({ archivedMenuEnabled: value }),
        }),
        h(ToggleControl, {
          key: 'archivedScopeEnabled', setting: 'archivedScopeEnabled',
          label: t('archivedScopeEnabled'), hint: t('archivedScopeEnabledHint'),
          checked: settings.archivedScopeEnabled,
          onChange: (value) => {
            commitSettings({ archivedScopeEnabled: value })
            if (!value) clearArchivedScope()
          },
        }),
        h(ToggleControl, {
          key: 'folderToChat', setting: 'folderToChat',
          label: t('folderToChat'), hint: t('folderToChatHint'),
          checked: settings.folderToChat,
          onChange: (value) => commitSettings({ folderToChat: value }),
        }),
        h(ToggleControl, {
          key: 'showHidden', setting: 'showHidden',
          label: t('showHidden'), hint: t('showHiddenHint'),
          checked: settings.showHidden,
          onChange: (value) => commitSettings({ showHidden: value }),
        }),
        h(SelectControl, {
          key: 'sort', setting: 'sort',
          label: t('sort'), hint: t('sortHint'),
          value: settings.sort,
          options: [
            { value: 'folders-first', label: t('sortFoldersFirst') },
            { value: 'name-asc', label: t('sortNameAsc') },
            { value: 'name-desc', label: t('sortNameDesc') },
          ],
          onChange: (value) => commitSettings({ sort: value }),
        }),
        h(SelectControl, {
          key: 'maxEntries', setting: 'maxEntries',
          label: t('maxEntries'), hint: t('maxEntriesHint'),
          value: settings.maxEntries,
          options: [100, 200, 500, 1000, 2000].map((value) => ({ value, label: String(value) })),
          onChange: (value) => commitSettings({ maxEntries: Number(value) }),
        }),
        h(ToggleControl, {
          key: 'showSize', setting: 'showSize',
          label: t('showSize'), hint: t('showSizeHint'),
          checked: settings.showSize,
          onChange: (value) => commitSettings({ showSize: value }),
        }),
        h(ToggleControl, {
          key: 'compact', setting: 'compact',
          label: t('compact'), hint: t('compactHint'),
          checked: settings.compact,
          onChange: (value) => commitSettings({ compact: value }),
        }),
        h(ToggleControl, {
          key: 'opsEnabled', setting: 'opsEnabled',
          label: t('opsEnabled'), hint: t('opsEnabledHint'),
          checked: settings.opsEnabled,
          onChange: (value) => commitSettings({ opsEnabled: value }),
        }),
        h(ToggleControl, {
          key: 'deleteEnabled', setting: 'deleteEnabled',
          label: t('deleteEnabled'), hint: t('deleteEnabledHint'),
          checked: settings.deleteEnabled,
          onChange: (value) => commitSettings({ deleteEnabled: value }),
        }),
        h('div', { key: 'actions', style: { display: 'flex', justifyContent: 'flex-end', paddingTop: 10 } },
          h('button', {
            type: 'button',
            'data-setting': 'reset',
            onClick: () => commitSettings(DEFAULT_SETTINGS),
            style: {
              padding: '6px 12px', font: 'inherit', fontSize: 12, cursor: 'pointer',
              border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
              background: 'transparent', color: 'var(--dsw-alias-label-primary)',
            },
          }, t('reset'))),
      ])
    }

    function FolderIcon({ size }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        'aria-hidden': 'true', strokeWidth: 1,
      }, h('path', {
        d: 'M1.5 3.5C1.5 2.948 1.948 2.5 2.5 2.5H6L7.5 4.25H13.5C14.052 4.25 14.5 4.698 14.5 5.25V12.5C14.5 13.052 14.052 13.5 13.5 13.5H2.5C1.948 13.5 1.5 13.052 1.5 12.5V3.5Z',
        stroke: 'currentColor',
      }))
    }

    function TrashIcon({ size }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        'aria-hidden': 'true', strokeWidth: 1,
      }, [
        h('path', { key: 'lid', d: 'M2.5 4H13.5', stroke: 'currentColor' }),
        h('path', {
          key: 'can',
          d: 'M4 4V12.5C4 13.052 4.448 13.5 5 13.5H11C11.552 13.5 12 13.052 12 12.5V4M6.5 6.5V11M9.5 6.5V11M6 4V3C6 2.448 6.448 2 7 2H9C9.552 2 10 2.448 10 3V4',
          stroke: 'currentColor',
        }),
      ])
    }

    /** Open a rightbar tree rooted at the clicked folder, on the session on screen. */
    async function showWorkspaceFiles(target, services) {
      const { sidebarRight } = services
      const path = target.path
      if (typeof path !== 'string' || path.length === 0) throw new Error('folder unavailable')
      const title = target.displayTitle || path.split(/[\\/]/).filter(Boolean).pop() || path
      sidebarRight.openTab(FOLDER_KIND, { params: { path, title } })
    }

    const ARCHIVED_SCOPE_STYLE_ID = 'local-suite-archived-scope-style'
    let archivedTargetId = ''
    let archivedTargetTitle = ''
    let archivedObserver = null

    /**
     * Reach DSH's live workspace-view store through the registered
     * `sidebar.workspaces` slot. Its `create()` returns the singleton instance
     * that drives the native left sidebar.
     */
    function workspaceViewInstance(ctx) {
      try {
        const entries = ctx.slots?.entriesOfSlot?.('sidebar.workspaces') || []
        for (const entry of entries) {
          const store = entry.store ?? entry.options?.store
          if (typeof store?.create !== 'function') continue
          const instance = store.create()
          const actions = instance?.actions
          if (typeof actions?.setArchivedFilter === 'function') return instance
        }
      } catch {}
      return null
    }

    function archivedFilterStore(ctx) {
      const view = workspaceViewInstance(ctx)
      if (view === null) return null
      return {
        subscribe: (listener) => view.subscribe(listener),
        getSnapshot: () => view.getSnapshot().archivedFilter ?? 'default',
      }
    }

    /**
     * Archived session ids owned by the clicked workspace. DSH's workspace
     * store includes archived sessions in `sessionIds`, so this is exact and
     * independent of DOM nesting or AnimatedRows row cloning.
     */
    function allowedArchivedIds(ctx) {
      try {
        const state = ctx.get?.('workspaces')?.list?.getSnapshot?.()
        const items = state?.items || []
        const workspace = items.find((item) => item.workspaceId === archivedTargetId)
          ?? (archivedTargetTitle !== ''
            ? items.find((item) => item.title === archivedTargetTitle) : undefined)
        if (workspace === undefined) return null
        const archived = new Set(state.archivedSessionIds || [])
        return new Set((workspace.sessionIds || []).filter((id) => archived.has(id)))
      } catch { return null }
    }

    /** Hide archived rows outside the chosen workspace without folding any workspace. */
    function syncArchivedScope(ctx) {
      const area = document.querySelector('[data-sidebar-list-area]')
      if (area === null) return
      const allowed = allowedArchivedIds(ctx)
      for (const row of area.querySelectorAll('[data-row-key^="session:"][aria-description]')) {
        const hide = allowed !== null && !allowed.has(row.dataset.rowKey.slice('session:'.length))
        row.toggleAttribute('data-local-suite-archived-hidden', hide)
      }
    }

    function setArchivedScope(target, ctx) {
      archivedTargetId = target?.workspaceId ?? ''
      archivedTargetTitle = target?.displayTitle || target?.title || ''
      if (document.getElementById(ARCHIVED_SCOPE_STYLE_ID) === null) {
        const style = document.createElement('style')
        style.id = ARCHIVED_SCOPE_STYLE_ID
        style.textContent = '[data-local-suite-archived-hidden] { display: none !important; }'
        document.head.appendChild(style)
      }
      const sync = () => syncArchivedScope(ctx)
      archivedObserver?.disconnect()
      archivedObserver = new MutationObserver(sync)
      const area = document.querySelector('[data-sidebar-list-area]')
      if (area !== null) archivedObserver.observe(area, { childList: true, subtree: true })
      sync()
    }

    function clearArchivedScope() {
      archivedTargetId = ''
      archivedTargetTitle = ''
      archivedObserver?.disconnect()
      archivedObserver = null
      for (const row of document.querySelectorAll('[data-local-suite-archived-hidden]')) {
        row.removeAttribute('data-local-suite-archived-hidden')
      }
    }

    /**
     * Show archived and normal conversations together in DSH's native left
     * sidebar, scoped to the clicked workspace: DSH's archived filter is global,
     * so archived rows of other expanded workspaces are hidden in place instead
     * of folding those workspaces.
     */
    function showSystemArchivedView(target, ctx) {
      const view = workspaceViewInstance(ctx)
      if (view === null) return false
      if (getSettings().archivedScopeEnabled) setArchivedScope(target, ctx)
      else clearArchivedScope()
      view.actions.setArchivedFilter('show')
      return true
    }

    /** Re-hide archived conversations and drop the workspace scope. */
    function hideSystemArchivedView(ctx) {
      const view = workspaceViewInstance(ctx)
      if (view === null) return false
      clearArchivedScope()
      view.actions.setArchivedFilter('default')
      return true
    }

    async function showWorkspaceArchives(target, services) {
      const { sidebarRight } = services
      try {
        if (showSystemArchivedView(target, services.ctx)) return
      } catch {}
      const path = target.path || target.cwd || ''
      const title = target.displayTitle || target.title || (path !== ''
        ? path.split(/[\\/]/).filter(Boolean).pop() : '') || ''
      sidebarRight.openTab(ARCHIVE_KIND, {
        params: { workspaceId: target.workspaceId ?? '', path, title },
      })
    }

    function WorkspaceArchives({ workspaceId, path, title, ctx, t }) {
      const [state, setState] = useState('loading')
      const [sessions, setSessions] = useState([])
      const [loadError, setLoadError] = useState('')
      const [notice, setNotice] = useState('')
      const [restoring, setRestoring] = useState('')
      const [revision, setRevision] = useState(0)
      const label = title || String(path || '').split(/[\\/]/).filter(Boolean).pop() || t('archivedTitle')

      useEffect(() => {
        const controller = new AbortController()
        setState('loading')
        setLoadError('')
        const params = new URLSearchParams()
        if (workspaceId) params.set('workspaceId', workspaceId)
        if (path) params.set('path', path)
        if (title) params.set('title', title)
        const query = params.toString()
        fetch(ARCHIVE_LIST_PATH + '?' + query, { signal: controller.signal })
          .then((response) => response.json().catch(() => ({}))
            .then((value) => response.ok ? value : Promise.reject(new Error(value.error || String(response.status)))))
          .then((value) => {
            setSessions(Array.isArray(value.sessions) ? value.sessions : [])
            setState('ready')
          })
          .catch((error) => {
            if (controller.signal.aborted) return
            setLoadError(error instanceof Error ? error.message : String(error))
            setState('error')
          })
        return () => controller.abort()
      }, [workspaceId, path, revision])

      const restore = async (session) => {
        if (restoring !== '') return
        setRestoring(session.id)
        setNotice('')
        try {
          const response = await fetch(ARCHIVE_RESTORE_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId: session.id }),
          })
          const value = await response.json().catch(() => ({}))
          if (!response.ok) throw new Error(value.error || String(response.status))
          setRevision((value) => value + 1)
          if (typeof ctx?.uiWorkspace?.openSession === 'function') ctx.uiWorkspace.openSession(session.id)
        } catch (error) {
          setNotice(t('archivedRestoreFailed', { error: error instanceof Error ? error.message : String(error) }))
        } finally {
          setRestoring('')
        }
      }

      const buttonStyle = {
        padding: '3px 9px', fontSize: 11, font: 'inherit', cursor: 'pointer',
        border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs, 4px)',
        background: 'transparent', color: 'var(--dsw-alias-label-primary)',
      }
      return h('div', {
        style: { display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box', fontFamily: 'var(--dsw-font-family, inherit)' },
        'data-local-suite-workspace-archives': '',
      }, [
        h('div', {
          key: 'head',
          style: { display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
        }, [
          h('span', { style: { fontSize: 12, fontWeight: 600, color: 'var(--dsw-alias-label-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 } }, `${t('archivedTitle')} · ${label}`),
          h(RefreshButton, {
            style: buttonStyle, label: t('archivedReload'), doneLabel: t('refreshed'),
            onClick: () => setRevision((value) => value + 1),
          }),
        ]),
        state === 'ready'
          ? h('div', { key: 'count', style: { padding: '4px 10px', fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, t('archivedCount', { n: sessions.length }))
          : null,
        notice
          ? h('div', { key: 'notice', role: 'alert', style: { padding: '6px 10px', fontSize: 11, color: 'var(--dsw-alias-state-error-primary)' } }, notice)
          : null,
        state === 'loading'
          ? h('div', { key: 'loading', role: 'status', 'aria-busy': 'true', style: { padding: 14, fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t('archivedLoading'))
          : null,
        state === 'error'
          ? h('div', { key: 'error', role: 'alert', style: { padding: 14, fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, loadError || t('archivedFailure'))
          : null,
        state === 'ready' && sessions.length === 0
          ? h('div', { key: 'empty', style: { padding: 14, fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t('archivedEmpty'))
          : null,
        state === 'ready' && sessions.length > 0
          ? h('div', { key: 'list', style: { flex: 1, overflow: 'auto', padding: '4px 8px 12px' } },
            sessions.map((session) => h('div', {
              key: session.id,
              style: {
                display: 'flex', alignItems: 'center', gap: 8, padding: '8px 6px',
                borderBottom: '1px solid var(--dsw-alias-border-l1)',
              },
            }, [
              h('div', { style: { flex: 1, minWidth: 0 } }, [
                h('div', {
                  style: { fontSize: 12, color: 'var(--dsw-alias-label-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
                  title: session.title || session.id,
                }, session.title || session.id),
                h('div', { style: { fontSize: 10, color: 'var(--dsw-alias-label-secondary)', marginTop: 3 } },
                  session.createdAt ? new Date(session.createdAt).toLocaleString() : session.id),
              ]),
              h('button', {
                type: 'button', style: buttonStyle,
                disabled: restoring === session.id,
                onClick: () => restore(session),
              }, restoring === session.id ? t('archivedRestoring') : t('archivedRestore')),
            ]))) : null,
      ])
    }

    function resolveFolderPath(cwd, path) {
      const value = typeof path === 'string' ? path : ''
      if (value.startsWith('/') || /^[A-Za-z]:[/\\]/.test(value) || value.startsWith('\\\\')) return value
      if (typeof cwd !== 'string' || cwd === '') return value
      const separator = /^[A-Za-z]:\\/.test(cwd) ? '\\' : '/'
      return cwd.replace(/[/\\]+$/, '') + separator + value.replace(/^(?:\.?[/\\])+/, '')
    }

    function sessionDirectoryOf(ctx, sessionId) {
      try {
        const sessions = ctx.sessions
        const live = sessions?.binding?.(sessionId)?.session?.projections?.faceOf?.('workingDirectory')?.getSnapshot?.()
        if (typeof live === 'string' && live !== '') return live
        const state = sessions?.list?.getSnapshot?.()
        const values = state?.projectionsBySession?.[sessionId]?.values
        if (values !== undefined) {
          const projected = Reflect.get(values, 'workingDirectory')
          if (typeof projected === 'string') return projected
        }
        const row = state?.byId?.[sessionId]
        if (row !== undefined) {
          const projected = Reflect.get(row.projectionValues ?? {}, 'workingDirectory')
          if (typeof projected === 'string') return projected
          if (typeof row.cwd === 'string') return row.cwd
        }
      } catch {}
      return undefined
    }

    /** Same @path grammar DSH uses for folder picks, with a closed quote for spaces. */
    function folderMention(rawPath) {
      const normalized = String(rawPath ?? '').replace(/\\/g, '/').replace(/\/+$/, '')
      if (normalized === '') return undefined
      const path = normalized + '/'
      if (/[\u0000-\u001f\u007f-\u009f"]/u.test(path)) return undefined
      return /\s/u.test(path) ? `@"${path}"` : `@${path}`
    }

    function folderLabel(rawPath) {
      const normalized = String(rawPath ?? '').replace(/\\/g, '/').replace(/\/+$/, '')
      const name = normalized.split('/').filter(Boolean).pop() ?? normalized
      return name ? `${name}/` : normalized
    }

    function folderChatInput(ctx, sessionId) {
      const binding = ctx.sessions?.binding?.(sessionId)
      if (binding === undefined) return undefined
      const input = ctx.conversation?.input?.for?.(binding.ctx)
      if (input === undefined || typeof input.canInsertReferences !== 'function' || typeof input.addReferences !== 'function') return undefined
      const editable = () => ctx.sessions?.binding?.(sessionId) === binding && input.canInsertReferences() === true
      return { input, editable }
    }

    /** The row menu's "add to chat" action for a directory, when available. */
    function folderChatAction(ctx, sessionId, rawPath, t) {
      if (!getSettings().folderToChat || !getSuiteSwitch('folderChat')) return null
      const path = resolveFolderPath(sessionDirectoryOf(ctx, sessionId), rawPath)
      const mention = folderMention(path)
      const current = folderChatInput(ctx, sessionId)
      const enabled = mention !== undefined && current !== undefined && current.editable()
      return {
        id: 'addFolderToChat',
        label: t('addFolderToChat'),
        disabled: !enabled,
        onSelect: () => {
          if (mention === undefined || current === undefined || !current.editable()
            || !current.input.addReferences([{
              source: 'reference', ref: mention, label: folderLabel(path),
              appearance: 'folder', clipboardText: mention,
            }])) return
          current.input.focus()
        },
      }
    }

    function validEntryName(name) {
      if (typeof name !== 'string' || name.length === 0 || name.length > 255) return false
      if (name === '.' || name === '..') return false
      if (/[\u0000-\u001f/\\]/u.test(name)) return false
      if (/[. ]$/u.test(name)) return false
      return true
    }

    async function postJson(url, body) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(15000) : undefined,
      })
      const value = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(value.error || String(response.status))
      return value
    }

    const dialogStyle = {
      position: 'fixed', inset: 0, zIndex: 2147483006,
      background: 'var(--dsw-alias-bg-mask-1)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }
    const dialogCardStyle = {
      width: 'min(360px, calc(100vw - 32px))', boxSizing: 'border-box', padding: 18,
      borderRadius: 'var(--dsw-radius-lg)', border: '1px solid var(--dsw-alias-border-l2)',
      background: 'var(--dsw-alias-bg-overlay)', color: 'var(--dsw-alias-label-primary)',
      boxShadow: 'var(--dsw-elevation-prominent)', fontFamily: 'var(--dsw-font-family)',
    }
    const dialogButtonStyle = (primary) => ({
      padding: '7px 14px', font: 'inherit', fontSize: 12, cursor: 'pointer',
      borderRadius: 'var(--dsw-radius-sm)',
      border: '1px solid var(--dsw-alias-border-l2)',
      background: primary ? 'var(--dsw-alias-button-primary-fill)' : 'transparent',
      color: primary ? 'var(--dsw-alias-label-primary-foreground)' : 'var(--dsw-alias-label-primary)',
    })

    /** A compact dropdown used by both the top "New" button and each row's "⋯". */
    function MenuButton(props) {
      const { label, title, items, triggerStyle, rootStyle } = props
      const [open, setOpen] = useState(false)
      const [placement, setPlacement] = useState(null)
      const rootRef = useRef(null)
      const triggerRef = useRef(null)
      const menuRef = useRef(null)
      const place = () => {
        const trigger = triggerRef.current
        const menu = menuRef.current
        if (trigger === null) return
        const rect = trigger.getBoundingClientRect()
        const width = menu ? menu.offsetWidth : 164
        const height = menu ? menu.offsetHeight : 120
        const viewportW = window.innerWidth || document.documentElement.clientWidth || 1024
        const viewportH = window.innerHeight || document.documentElement.clientHeight || 768
        const left = Math.min(Math.max(8, rect.right - width), Math.max(8, viewportW - width - 8))
        const below = rect.bottom + 2
        const above = rect.top - height - 2
        const top = below + height <= viewportH - 8 || below < 8 ? below : Math.max(8, above)
        setPlacement({ left, top })
      }
      const focusItem = (index) => {
        const menu = menuRef.current
        if (menu === null) return
        const nodes = Array.from(menu.querySelectorAll('[role="menuitem"]:not([disabled])'))
        if (nodes.length === 0) return
        const next = ((index % nodes.length) + nodes.length) % nodes.length
        nodes[next].focus()
      }
      useEffect(() => {
        if (!open) { setPlacement(null); return undefined }
        place()
        focusItem(0)
        function onPointerDown(event) {
          if (rootRef.current !== null && !rootRef.current.contains(event.target)) setOpen(false)
        }
        function onKeyDown(event) {
          if (event.key === 'Escape') {
            event.stopPropagation()
            setOpen(false)
            triggerRef.current?.focus()
          }
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        window.addEventListener('resize', place)
        document.addEventListener('scroll', place, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
          window.removeEventListener('resize', place)
          document.removeEventListener('scroll', place, true)
        }
      }, [open])
      const itemStyle = (disabled) => ({
        display: 'block', width: '100%', boxSizing: 'border-box',
        padding: '6px 10px', border: 0, borderRadius: 'var(--dsw-radius-xs)',
        background: 'transparent', color: 'var(--dsw-alias-label-primary)',
        textAlign: 'left', cursor: disabled ? 'default' : 'pointer',
        font: 'inherit', fontSize: 12, whiteSpace: 'nowrap', opacity: disabled ? 0.5 : 1,
      })
      return h('span', {
        ref: rootRef,
        style: { position: 'relative', display: 'inline-flex', ...(rootStyle || {}) },
      }, [
        h('button', {
          ref: triggerRef,
          key: 'trigger', type: 'button', title: title || label, 'aria-label': title || label,
          'aria-haspopup': 'menu', 'aria-expanded': open,
          style: triggerStyle,
          onClick: (event) => { event.stopPropagation(); setOpen((value) => !value) },
          onKeyDown: (event) => {
            if (event.key === 'ArrowDown' || event.key === 'Down') {
              event.preventDefault()
              event.stopPropagation()
              setOpen(true)
            }
          },
        }, label),
        open
          ? h('div', {
            ref: menuRef, key: 'menu', role: 'menu',
            style: {
              position: 'fixed',
              left: placement ? placement.left : 0,
              top: placement ? placement.top : 0,
              visibility: placement ? 'visible' : 'hidden',
              zIndex: 2147483000, minWidth: 148, maxWidth: 260, maxHeight: '60vh', overflowY: 'auto',
              boxSizing: 'border-box', padding: 4,
              borderRadius: 'var(--dsw-radius-sm)', border: '1px solid var(--dsw-alias-border-l2)',
              background: 'var(--dsw-alias-bg-overlay)', color: 'var(--dsw-alias-label-primary)',
              boxShadow: 'var(--dsw-elevation-prominent)', fontFamily: 'var(--dsw-font-family)',
            },
            onKeyDown: (event) => {
              const nodes = menuRef.current
                ? Array.from(menuRef.current.querySelectorAll('[role="menuitem"]:not([disabled])')) : []
              const current = nodes.indexOf(document.activeElement)
              if (event.key === 'ArrowDown' || event.key === 'Down') {
                event.preventDefault(); focusItem(current + 1)
              } else if (event.key === 'ArrowUp' || event.key === 'Up') {
                event.preventDefault(); focusItem(current - 1)
              } else if (event.key === 'Home') {
                event.preventDefault(); focusItem(0)
              } else if (event.key === 'End') {
                event.preventDefault(); focusItem(nodes.length - 1)
              } else if (event.key === 'Tab') {
                setOpen(false)
                triggerRef.current?.focus()
              }
            },
          }, items.map((item) => h('button', {
            key: item.id, type: 'button', role: 'menuitem', disabled: item.disabled,
            'aria-label': item.label, tabIndex: -1,
            style: itemStyle(item.disabled),
            onClick: (event) => {
              event.stopPropagation()
              setOpen(false)
              if (!item.disabled && typeof item.onSelect === 'function') item.onSelect()
            },
          }, item.label)))
          : null,
      ])
    }

    /** Shared modal for create / rename (name input) and delete (confirmation). */
    function EntryDialog(props) {
      const { t, mode, initialName, busy, error, onSubmit, onCancel } = props
      const [name, setName] = useState(mode === 'rename' ? (initialName || '') : '')
      const inputRef = useRef(null)
      const confirmRef = useRef(null)
      const cardRef = useRef(null)
      const busyRef = useRef(busy)
      busyRef.current = busy
      const onCancelRef = useRef(onCancel)
      onCancelRef.current = onCancel
      useEffect(() => {
        const previous = document.activeElement
        if (mode === 'delete') confirmRef.current?.focus()
        else {
          const node = inputRef.current
          if (node !== null) {
            node.focus()
            if (mode === 'rename' && typeof node.select === 'function') node.select()
          }
        }
        const onKey = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            if (!busyRef.current) onCancelRef.current()
          } else if (event.key === 'Tab') {
            const card = cardRef.current
            const list = card ? Array.from(card.querySelectorAll('button, input')).filter((node) => !node.disabled) : []
            if (list.length === 0) return
            const first = list[0]
            const last = list[list.length - 1]
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
          }
        }
        document.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('keydown', onKey, true)
          if (previous && previous !== document.body && typeof previous.focus === 'function' && document.contains(previous)) {
            try { previous.focus() } catch {}
          }
        }
      }, [mode])
      const title = mode === 'new-file' ? t('newFile')
        : mode === 'new-folder' ? t('newFolder')
          : mode === 'rename' ? t('rename') : t('delete')
      const confirm = () => {
        if (busyRef.current) return
        if (mode === 'delete') onSubmit(null)
        else {
          if (!validEntryName(name)) return
          onSubmit(name)
        }
      }
      const nameInvalid = mode !== 'delete' && name !== '' && !validEntryName(name)
      return h('div', {
        style: dialogStyle,
        onClick: () => { if (!busyRef.current) onCancel() },
      }, h('div', {
        ref: cardRef, role: 'dialog', 'aria-modal': 'true', 'aria-label': title,
        style: dialogCardStyle,
        onClick: (event) => event.stopPropagation(),
      }, [
        h('div', { key: 'title', style: { fontSize: 14, fontWeight: 600, marginBottom: 12 } }, title),
        mode === 'delete'
          ? h('div', { key: 'body', style: { fontSize: 13, lineHeight: 1.6, overflowWrap: 'anywhere' } },
            t('deleteConfirm', { name: initialName }))
          : h('label', {
            key: 'body',
            style: { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 },
          }, [
            h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, t('nameLabel')),
            h('input', {
              ref: inputRef, type: 'text', value: name,
              placeholder: t('namePlaceholder'), 'aria-label': t('nameLabel'),
              disabled: busy, 'aria-invalid': nameInvalid || undefined,
              style: {
                width: '100%', boxSizing: 'border-box', padding: '8px 10px',
                borderRadius: 'var(--dsw-radius-sm)', border: '1px solid var(--dsw-alias-border-l2)',
                background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
                caretColor: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: 13,
              },
              onChange: (event) => setName(event.currentTarget.value),
              onKeyDown: (event) => {
                if (event.key === 'Enter') { event.preventDefault(); confirm() }
              },
            }),
            nameInvalid ? h('span', {
              role: 'alert', style: { fontSize: 11, color: 'var(--dsw-alias-state-error-primary)' },
            }, t('invalidName')) : null,
          ]),
        error
          ? h('div', {
            key: 'error', role: 'alert',
            style: { marginTop: 10, fontSize: 12, lineHeight: 1.5, color: 'var(--dsw-alias-state-error-primary)', overflowWrap: 'anywhere' },
          }, error)
          : null,
        h('div', { key: 'actions', style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 } }, [
          h('button', {
            key: 'cancel', type: 'button', disabled: busy,
            style: dialogButtonStyle(false),
            onClick: onCancel,
          }, t('cancel')),
          h('button', {
            ref: confirmRef, key: 'ok', type: 'button', disabled: busy || (mode !== 'delete' && !validEntryName(name)),
            style: dialogButtonStyle(true),
            onClick: confirm,
          }, busy ? t('busy') : t('confirm')),
        ]),
      ]))
    }

    /** Confirmation dialog for a delete launched from a context-menu action. */
    function DeleteOverlay(props) {
      const { t } = props
      const request = useSyncExternalStore(subscribeDelete, getDelete, getDelete)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const busyRef = useRef(false)
      useEffect(() => { setError('') }, [request])
      if (request === null) return null
      const submit = async () => {
        if (busyRef.current) return
        busyRef.current = true
        setBusy(true)
        setError('')
        try {
          await postJson(DELETE_PATH, { path: request.path })
          bumpTree()
          emitDelete(null)
        } catch (err) {
          setError(t('deleteFailed', { error: err instanceof Error ? err.message : String(err) }))
        } finally {
          busyRef.current = false
          setBusy(false)
        }
      }
      return h(EntryDialog, {
        t, mode: 'delete', initialName: request.name, busy, error,
        onSubmit: submit,
        onCancel: () => { if (!busyRef.current) emitDelete(null) },
      })
    }

    /** The body of the custom rightbar tab: one directory level of the chosen folder. */
    function FolderTree(props) {
      const { ctx, t } = props
      const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
      const menu = typeof props.useContextMenu === 'function' ? props.useContextMenu() : null
      const settings = useFolderSettings()
      useSyncExternalStore(subscribeSuiteSwitches, getSuiteSwitches, getSuiteSwitches)
      const info = typeof props.useTabInfo === 'function' ? props.useTabInfo() : undefined
      const params = (info && info.tab && info.tab.navigation && info.tab.navigation.params) || {}
      const root = params.path || ''
      const [path, setPath] = useState(root)
      const currentDirectoryTarget = menu !== null && sessionId !== ''
        ? { kind: 'directory', value: { sessionId, path } }
        : undefined
      const currentTriggerProps = menu !== null
        ? menu.getTriggerProps(currentDirectoryTarget)
        : {}
      const [entries, setEntries] = useState([])
      const [state, setState] = useState('loading')
      const [loadError, setLoadError] = useState('')
      const [serverTruncated, setServerTruncated] = useState(false)
      const [revision, setRevision] = useState(0)
      const [dialog, setDialog] = useState(null)
      const [busy, setBusy] = useState(false)
      const [notice, setNotice] = useState('')
      const [dialogError, setDialogError] = useState('')
      const busyRef = useRef(false)
      const treeVersion = useSyncExternalStore(subscribeTree, getTreeRevision, getTreeRevision)
      const liveTimerRef = useRef(null)
      const liveSeqRef = useRef(0)

      useEffect(() => { setPath(root) }, [root])

      useEffect(() => {
        if (typeof path !== 'string' || path.length === 0) { setState('error'); setLoadError(''); return undefined }
        const controller = new AbortController()
        setState('loading')
        setLoadError('')
        setServerTruncated(false)
        fetch('/api/local-suite/folder-list?path=' + encodeURIComponent(path), { signal: controller.signal })
          .then(async (response) => {
            const value = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error(value.error || String(response.status))
            return value
          })
          .then((value) => {
            setEntries(Array.isArray(value.entries) ? value.entries : [])
            setServerTruncated(value.truncated === true)
            setState('ready')
          })
          .catch((error) => {
            if (controller.signal.aborted) return
            setEntries([])
            setLoadError(error instanceof Error ? error.message : String(error))
            setState('error')
          })
        return () => { controller.abort() }
      }, [ctx, path, revision, treeVersion])

      // External mkdir/rename/delete inside the open folder refreshes the list in
      // place without clearing the rows or flashing a loading state.
      useEffect(() => {
        liveSeqRef.current += 1
        clearTimeout(liveTimerRef.current)
        liveTimerRef.current = null
      }, [path])
      useEffect(() => () => clearTimeout(liveTimerRef.current), [])
      suite.liveWatch.useLiveDirWatch(path, () => {
        if (liveTimerRef.current !== null) clearTimeout(liveTimerRef.current)
        liveTimerRef.current = setTimeout(() => {
          liveTimerRef.current = null
          const seq = ++liveSeqRef.current
          fetch('/api/local-suite/folder-list?path=' + encodeURIComponent(path))
            .then(async (response) => {
              const value = await response.json().catch(() => ({}))
              if (!response.ok) throw new Error(value.error || String(response.status))
              return value
            })
            .then((value) => {
              if (seq !== liveSeqRef.current) return
              const next = Array.isArray(value.entries) ? value.entries : []
              setEntries((previous) => {
                if (previous.length === next.length) {
                  let same = true
                  for (let i = 0; i < next.length; i += 1) {
                    if (previous[i].name !== next[i].name || previous[i].type !== next[i].type || previous[i].size !== next[i].size) {
                      same = false
                      break
                    }
                  }
                  if (same) return previous
                }
                return next
              })
              setServerTruncated(value.truncated === true)
              setLoadError('')
              setState('ready')
            })
            .catch(() => {})
        }, 150)
      })

      const join = (name) => path.replace(/[\\/]+$/, '') + (path.includes('\\') ? '\\' : '/') + name
      const parent = () => {
        const trimmed = path.replace(/[\\/]+$/, '')
        const cut = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
        if (cut < 0) return
        const next = trimmed.slice(0, cut)
        if (next === '') setPath(trimmed.slice(0, 1))
        else if (/^[A-Za-z]:$/.test(next)) setPath(next + (trimmed.includes('\\') ? '\\' : '/'))
        else setPath(next)
      }
      const open = (entry) => {
        if (entry.type === 'directory') setPath(join(entry.name))
      }
      const beginDialog = (mode, entry) => {
        if (busyRef.current || !settings.opsEnabled) return
        setNotice('')
        setDialogError('')
        setDialog({
          mode,
          path: entry ? join(entry.name) : path,
          name: entry ? String(entry.name) : '',
        })
      }
      const closeDialog = () => {
        if (busyRef.current) return
        setDialog(null)
        setDialogError('')
      }
      const submitDialog = async (name) => {
        if (busyRef.current || dialog === null) return
        const pendingDialog = dialog
        busyRef.current = true
        setBusy(true)
        setNotice('')
        setDialogError('')
        try {
          if (pendingDialog.mode === 'new-file' || pendingDialog.mode === 'new-folder') {
            await postJson(CREATE_PATH, {
              parent: pendingDialog.path,
              name,
              type: pendingDialog.mode === 'new-folder' ? 'directory' : 'file',
            })
            setNotice(t('created'))
          } else if (pendingDialog.mode === 'rename') {
            await postJson(RENAME_PATH, { path: pendingDialog.path, name })
            setNotice(t('renamed'))
          } else {
            await postJson(DELETE_PATH, { path: pendingDialog.path })
            setNotice(t('deleted'))
          }
          setDialog(null)
          setDialogError('')
          setRevision((value) => value + 1)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          const failed = pendingDialog.mode === 'rename' ? t('renameFailed', { error: message })
            : pendingDialog.mode === 'delete' ? t('deleteFailed', { error: message })
              : t('createFailed', { error: message })
          // Shown inside the still-open dialog: the tree's notice row sits
          // behind the modal overlay and could never be read there.
          setDialogError(failed)
        } finally {
          busyRef.current = false
          setBusy(false)
        }
      }
      const filtered = settings.showHidden
        ? entries
        : entries.filter((entry) => !String(entry.name).startsWith('.'))
      const sorted = sortEntries(filtered, settings.sort)
      const shown = sorted.slice(0, settings.maxEntries)
      const limited = sorted.length > shown.length
      const rowStyle = {
        display: 'flex', alignItems: 'center', gap: 8,
        padding: settings.compact ? '1px 2px' : '4px 2px',
        cursor: 'pointer', color: 'var(--dsw-alias-label-primary)',
        fontSize: settings.compact ? 11 : 12,
        lineHeight: settings.compact ? 1.35 : 1.5,
      }
      const toolButtonStyle = {
        display: 'inline-flex', alignItems: 'center', gap: 3,
        padding: '2px 6px', font: 'inherit', fontSize: 11, cursor: 'pointer',
        border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs)',
        background: 'transparent', color: 'var(--dsw-alias-label-secondary)',
      }
      const rowActionStyle = {
        padding: '0 4px', font: 'inherit', fontSize: 12, cursor: 'pointer',
        border: 0, borderRadius: 'var(--dsw-radius-xs)', background: 'transparent',
        color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.4,
      }
      return h('div', {
        style: { boxSizing: 'border-box', padding: '8px 10px', overflow: 'auto', height: '100%', fontFamily: 'var(--dsw-font-family)' },
        'data-local-suite-folder': '',
      },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 } },
          path !== root ? h('button', {
            type: 'button', onClick: parent,
            style: { border: 0, background: 'transparent', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', font: 'inherit' },
          }, '← ' + t('up')) : null,
          h('span', {
            style: { color: 'var(--dsw-alias-label-secondary)', fontSize: 12, overflowWrap: 'anywhere', cursor: 'context-menu' },
            ...currentTriggerProps,
          },
            path === root ? (params.title || path) : path.split(/[\\/]/).filter(Boolean).pop()),
        ),
        settings.opsEnabled && state === 'ready'
          ? h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', marginBottom: 6 } },
            h(MenuButton, {
              label: '＋ ' + t('new'),
              title: t('new'),
              triggerStyle: toolButtonStyle,
              items: (() => {
                const items = [
                  { id: 'new-file', label: t('newFile'), onSelect: () => beginDialog('new-file', null) },
                  { id: 'new-folder', label: t('newFolder'), onSelect: () => beginDialog('new-folder', null) },
                ]
                const chat = folderChatAction(ctx, sessionId, path, t)
                if (chat !== null) items.push({ ...chat, label: t('addCurrentFolderToChat') })
                return items
              })(),
            }))
          : null,
        notice
          ? h('div', {
            key: 'notice', role: 'alert',
            style: { fontSize: 11, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)', marginBottom: 4, overflowWrap: 'anywhere' },
          }, notice)
          : null,
        state === 'loading' ? h('div', { style: rowStyle }, t('loading')) : null,
        state === 'error'
          ? h('div', { style: rowStyle }, t('openFailed') + (loadError ? ' · ' + loadError : ''))
          : null,
        state === 'ready' && filtered.length === 0 ? h('div', { style: rowStyle }, t('empty')) : null,
        ...(state === 'ready' ? shown : []).map((entry) => {
          const entryPath = join(entry.name)
          const target = menu !== null && sessionId !== ''
            ? {
              kind: entry.type === 'directory' ? 'directory' : 'file',
              value: { sessionId, path: entryPath },
            }
            : undefined
          const keyboardOpen = (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return
            // Keys pressed on the row's own "⋯" button belong to that button.
            if (event.target !== event.currentTarget) return
            event.preventDefault()
            open(entry)
          }
          const interactive = entry.type === 'directory'
          const triggerProps = menu !== null
            ? menu.getTriggerProps(target, interactive ? { onKeyDown: keyboardOpen } : {})
            : {}
          if (!interactive) triggerProps.tabIndex = -1
          else if (triggerProps.tabIndex === undefined) triggerProps.tabIndex = 0
          return h('div', {
            key: entry.name, role: interactive ? 'button' : undefined, 'data-kind': entry.type,
            'data-entry': entry.name,
            style: { ...rowStyle, cursor: interactive ? 'pointer' : 'default' },
            ...triggerProps,
            onKeyDown: interactive ? (triggerProps.onKeyDown ?? keyboardOpen) : triggerProps.onKeyDown,
            onClick: interactive ? () => open(entry) : undefined,
          },
          h('span', { 'aria-hidden': 'true' }, entry.type === 'directory' ? '📁' : '📄'),
          h('span', { style: { minWidth: 0, overflowWrap: 'anywhere' } }, entry.name),
          settings.showSize && entry.type !== 'directory' && formatSize(entry.size)
            ? h('span', {
              style: {
                marginLeft: 'auto', color: 'var(--dsw-alias-label-secondary)',
                fontSize: settings.compact ? 10 : 11,
              },
            }, formatSize(entry.size))
            : null,
          settings.opsEnabled
            ? h(MenuButton, {
              key: 'ops',
              label: '⋯',
              title: t('actions'),
              triggerStyle: rowActionStyle,
              rootStyle: { marginLeft: settings.showSize && entry.type !== 'directory' ? 0 : 'auto' },
              items: (() => {
                const items = [
                  { id: 'rename', label: t('rename'), onSelect: () => beginDialog('rename', entry) },
                  { id: 'delete', label: t('delete'), onSelect: () => beginDialog('delete', entry) },
                ]
                if (entry.type === 'directory') {
                  const chat = folderChatAction(ctx, sessionId, entryPath, t)
                  if (chat !== null) items.push(chat)
                }
                return items
              })(),
            })
            : null,
          )
        }),
        state === 'ready' && shown.length > 0
          ? h('div', {
            style: { ...rowStyle, cursor: 'default', color: 'var(--dsw-alias-label-secondary)', marginTop: 4 },
          }, t('status', { shown: shown.length, total: filtered.length }))
          : null,
        state === 'ready' && limited
          ? h('div', {
            style: { ...rowStyle, cursor: 'default', color: 'var(--dsw-alias-label-secondary)' },
          }, t('truncated', { limit: settings.maxEntries }))
          : null,
        state === 'ready' && serverTruncated
          ? h('div', {
            style: { ...rowStyle, cursor: 'default', color: 'var(--dsw-alias-label-secondary)' },
          }, t('truncatedServer'))
          : null,
        dialog
          ? h(EntryDialog, {
            key: 'dialog',
            t,
            mode: dialog.mode,
            initialName: dialog.name,
            busy,
            error: dialogError,
            onSubmit: submitDialog,
            onCancel: closeDialog,
          })
          : null,
      )
    }

    return {
      inject: ['contextMenus', 'conversation', 'sessions', 'sidebarRight', 'slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          const disposers = []
          try {
            disposers.push(ctx.locale.register(NS, dictionaries))
          } catch (error) {
            if (!/already has locale/.test(String(error))) throw error
          }
          return () => { for (const dispose of disposers) dispose() }
        }, 'show-files: dictionaries')
        const t = ctx.locale.bind(NS)

        ctx.slots.inject('contextMenu.icon', () => ctx.slots.register(
          { name: 'contextMenu.icon', key: ICON_KEY },
          () => h(FolderIcon, { size: 16 }),
        ))
        ctx.slots.inject('contextMenu.icon', () => ctx.slots.register(
          { name: 'contextMenu.icon', key: DELETE_ICON_KEY },
          () => h(TrashIcon, { size: 16 }),
        ))
        ctx.slots.inject('shell.overlay', () => ctx.slots.register(
          { name: 'shell.overlay', id: 'local-suite.show-files.delete', order: 322, locale: NS },
          () => h(DeleteOverlay, { t }),
        ))

        if (suite && typeof suite.registerSettingsSection === 'function') {
          const disposeSection = suite.registerSettingsSection({
            id: 'folder-tree',
            order: 10,
            title: () => t('settingsNav'),
            render: (props) => h(FolderSettings, { ...props, t }),
          })
          ctx.effect(() => disposeSection, 'show-files: settings section')
        }

        ctx.inject(['sidebarRightTabs'], (scope) => {
          scope.effect(() => scope.sidebarRightTabs.register({
            id: FOLDER_ID,
            kind: FOLDER_KIND,
            title: () => t('title'),
          }), 'show-files: folder tab type')
          scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register(
            { name: 'sidebar.right.pane.tab', key: FOLDER_ID, locale: NS },
            (slotProps) => h(FolderTree, { ...slotProps, ctx, t }),
          ))
          scope.effect(() => scope.sidebarRightTabs.register({
            id: ARCHIVE_ID,
            kind: ARCHIVE_KIND,
            title: () => t('archivedTitle'),
          }), 'show-files: workspace archives tab type')
          scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register(
            { name: 'sidebar.right.pane.tab', key: ARCHIVE_ID, locale: NS },
            (slotProps) => h(WorkspaceArchives, {
              workspaceId: slotProps.params?.workspaceId,
              path: slotProps.params?.path,
              title: slotProps.params?.title,
              ctx, t,
            }),
          ))
        })

        const services = { sidebarRight: ctx.sidebarRight, ctx }
        const filterStore = archivedFilterStore(ctx)
        if (filterStore !== null) {
          ctx.effect(() => filterStore.subscribe(() => {
            if (filterStore.getSnapshot() !== 'show') clearArchivedScope()
          }), 'show-files: archived scope cleanup')
        }
        ctx.effect(() => ctx.contextMenus.register({
          id: 'local-suite.show-files',
          target: 'workspace',
          order: 190,
          resolve: (target) => [{
            id: 'showFiles',
            label: t('menu'),
            icon: { key: ICON_KEY },
            failureLabel: t('failure'),
            run: () => showWorkspaceFiles(target, services),
          }].filter(() => getSettings().menuEnabled),
        }), 'show-files: workspace menu')
        ctx.effect(() => ctx.contextMenus.register({
          id: 'local-suite.show-workspace-archives',
          target: 'workspace',
          order: 191,
          observe: () => [suiteSwitchStore, ...(filterStore ? [filterStore] : [])],
          resolve: (target) => {
            if (!getSettings().archivedMenuEnabled || !getSuiteSwitch('workspaceArchives')) return []
            const showingArchived = filterStore !== null && filterStore.getSnapshot() !== 'default'
            return [{
              id: showingArchived ? 'hideWorkspaceArchives' : 'showWorkspaceArchives',
              label: showingArchived ? t('hideArchivedMenu') : t('archivedMenu'),
              icon: { key: ICON_KEY },
              failureLabel: t('archivedFailure'),
              run: () => showingArchived ? hideSystemArchivedView(ctx) : showWorkspaceArchives(target, services),
            }]
          },
        }), 'show-files: workspace archives menu')
        // DSH's built-in reference plugin contributes "add to chat" only for
        // the `file` target, so a directory right-click had no such action.
        // Register it on the shared directory target so every directory row —
        // in the built-in workspace tree and in our own folder pane — offers it.
        ctx.effect(() => ctx.contextMenus.register({
          id: 'local-suite.folder-to-chat',
          target: 'directory',
          order: 300,
          observe: () => [ctx.locale, suiteSwitchStore],
          resolve: (target) => {
            if (!getSettings().folderToChat || !getSuiteSwitch('folderChat')) return []
            const path = resolveFolderPath(sessionDirectoryOf(ctx, target.sessionId), target.path)
            const mention = folderMention(path)
            const current = folderChatInput(ctx, target.sessionId)
            return [{
              id: 'addFolderToChat',
              label: t('addFolderToChat'),
              icon: { key: ICON_KEY },
              disabled: mention === undefined || current === undefined || !current.editable(),
              failureLabel: t('addToChatFailed'),
              run: () => {
                if (mention === undefined || current === undefined || !current.editable()
                  || !current.input.addReferences([{
                    source: 'reference', ref: mention, label: folderLabel(path),
                    appearance: 'folder', clipboardText: mention,
                  }])) throw new Error('Folder reference insertion unavailable')
                current.input.focus()
              },
            }]
          },
        }), 'show-files: directory add-to-chat menu')
        // Right-click delete on both directory and file targets. The action
        // opens a confirmation dialog instead of deleting immediately, since
        // removal is recursive and cannot be undone.
        const deleteResolve = (target) => {
          if (!getSettings().deleteEnabled) return []
          const path = resolveFolderPath(sessionDirectoryOf(ctx, target.sessionId), target.path)
          if (typeof path !== 'string' || path === '') return []
          const name = path.replace(/\\/g, '/').replace(/\/+$/, '').split('/').filter(Boolean).pop() || path
          return [{
            id: 'deleteEntry',
            label: t('delete'),
            icon: { key: DELETE_ICON_KEY },
            danger: true,
            failureLabel: t('deleteMenuFailed'),
            run: () => emitDelete({ path, name }),
          }]
        }
        ctx.effect(() => ctx.contextMenus.register({
          id: 'local-suite.delete-directory',
          target: 'directory',
          order: 310,
          observe: () => [ctx.locale],
          resolve: deleteResolve,
        }), 'show-files: directory delete menu')
        ctx.effect(() => ctx.contextMenus.register({
          id: 'local-suite.delete-file',
          target: 'file',
          order: 310,
          observe: () => [ctx.locale],
          resolve: deleteResolve,
        }), 'show-files: file delete menu')
      },
    }
    }

    // ---- feature: file-editor ----
    function make_file_editor(require, suite) {
      const React = require('react')
      const h = React.createElement
      const { useState, useEffect, useMemo, useRef, useSyncExternalStore } = React
      const NS = 'local-suite-file-editor'
      const EDITOR_ID = 'local-suite-editable-file'
      const TEXT_TAB_ID = '@deepseek-ai/dsh-client-ui-sidebar-documentpreview'
      const SETTINGS_KEY = 'dsh-local-suite:file-editor:v1'
      const DEFAULTS = Object.freeze({ enabled: true, scope: 'all', backupOnSave: true, maxMB: 4, previewFirst: true })
      const TEXT_EXT = [
        'txt', 'md', 'markdown', 'mdx', 'json', 'jsonc', 'json5', 'geojson',
        'yaml', 'yml', 'toml', 'ini', 'conf', 'properties', 'csv', 'tsv',
        'env', 'log', 'gitignore', 'dockerfile', 'makefile', 'lock',
      ]
      const CODE_EXT = [
        'html', 'htm', 'svg', 'xml', 'css', 'scss', 'less', 'sass',
        'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'rs', 'go', 'java',
        'c', 'h', 'cpp', 'hpp', 'cs', 'php', 'rb', 'sh', 'bash', 'zsh',
        'ps1', 'bat', 'cmd', 'sql', 'graphql', 'vue', 'svelte',
      ]

      const dictionaries = {
        zh: {
          settingsNav: '文件编辑',
          settingsDesc: '这些选项控制右侧栏打开文本文件后的只读预览与编辑模式，不会改变 DSH 内置的文件树或其他预览器。',
          enabled: '启用可编辑文件预览',
          enabledHint: '关闭后，文本文件继续由 DSH 内置预览器打开。',
          previewFirst: '默认只读预览',
          previewHint: '打开文件时先以只读方式预览，点「编辑」进入可编辑状态后再保存；关闭则打开即可直接编辑。',
          previewMode: '预览（只读）',
          editMode: '编辑中',
          edit: '编辑',
          exitEdit: '退出编辑',
          backToPreview: '返回预览',
          editTitle: '切换到文件编辑模式',
          scope: '可编辑格式范围',
          scopeText: '文本与数据格式',
          scopeAll: '文本 + 代码格式',
          backupOnSave: '保存前生成 .bak 备份',
          backupHint: '每次保存都会在同目录写入一个 .bak 文件，便于回滚。',
          maxMB: '最大可编辑文件大小',
          reset: '恢复默认',
          detected: '识别格式：{type}',
          dirty: '未保存',
          clean: '已保存',
          loading: '读取文件中…',
          save: '保存',
          saving: '保存中…',
          saved: '已保存',
          reload: '重新读取',
          validateJson: 'JSON 格式有误：{error}',
          tooLarge: '文件超过设置的大小上限，未进入编辑模式。',
          failed: '读取失败：{error}',
          saveFailed: '保存失败：{error}',
          conflict: '文件已被其他程序修改，请先重新读取。',
          overwriteSave: '以当前内容覆盖保存',
          undoHint: '按 Ctrl / ⌘ + S 保存',
          previewName: '文件编辑',
        },
        en: {
          settingsNav: 'File editing',
          settingsDesc: 'Configure the read-only preview and edit mode for text files in the right sidebar. DSH’s file tree and other previewers are unchanged.',
          enabled: 'Enable editable file preview',
          enabledHint: 'When off, DSH’s built-in preview handles text files.',
          previewFirst: 'Open in read-only preview first',
          previewHint: 'Open files as a read-only preview and switch to editing with the Edit button; turn off to edit immediately.',
          previewMode: 'Preview (read-only)',
          editMode: 'Editing',
          edit: 'Edit',
          exitEdit: 'Exit edit',
          backToPreview: 'Back to preview',
          editTitle: 'Switch to file editing mode',
          scope: 'Editable formats',
          scopeText: 'Text and data formats',
          scopeAll: 'Text plus code formats',
          backupOnSave: 'Create a .bak before saving',
          backupHint: 'Write a sibling .bak file on every save so you can roll back.',
          maxMB: 'Maximum editable file size',
          reset: 'Restore defaults',
          detected: 'Detected: {type}',
          dirty: 'Unsaved',
          clean: 'Saved',
          loading: 'Loading file…',
          save: 'Save',
          saving: 'Saving…',
          saved: 'Saved',
          reload: 'Reload',
          validateJson: 'Invalid JSON: {error}',
          tooLarge: 'The file exceeds the configured size limit and was not opened for editing.',
          failed: 'Read failed: {error}',
          saveFailed: 'Save failed: {error}',
          conflict: 'The file changed elsewhere. Reload before saving.',
          overwriteSave: 'Overwrite with current text',
          undoHint: 'Press Ctrl / ⌘ + S to save',
          previewName: 'File editor',
        },
      }

      function normalizeEditorSettings(raw) {
        const value = raw !== null && typeof raw === 'object' ? raw : {}
        const max = Number(value.maxMB)
        return {
          enabled: value.enabled !== false,
          scope: value.scope === 'text' ? 'text' : 'all',
          backupOnSave: value.backupOnSave !== false,
          previewFirst: value.previewFirst !== false,
          maxMB: Number.isFinite(max) ? Math.max(1, Math.min(8, Math.round(max))) : DEFAULTS.maxMB,
        }
      }
      function readEditorSettings() {
        try {
          const raw = localStorage.getItem(SETTINGS_KEY)
          return normalizeEditorSettings(raw === null ? null : JSON.parse(raw))
        } catch {
          return { ...DEFAULTS }
        }
      }
      let editorSettings = null
      const editorListeners = new Set()
      function getEditorSettings() {
        if (editorSettings === null) editorSettings = readEditorSettings()
        return editorSettings
      }
      function subscribeEditorSettings(listener) {
        editorListeners.add(listener)
        return () => { editorListeners.delete(listener) }
      }
      function commitEditorSettings(patch) {
        const next = normalizeEditorSettings({ ...getEditorSettings(), ...patch })
        editorSettings = next
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)) } catch {}
        for (const listener of [...editorListeners]) {
          try { listener() } catch {}
        }
        return next
      }
      function useEditorSettings() {
        return useSyncExternalStore(subscribeEditorSettings, getEditorSettings, getEditorSettings)
      }

      function partsOfAddress(address) {
        try {
          const body = String(address).slice('dsh-resource://file/'.length).split(/[?#]/)[0]
          const [scope, ...rest] = body.split('/')
          if (scope !== 'session') return null
          const [, ...segments] = rest
          const path = segments.map(decodeURIComponent).join('/')
          return { path, name: path.slice(path.lastIndexOf('/') + 1) }
        } catch {
          return null
        }
      }

      function detectType(name) {
        const extension = String(name).split('.').pop().toLowerCase()
        if (['md', 'markdown', 'mdx'].includes(extension)) return 'Markdown'
        if (['json', 'jsonc', 'json5', 'geojson'].includes(extension)) return 'JSON'
        if (['yaml', 'yml'].includes(extension)) return 'YAML'
        if (['toml', 'ini', 'conf', 'properties', 'env'].includes(extension)) return '配置'
        if (['csv', 'tsv'].includes(extension)) return '表格文本'
        if (['html', 'htm', 'svg', 'xml', 'vue', 'svelte'].includes(extension)) return 'HTML / XML'
        if (['css', 'scss', 'less', 'sass'].includes(extension)) return 'CSS'
        if (['js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx'].includes(extension)) return 'JavaScript / TypeScript'
        if (extension === 'py') return 'Python'
        if (['sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd'].includes(extension)) return 'Shell'
        if (extension === 'sql') return 'SQL'
        return extension === String(name).toLowerCase() ? name : extension.toUpperCase() || '纯文本'
      }

      function validateText(text, name, t) {
        if (!/\.(json|geojson)$/i.test(String(name)) || text.trim() === '') return ''
        try {
          JSON.parse(text)
          return ''
        } catch (error) {
          return t('validateJson', { error: error instanceof Error ? error.message : String(error) })
        }
      }

      // Unsaved drafts survive tab switches: the shared document preview remounts a
      // renderer body when its tab is shown again, so React state alone is lost.
      // Keyed per tab (not per file) so two tabs viewing the same file never
      // overwrite each other's edits; released when the tab's lifetime signal aborts.
      const editorDrafts = new Map()
      // Viewer-switch controls captured from the native document preview body,
      // keyed by tab id. They let the "编辑" toolbar button switch this tab to
      // the file editor and let the editor return to the format-native preview.
      const viewerControls = new Map()
      function viewerControlKey(sessionId, tabId) {
        return tabId === undefined || tabId === null ? null : String(sessionId ?? '') + ':' + String(tabId)
      }
      function getViewerControl(sessionId, tabId) {
        const key = viewerControlKey(sessionId, tabId)
        return key === null ? undefined : viewerControls.get(key)
      }

      function EditableFileBody(props) {
        const { t, content, resourceAddress, scrollportRef, useTabInfo, sessionId } = props
        const settings = useEditorSettings()
        const tabInfo = typeof useTabInfo === 'function' ? useTabInfo() : null
        const tab = tabInfo && tabInfo.tab ? tabInfo.tab : null
        const draftKey = tab && tab.id !== undefined && tab.id !== null
          ? 'tab:' + String(sessionId ?? '') + ':' + String(tab.id)
          : 'address:' + String(resourceAddress)
        const parts = useMemo(() => partsOfAddress(resourceAddress), [resourceAddress])
        const type = parts ? detectType(parts.name) : '文本'
        const revision = content !== null && typeof content === 'object' && content.kind === 'renderer'
          && Number.isFinite(content.revision)
          ? content.revision
          : null
        const held = revision === null ? null : editorDrafts.get(draftKey)
        // Switching viewers bumps the document revision; keep a draft with
        // unsaved edits across that round trip instead of reloading from disk.
        const restored = held && held.address === resourceAddress
          && (held.revision === revision || held.text !== held.original) ? held : null
        const manualEditor = getViewerControl(sessionId, tab?.id)?.manualEditor === true
        const [text, setText] = useState(restored ? restored.text : '')
        const [original, setOriginal] = useState(restored ? restored.original : '')
        const [version, setVersion] = useState(restored ? restored.version : null)
        const [file, setFile] = useState(restored ? restored.file : null)
        const [state, setState] = useState(restored ? 'ready' : 'loading')
        const [notice, setNotice] = useState('')
        const [noticeKind, setNoticeKind] = useState('info')
        const [saving, setSaving] = useState(false)
        const [conflictInfo, setConflictInfo] = useState(null)
        const [editing, setEditing] = useState(
          restored ? restored.editing === true : (manualEditor || !settings.previewFirst),
        )
        const editingRef = useRef(editing)
        editingRef.current = editing
        const loadedRevisionRef = useRef(restored ? restored.revision : null)
        const savingRef = useRef(false)
        const mountedRef = useRef(false)
        useEffect(() => {
          mountedRef.current = true
          return () => { mountedRef.current = false }
        }, [])
        // Latest editor text, so an in-flight save never rolls the draft back to
        // the text that was submitted while the user kept typing.
        const textRef = useRef(text)
        textRef.current = text
        const gutterRef = useRef(null)
        const areaRef = useRef(null)
        const originalRef = useRef(original)
        originalRef.current = original
        const versionRef = useRef(version)
        versionRef.current = version
        const refreshRunningRef = useRef(false)
        const refreshAgainRef = useRef(false)
        const liveSyncRef = useRef(null)
        const dirty = text !== original
        const issue = validateText(text, parts?.name ?? '', t)
        const tooLarge = file !== null && file.size !== null && file.size > settings.maxMB * 1024 * 1024

        useEffect(() => {
          if (typeof scrollportRef !== 'function') return undefined
          scrollportRef(areaRef.current)
          return () => scrollportRef(null)
        }, [scrollportRef, editing, state])

        useEffect(() => {
          if (editing && state === 'ready' && areaRef.current && typeof areaRef.current.focus === 'function') {
            areaRef.current.focus()
          }
        }, [editing, state])

        // Release this tab's draft when the tab closes.
        useEffect(() => {
          const signal = tab ? tab.signal : null
          if (!signal || typeof signal.addEventListener !== 'function') return undefined
          const forget = () => { editorDrafts.delete(draftKey) }
          if (signal.aborted) { forget(); return undefined }
          signal.addEventListener('abort', forget, { once: true })
          return () => signal.removeEventListener('abort', forget)
        }, [tab, draftKey])

        useEffect(() => {
          if (revision === null) {
            setState('error')
            setNoticeKind('error')
            setNotice(t('failed', { error: 'the preview did not provide a document revision' }))
            content.failed()
            return undefined
          }
          // A draft with unsaved edits is kept, but the preview store still needs
          // a loaded/failed callback or it stays stuck in `loading` forever.
          const draft = editorDrafts.get(draftKey)
          if (draft && draft.address === resourceAddress
            && (draft.revision === revision || draft.text !== draft.original)) {
            loadedRevisionRef.current = draft.revision ?? revision
            versionRef.current = draft.version ?? null
            originalRef.current = draft.original
            textRef.current = draft.text
            if (draft.version !== null && draft.version !== undefined) content.loaded(draft.version)
            else content.failed()
            return undefined
          }
          let cancelled = false
          setState('loading')
          setNotice('')
          setConflictInfo(null)
          fetch('/api/local-suite/session-file?address=' + encodeURIComponent(resourceAddress))
            .then((response) => response.json().catch(() => ({})).then((value) => response.ok ? value : Promise.reject(new Error(value.error || String(response.status)))))
            .then((value) => {
              if (cancelled) return
              versionRef.current = value.version
              originalRef.current = value.content
              const next = {
                address: resourceAddress, revision, text: value.content, original: value.content,
                version: value.version, file: value, state: 'ready', editing: editingRef.current,
              }
              loadedRevisionRef.current = revision
              editorDrafts.set(draftKey, next)
              setText(value.content)
              setOriginal(value.content)
              setVersion(value.version)
              setFile(value)
              setState('ready')
              content.loaded(value.version)
            })
            .catch((error) => {
              if (cancelled) return
              editorDrafts.delete(draftKey)
              setState('error')
              setNoticeKind('error')
              setNotice(t('failed', { error: error instanceof Error ? error.message : String(error) }))
              content.failed()
            })
          return () => { cancelled = true }
        }, [revision, resourceAddress, draftKey, t])

        // Soft reconciliation from disk: clean previews update silently, dirty
        // drafts keep their edits and surface a conflict banner with choices.
        async function performLiveRefresh(force = false) {
          if (savingRef.current) return
          if (refreshRunningRef.current) { refreshAgainRef.current = true; return }
          refreshRunningRef.current = true
          try {
            do {
              refreshAgainRef.current = false
              let value
              try {
                const response = await fetch('/api/local-suite/session-file?address=' + encodeURIComponent(resourceAddress))
                value = await response.json().catch(() => ({}))
                if (!response.ok) continue
              } catch { continue }
              if (!mountedRef.current) return
              const nextVersion = value.version ?? null
              if (!force && nextVersion !== null && nextVersion === versionRef.current) continue
              const currentDirty = textRef.current !== originalRef.current
              const sameBody = value.content === originalRef.current
              if (force || !currentDirty) {
                const draftRevision = loadedRevisionRef.current ?? revision
                textRef.current = value.content
                originalRef.current = value.content
                versionRef.current = nextVersion
                setText(value.content)
                setOriginal(value.content)
                setVersion(nextVersion)
                setFile(value)
                setState('ready')
                setConflictInfo(null)
                if (!force) {
                  setNoticeKind('info')
                  setNotice('')
                }
                if (draftRevision !== null) {
                  editorDrafts.set(draftKey, {
                    address: resourceAddress, revision: draftRevision, text: value.content,
                    original: value.content, version: nextVersion, file: value,
                    state: 'ready', editing: editingRef.current,
                  })
                }
                content.loaded(nextVersion)
              } else if (sameBody) {
                // Only metadata version moved (e.g. touch); keep edits and rebase version.
                versionRef.current = nextVersion
                setVersion(nextVersion)
                setConflictInfo(null)
                if (loadedRevisionRef.current !== null) {
                  const held = editorDrafts.get(draftKey)
                  if (held && held.address === resourceAddress) {
                    editorDrafts.set(draftKey, { ...held, version: nextVersion })
                  }
                }
                content.loaded(nextVersion)
              } else {
                // Real external edit while user has unsaved changes: preserve draft.
                setConflictInfo({ version: nextVersion, content: value.content })
                content.loaded(nextVersion)
              }
            } while (refreshAgainRef.current && mountedRef.current)
          } finally {
            refreshRunningRef.current = false
          }
        }
        liveSyncRef.current = performLiveRefresh
        const liveFilePath = typeof file?.path === 'string' ? file.path : ''
        suite.liveWatch.useLiveFileWatch(liveFilePath, () => { liveSyncRef.current?.() })

        function reloadFromDisk() {
          void performLiveRefresh(true)
        }

        function overwriteConflictSave() {
          const targetVersion = conflictInfo !== null ? conflictInfo.version : undefined
          setConflictInfo(null)
          void save(targetVersion)
        }

        function changeText(next) {
          setText(next)
          if (restored !== null || state === 'ready') {
            const revisionOfDraft = loadedRevisionRef.current
            if (revisionOfDraft !== null) {
              editorDrafts.set(draftKey, {
                address: resourceAddress, revision: revisionOfDraft, text: next,
                original, version, file, state: 'ready', editing: editingRef.current,
              })
            }
          }
        }

        function startEdit() {
          if (state !== 'ready' || tooLarge) return
          setEditing(true)
          setNotice('')
          setNoticeKind('info')
        }

        function stopEdit() {
          setEditing(false)
          setText(original)
          setNotice('')
          setNoticeKind('info')
          const revisionOfDraft = loadedRevisionRef.current
          if (revisionOfDraft !== null) {
            editorDrafts.set(draftKey, {
              address: resourceAddress, revision: revisionOfDraft, text: original, original,
              version, file, state: 'ready', editing: false,
            })
          }
        }

        async function save(explicitVersion) {
          if (!editing || savingRef.current || state !== 'ready' || tooLarge || !dirty || issue) return
          savingRef.current = true
          setSaving(true)
          setNotice('')
          // Capture the submitted text: the user may keep typing while the request is in flight.
          const submitted = textRef.current
          const baseVersion = explicitVersion !== undefined ? explicitVersion : versionRef.current
          const submittedRevision = revision
          try {
            const response = await fetch('/api/local-suite/session-file-save', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                address: resourceAddress,
                content: submitted,
                version: baseVersion,
                backup: settings.backupOnSave,
              }),
            })
            const value = await response.json().catch(() => ({}))
            if (!response.ok) {
              if (response.status === 409) throw new Error(t('conflict'))
              throw new Error(value.error || String(response.status))
            }
            const savedVersion = value.version
            versionRef.current = savedVersion
            originalRef.current = submitted
            setConflictInfo(null)
            const sameRevision = loadedRevisionRef.current === submittedRevision
            if (sameRevision && mountedRef.current) {
              loadedRevisionRef.current = submittedRevision
              editorDrafts.set(draftKey, {
                address: resourceAddress, revision: submittedRevision, text: textRef.current, original: submitted,
                version: savedVersion, file, state: 'ready', editing: editingRef.current,
              })
              setVersion(savedVersion)
              setOriginal(submitted)
              content.loaded(value.version)
            } else if (!sameRevision && typeof content.reload === 'function') {
              // The document was reloaded while the save was in flight: the local
              // state now belongs to a different revision, so reading it back is
              // the only way to keep text, original text and version consistent.
              content.reload()
            }
            // A closed tab (unmounted) never gets its released draft resurrected.
            setNoticeKind('info')
            setNotice(t('saved') + (value.backupPath ? ' · .bak' : ''))
          } catch (error) {
            if (mountedRef.current) {
              setNoticeKind('error')
              setNotice(t('saveFailed', { error: error instanceof Error ? error.message : String(error) }))
            }
          } finally {
            savingRef.current = false
            setSaving(false)
          }
        }

        const lineCount = text.length === 0 ? 1 : text.split('\n').length
        const button = (label, onClick, disabled) => ({
          type: 'button', onClick, disabled,
          style: {
            padding: '4px 9px', font: 'inherit', fontSize: 11, cursor: disabled ? 'default' : 'pointer',
            border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs, 4px)',
            background: 'transparent', color: 'var(--dsw-alias-label-primary)', opacity: disabled ? 0.5 : 1,
          },
        })

        return h('div', {
          style: {
            display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box',
            fontFamily: 'var(--dsw-font-family, inherit)',
          },
          'data-local-suite-file-editor': '',
        }, [
          h('div', {
            key: 'toolbar',
            style: {
              display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8,
              padding: '6px 8px', borderBottom: '1px solid var(--dsw-alias-border-l1)',
            },
          }, [
            h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, t('detected', { type })),
            h('span', { style: { fontSize: 11, opacity: 0.8 } },
              editing ? (dirty ? t('dirty') : t('editMode')) : t('previewMode')),
            h('span', { style: { flex: 1 } }),
            // Reload stays available after a failed read (the only way to retry) and
            // when the preview supplied no revision (content.reload is then absent).
            h('button', button(t('reload'), reloadFromDisk, state === 'loading' && file === null), t('reload')),
            manualEditor
              ? h('button', button(t('backToPreview'), () => getViewerControl(sessionId, tab?.id)?.selectPreview?.(), false), t('backToPreview'))
              : (editing
                ? h('button', button(t('exitEdit'), stopEdit, state !== 'ready'), t('exitEdit'))
                : h('button', button(t('edit'), startEdit, state !== 'ready' || tooLarge), t('edit'))),
            editing
              ? h('button', button(saving ? t('saving') : t('save'), () => { void save() }, !dirty || saving || !!issue || tooLarge), saving ? t('saving') : t('save'))
              : null,
          ]),
          conflictInfo !== null
            ? h('div', {
              key: 'external-conflict',
              role: 'alert',
              style: {
                padding: '6px 8px', fontSize: 11, display: 'flex', alignItems: 'center',
                flexWrap: 'wrap', gap: 8, borderBottom: '1px solid var(--dsw-alias-border-l1)',
              },
            }, [
              h('span', { key: 'label', style: { flex: 1, color: 'var(--dsw-alias-label-secondary)' } }, t('conflict')),
              h('button', { ...button(t('reload'), reloadFromDisk, saving), key: 'reload' }, t('reload')),
              h('button', { ...button(t('overwriteSave'), overwriteConflictSave, saving), key: 'overwrite' }, t('overwriteSave')),
            ])
            : null,
          notice
            ? h('div', {
              key: 'notice',
              role: issue || noticeKind === 'error' ? 'alert' : 'status',
              style: { padding: '5px 8px', fontSize: 11, color: 'var(--dsw-alias-label-secondary)' },
            }, notice) : null,
          editing && issue
            ? h('div', {
              key: 'issue', role: 'alert',
              style: { padding: '5px 8px', fontSize: 11, color: 'var(--dsw-alias-state-error-primary)' },
            }, issue) : null,
          editing && tooLarge
            ? h('div', { key: 'large', style: { padding: 12, fontSize: 12 } }, t('tooLarge')) : null,
          state === 'loading'
            ? h('div', { key: 'loading', role: 'status', 'aria-busy': 'true', style: { padding: 12, fontSize: 12 } }, t('loading')) : null,
          state === 'ready' && !tooLarge
            ? h('div', {
              key: 'editor',
              style: { display: 'flex', flex: 1, minHeight: 0, borderTop: '1px solid var(--dsw-alias-border-l1)' },
            }, [
              h('pre', {
                key: 'gutter', ref: gutterRef, 'aria-hidden': 'true',
                style: {
                  margin: 0, padding: '8px 6px', width: 44, overflow: 'hidden', textAlign: 'right',
                  borderRight: '1px solid var(--dsw-alias-border-l1)',
                  color: 'var(--dsw-alias-label-tertiary)', fontSize: 12, lineHeight: '18px',
                  fontFamily: 'var(--dsw-font-family-monospace, monospace)',
                },
              }, Array.from({ length: lineCount }, (_, index) => String(index + 1)).join('\n')),
              editing
                ? h('textarea', {
                  key: 'area', ref: areaRef, value: text, spellCheck: false, wrap: 'off',
                  'aria-label': parts ? parts.name : t('previewName'),
                  'aria-invalid': issue ? true : undefined,
                  style: {
                    flex: 1, minWidth: 0, resize: 'none', border: 0, outline: 'none',
                    padding: '8px 10px', background: 'var(--dsw-alias-bg-layer-1)',
                    color: 'var(--dsw-alias-label-primary)',
                    fontSize: 12, lineHeight: '18px', tabSize: 2,
                    fontFamily: 'var(--dsw-font-family-monospace, monospace)',
                  },
                  onChange: (event) => changeText(event.target.value),
                  onScroll: (event) => {
                    if (gutterRef.current !== null) gutterRef.current.scrollTop = event.currentTarget.scrollTop
                  },
                  onKeyDown: (event) => {
                    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
                      event.preventDefault()
                      void save()
                    }
                  },
                })
                : h('pre', {
                  key: 'preview', ref: areaRef, tabIndex: 0,
                  'data-local-suite-file-preview': '',
                  'aria-label': parts ? parts.name : t('previewName'),
                  'aria-readonly': 'true',
                  style: {
                    flex: 1, minWidth: 0, margin: 0, overflow: 'auto', whiteSpace: 'pre',
                    padding: '8px 10px', background: 'var(--dsw-alias-bg-layer-1)',
                    color: 'var(--dsw-alias-label-primary)',
                    fontSize: 12, lineHeight: '18px', tabSize: 2,
                    fontFamily: 'var(--dsw-font-family-monospace, monospace)',
                  },
                  onScroll: (event) => {
                    if (gutterRef.current !== null) gutterRef.current.scrollTop = event.currentTarget.scrollTop
                  },
                }, text),
            ]) : null,
          editing && state === 'ready' && !tooLarge
            ? h('div', { key: 'hint', style: { padding: '4px 8px', fontSize: 10, opacity: 0.7 } }, t('undoHint')) : null,
        ])
      }

      function EditorToggle(props) {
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
            h('span', { style: { fontSize: 13 } }, props.label),
            h('span', { style: { fontSize: 11, opacity: 0.75 } }, props.hint),
          ]),
        ])
      }

      function EditorSettings(props) {
        const { t } = props
        const settings = useEditorSettings()
        const select = (setting, label, value, options, onChange) => h('label', {
          style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' },
        }, [
          h('span', { style: { fontSize: 13 } }, label),
          h('select', {
            'data-setting': setting, value: String(value), 'aria-label': label,
            style: { padding: '5px 8px', font: 'inherit', fontSize: 12, border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs, 4px)', background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)' },
            onChange: (event) => onChange(event.target.value),
          }, options.map(([optionValue, optionLabel]) => h('option', { key: optionValue, value: String(optionValue) }, optionLabel))),
        ])
        return h('div', {
          style: { display: 'flex', flexDirection: 'column', gap: 2, maxWidth: 720 },
          'data-local-suite-file-editor-settings': '',
        }, [
          h('div', { style: { fontSize: 12, lineHeight: 1.6, opacity: 0.8, paddingBottom: 8 } }, t('settingsDesc')),
          h(EditorToggle, {
            setting: 'enabled', label: t('enabled'), hint: t('enabledHint'), checked: settings.enabled,
            onChange: (value) => commitEditorSettings({ enabled: value }),
          }),
          h(EditorToggle, {
            setting: 'previewFirst', label: t('previewFirst'), hint: t('previewHint'), checked: settings.previewFirst,
            onChange: (value) => commitEditorSettings({ previewFirst: value }),
          }),
          select('scope', t('scope'), settings.scope,
            [['text', t('scopeText')], ['all', t('scopeAll')]],
            (value) => commitEditorSettings({ scope: value })),
          h(EditorToggle, {
            setting: 'backupOnSave', label: t('backupOnSave'), hint: t('backupHint'),
            checked: settings.backupOnSave,
            onChange: (value) => commitEditorSettings({ backupOnSave: value }),
          }),
          select('maxMB', t('maxMB'), settings.maxMB,
            [1, 2, 4, 8].map((value) => [value, `${value} MB`]),
            (value) => commitEditorSettings({ maxMB: Number(value) })),
          h('div', { style: { display: 'flex', justifyContent: 'flex-end', paddingTop: 10 } },
            h('button', {
              type: 'button',
              style: { padding: '6px 12px', font: 'inherit', fontSize: 12, cursor: 'pointer', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs, 4px)', background: 'transparent', color: 'var(--dsw-alias-label-primary)' },
              onClick: () => commitEditorSettings(DEFAULTS),
            }, t('reset'))),
        ])
      }

      return {
        inject: ['slots', 'locale'],
        apply(ctx) {
          ctx.effect(() => {
            const disposers = []
            try { disposers.push(ctx.locale.register(NS, dictionaries)) }
            catch (error) { if (!/already has locale/.test(String(error))) throw error }
            return () => { for (const dispose of disposers) dispose() }
          }, 'file-editor: dictionaries')
          const t = ctx.locale.bind(NS)

          ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register(
            { name: 'sidebar.right.tab.document', key: EDITOR_ID, locale: NS },
            (props) => h(EditableFileBody, { ...props, t }),
          ))

          ctx.inject(['documentPreviews'], (scope) => {
            let disposePreview = null
            const sync = () => {
              if (disposePreview !== null) {
                const dispose = disposePreview
                disposePreview = null
                dispose()
              }
              const settings = getEditorSettings()
              if (!settings.enabled) return
              const extensions = settings.scope === 'text' ? TEXT_EXT : [...TEXT_EXT, ...CODE_EXT]
              disposePreview = scope.documentPreviews.register({
                id: EDITOR_ID,
                extensions,
                // Same rank as DSH's built-in renderers; because our plugin
                // registers later, native previews (Markdown, CSV, code, HTML,
                // Office, images, PDF) win automatic selection and this editor
                // is offered in the viewer menu / via the "编辑" toolbar button.
                priority: 'builtin',
                title: () => t('previewName'),
                loading: 'renderer',
                // The editor keeps long lines unwrapped so the line-number gutter
                // always matches the textarea rows; the toolbar wrap toggle is hidden.
                wrap: false,
              })
            }
            ctx.effect(() => {
              sync()
              const unsubscribe = subscribeEditorSettings(sync)
              return () => {
                unsubscribe()
                if (disposePreview !== null) disposePreview()
              }
            }, 'file-editor: document preview')
          })

          // Wrap the native document body to add an "编辑" button to its toolbar
          // and expose viewer switching to the editor body.
          const wrappedTextPreviews = new WeakMap()
          const patchedTextPreviews = new Set()
          const patchTextPreview = () => {
            let entries = []
            try { entries = ctx.slots.entries('sidebar.right.pane.tab') || [] } catch { return }
            const entry = entries.find(item => item && item.options && item.options.key === TEXT_TAB_ID)
            if (!entry || typeof entry.component !== 'function') return
            const record = wrappedTextPreviews.get(entry)
            if (record && entry.component === record.wrapper) return
            const Original = record && entry.component === record.original ? record.original : entry.component
            function LocalSuiteTextPreview(props) {
              const tabId = props?.tab?.id
              const key = viewerControlKey(props?.sessionId, tabId)
              const rendererId = typeof props?.useStore === 'function' && tabId !== undefined
                ? props.useStore(state => state.byTab[tabId]?.rendererId)
                : undefined
              if (key !== null) {
                viewerControls.set(key, {
                  manualEditor: rendererId === EDITOR_ID,
                  selectEditor: () => props.actions?.selected?.(tabId, EDITOR_ID),
                  selectPreview: () => props.actions?.selected?.(tabId, undefined),
                })
              }
              useEffect(() => {
                if (key === null) return undefined
                return () => { viewerControls.delete(key) }
              }, [key])
              const element = Original(props)
              if (!React.isValidElement(element) || !element.props || rendererId === EDITOR_ID
                || element.props.tools === null || element.props.tools === undefined) return element
              const children = React.Children.toArray(element.props.tools)
              const editButton = h('button', {
                type: 'button',
                'data-local-suite-edit': '',
                title: t('editTitle'),
                'aria-label': t('edit'),
                style: {
                  padding: '2px 8px', font: 'inherit', fontSize: 11, cursor: 'pointer',
                  border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-xs, 4px)',
                  background: 'transparent', color: 'var(--dsw-alias-label-primary)',
                },
                onClick: () => {
                  if (tabId !== undefined && tabId !== null) props.actions?.selected?.(tabId, EDITOR_ID)
                },
              }, t('edit'))
              return React.cloneElement(element, {
                tools: h(React.Fragment, null, ...children, editButton),
              })
            }
            LocalSuiteTextPreview.displayName = 'LocalSuiteTextPreview'
            entry.component = LocalSuiteTextPreview
            wrappedTextPreviews.set(entry, { original: Original, wrapper: LocalSuiteTextPreview })
            patchedTextPreviews.add(entry)
          }
          ctx.effect(() => {
            const unsubscribe = ctx.slots.subscribe('sidebar.right.pane.tab', patchTextPreview)
            patchTextPreview()
            return () => {
              try { unsubscribe?.() } catch {}
              for (const entry of patchedTextPreviews) {
                const record = wrappedTextPreviews.get(entry)
                if (record && entry.component === record.wrapper) entry.component = record.original
              }
              patchedTextPreviews.clear()
              viewerControls.clear()
            }
          }, 'file-editor: native preview toolbar')

          if (suite && typeof suite.registerSettingsSection === 'function') {
            const disposeSection = suite.registerSettingsSection({
              id: 'file-editor',
              order: 20,
              title: () => t('settingsNav'),
              render: (props) => h(EditorSettings, { ...props, t }),
            })
            ctx.effect(() => disposeSection, 'file-editor: settings section')
          }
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
          ctx.effect(() => subscribeSuiteSwitches(sync), 'dsh-local-suite-files:gate:' + id)
        }
        const mount = (id, make) => {
          try { ctx.plugin(make(require, suite)) }
          catch (error) { console.error('[dsh-local-suite] feature failed: ' + id, error) }
        }
        mount('workspace-show-files', make_workspace_show_files)
        mountGated('file-editor', make_file_editor, 'fileEditor')
      },
    }
  },
})
