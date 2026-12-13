import { describe, it, expect } from 'vitest'
import { clampPrefs, DEFAULT_PREFS } from '../src/client/preferences.ts'
import { effectiveState, rainbowStateOf } from '../src/client/state-bridge.tsx'

describe('clampPrefs', () => {
  it('returns defaults for garbage', () => {
    expect(clampPrefs(null)).toEqual(DEFAULT_PREFS)
  })
  it('clamps period and width to legal ranges', () => {
    const prefs = clampPrefs({ periodSec: 99, widthPx: -3 })
    expect(prefs.periodSec).toBe(10)
    expect(prefs.widthPx).toBe(1)
  })
  it('falls back invalid enum values', () => {
    expect(clampPrefs({ palette: 'nope', side: 'nope' }).palette).toBe('rainbow')
    expect(clampPrefs({ side: 'nope' }).side).toBe('all')
  })
  it('clamps flow intensity to 0/1/2 and accepts aliases', () => {
    expect(clampPrefs({ flow: 9 }).flow).toBe(2)
    expect(clampPrefs({ flow: -3 }).flow).toBe(0)
    expect(clampPrefs({ flow: 'off' }).flow).toBe(0)
    expect(clampPrefs({ flow: 'single' }).flow).toBe(1)
    expect(clampPrefs({ flow: 'nonsense' }).flow).toBe(DEFAULT_PREFS.flow)
  })
})

describe('state projection', () => {
  it('maps error > running > idle', () => {
    expect(rainbowStateOf({ running: true, promptError: null, lastAgentError: null })).toBe('running')
    expect(rainbowStateOf({ running: true, promptError: 'x', lastAgentError: null })).toBe('error')
    expect(rainbowStateOf({ running: false, promptError: null, lastAgentError: null })).toBe('idle')
  })
  it('composes attention with priority', () => {
    expect(effectiveState(true, 'idle')).toBe('attention')
    expect(effectiveState(true, 'error')).toBe('error')
  })
})
