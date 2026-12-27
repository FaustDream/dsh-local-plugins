import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { errorOf, isSameOriginPost, json, readJsonObject } from './host-common.js'

export const ARCHIVE_TOOLS_ROUTE = '/api/local-suite/archive-tools'
export const ARCHIVE_TOOLS_HEADER = 'x-local-suite-settings'

export function archiveToolsStateFile() {
  const base = process.env.DSH_LOCAL_SUITE_STATE_DIR || path.join(os.homedir(), '.dsh')
  return path.join(base, 'local-suite-archive-tools.json')
}

function loadArchiveToolsEnabled(file) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
    return raw?.archiveToolsEnabled !== false
  } catch {
    return true
  }
}

function saveArchiveToolsEnabled(file, enabled) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify({ archiveToolsEnabled: enabled === true }, null, 2) + '\n', 'utf8')
}

/**
 * Host-side state + route for the archive chat tools toggle. Returns the live
 * config object handed to upstream (`archiveToolsEnabled.get()`), plus dispose.
 */
export function createArchiveToolsToggle(ctx, { stateFile = archiveToolsStateFile() } = {}) {
  const state = { enabled: loadArchiveToolsEnabled(stateFile) }

  const notifyToolsChanged = () => {
    if (typeof ctx.emit !== 'function') {
      ctx.logger?.warn?.('[dsh-local-suite] archive tools toggle: ctx.emit is unavailable; change applies after reload')
      return
    }
    try {
      ctx.emit('app-boot/config-reload')
    } catch (error) {
      ctx.logger?.warn?.(`[dsh-local-suite] archive tools toggle: config-reload emit failed: ${errorOf(error)}`)
    }
  }

  let disposeRoute
  try {
    disposeRoute = ctx.connection.fetch.register({
      path: ARCHIVE_TOOLS_ROUTE,
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      async fetch(request) {
        if (request.method === 'POST') {
          if (!isSameOriginPost(request, ARCHIVE_TOOLS_HEADER)) return json(403, { error: 'Forbidden' })
          let body
          try {
            body = await readJsonObject(request)
          } catch (error) {
            return json(error.status || 400, { error: errorOf(error) })
          }
          if (typeof body.enabled !== 'boolean') return json(400, { error: 'enabled must be a boolean' })
          if (state.enabled !== body.enabled) {
            const previous = state.enabled
            state.enabled = body.enabled
            try {
              saveArchiveToolsEnabled(stateFile, state.enabled)
            } catch (error) {
              state.enabled = previous
              ctx.logger?.warn?.(`[dsh-local-suite] archive tools toggle: persist failed: ${errorOf(error)}`)
              return json(500, { error: `failed to persist archive tools setting: ${errorOf(error)}` })
            }
            notifyToolsChanged()
          }
        }
        return json(200, { enabled: state.enabled })
      },
    })
  } catch (error) {
    ctx.logger?.warn?.(`[dsh-local-suite] archive tools route skipped: ${errorOf(error)}`)
  }

  return {
    state,
    config: { get: () => state.enabled },
    dispose() {
      try { disposeRoute?.() } catch {}
    },
  }
}
