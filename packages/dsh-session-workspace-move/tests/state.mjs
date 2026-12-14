import test from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../index.js'

function makeCtx({
  sessionLive = false,
  agentStatus = undefined,
  snapshots = [],
  stat = undefined,
  workspaces = [],
} = {}) {
  const registered = {}
  const session = sessionLive ? { id: 's1' } : undefined
  const agent = agentStatus === undefined
    ? undefined
    : {
        status: agentStatus,
        cancelCalls: [],
        cancel(...args) {
          this.cancelCalls.push(args)
          this.status = 'idle'
        },
      }
  const ctx = {
    sessions: { get: () => session },
    agents: { get: () => agent },
    workspaceRegistry: { list: () => workspaces, create: async () => ({}) },
    sessionPersistence: {
      config: { root: null },
      list: async () => snapshots,
      stat: async () => stat,
    },
    tools: { register: (tool) => { registered.tool = tool; return () => {} } },
    commands: { register: (command) => { registered.command = command; return () => {} } },
    effect: () => {},
  }
  return { ctx, registered, agent, session }
}

test('list classifies running / resident / cold separately', async () => {
  const snapshot = { header: { id: 's1', cwd: 'D:/proj', createdAt: 1 }, sizeBytes: 10 }

  const cold = makeCtx({ snapshots: [snapshot] })
  apply(cold.ctx)
  const coldList = await cold.registered.tool.execute({ action: 'list' })
  assert.equal(coldList.sessions[0].state, 'cold')
  assert.equal(coldList.sessions[0].running, false)

  const resident = makeCtx({ sessionLive: true, agentStatus: 'idle', snapshots: [snapshot] })
  apply(resident.ctx)
  const residentList = await resident.registered.tool.execute({ action: 'list' })
  assert.equal(residentList.sessions[0].state, 'resident')
  assert.equal(residentList.sessions[0].running, false)

  const running = makeCtx({ sessionLive: true, agentStatus: 'running', snapshots: [snapshot] })
  apply(running.ctx)
  const runningList = await running.registered.tool.execute({ action: 'list' })
  assert.equal(runningList.sessions[0].state, 'running')
  assert.equal(runningList.sessions[0].running, true)
})

test('freeze cancels a running turn but never claims the session became cold', async () => {
  const h = makeCtx({ sessionLive: true, agentStatus: 'running' })
  apply(h.ctx)
  const result = await h.registered.tool.execute({ action: 'freeze', sessionId: 's1' })
  assert.equal(result.changed, true)
  assert.equal(result.reason, 'turnCancelled')
  assert.equal(result.state, 'resident')
  assert.equal(h.agent.cancelCalls.length, 1)
  assert.match(result.note, /不会让会话变冷/)
})

test('freeze on a cold session reports coldAlready', async () => {
  const h = makeCtx({ sessionLive: false, agentStatus: undefined })
  apply(h.ctx)
  const result = await h.registered.tool.execute({ action: 'freeze', sessionId: 's1' })
  assert.equal(result.changed, false)
  assert.equal(result.reason, 'coldAlready')
  assert.equal(result.state, 'cold')
})

test('move rejects a running session with a turn-specific message', async () => {
  const h = makeCtx({
    sessionLive: true,
    agentStatus: 'running',
    stat: { header: { id: 's1', cwd: 'D:/proj' }, location: { path: 'D:/log' } },
    workspaces: [{ id: 'w2', title: 'other', path: 'D:/other', sessionIds: [] }],
  })
  apply(h.ctx)
  await assert.rejects(
    h.registered.tool.execute({ action: 'move', sessionId: 's1', target: 'w2' }),
    /正在执行任务/,
  )
})

test('move rejects an idle-but-resident session as not cold, not "running"', async () => {
  const h = makeCtx({
    sessionLive: true,
    agentStatus: 'idle',
    stat: { header: { id: 's1', cwd: 'D:/proj' }, location: { path: 'D:/log' } },
    workspaces: [{ id: 'w2', title: 'other', path: 'D:/other', sessionIds: [] }],
  })
  apply(h.ctx)
  await assert.rejects(
    h.registered.tool.execute({ action: 'move', sessionId: 's1', target: 'w2' }),
    /驻留在内存中.*不是冷会话/,
  )
})
