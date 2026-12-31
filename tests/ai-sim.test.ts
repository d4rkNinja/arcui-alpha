import { describe, expect, it } from 'vitest'
import { rng, schedule, runEnd, stateAt, eventsOf, group, clock } from '../src/components/ai/sim/sim'
import { buildRecovery } from '../src/components/ai/recovery-retry-flow/recovery-retry-flow'
import { scoreMemory, sampleMemories } from '../src/components/ai/agent-memory-explorer/agent-memory-explorer'

describe('sim engine', () => {
  it('is deterministic for a seed', () => {
    expect(schedule(7, 3)).toEqual(schedule(7, 3))
    expect(rng(1)()).toBe(rng(1)())
    expect(schedule(7, 3)).not.toEqual(schedule(8, 3))
  })
  it('respects dependencies and lane limits', () => {
    for (const c of [1, 2, 3, 6]) {
      const steps = schedule(7, c)
      for (const s of steps) for (const d of s.deps) expect(steps.find((x) => x.id === d)!.end).toBeLessThanOrEqual(s.start)
      expect(Math.max(...steps.map((s) => s.lane))).toBeLessThan(c)
      for (const a of steps) for (const b of steps) if (a !== b && a.lane === b.lane) expect(a.end <= b.start || b.end <= a.start).toBe(true)
    }
  })
  it('fewer workers never finish sooner', () => {
    expect(runEnd(schedule(7, 1))).toBeGreaterThanOrEqual(runEnd(schedule(7, 3)))
  })
  it('derives state from time', () => {
    const [first] = schedule(7, 3)
    expect(stateAt(first, 0)).toBe('running')
    expect(stateAt(first, first.end)).toBe('done')
    expect(eventsOf(schedule(7, 3))).toHaveLength(22)
  })
  it('formats without locale', () => {
    expect(group(1234567)).toBe('1,234,567')
    expect(clock(125000)).toBe('2m 05s')
  })
})

describe('recovery plan', () => {
  const base = { maxAttempts: 4, baseDelay: 1000, fallback: true, primary: 'A', fallbackModel: 'B', seed: 9 }
  it('transient failures recover on attempt 3', () => expect(buildRecovery({ ...base, mode: 'transient' })).toMatchObject({ outcome: 'recovered', recoveredOn: 3 }))
  it('persistent failures fall back, or fail without a fallback', () => {
    expect(buildRecovery({ ...base, mode: 'persistent' }).outcome).toBe('fallback')
    expect(buildRecovery({ ...base, mode: 'persistent', fallback: false }).outcome).toBe('failed')
  })
  it('backoff grows and honours retry-after', () => {
    const waits = buildRecovery({ ...base, mode: 'persistent' }).segs.filter((s) => s.kind === 'backoff').map((s) => s.end - s.start)
    expect(waits[2]).toBeGreaterThan(waits[0])
    expect(buildRecovery({ ...base, mode: 'rate-limited' }).segs.filter((s) => s.kind === 'backoff').every((s) => s.end - s.start >= 4000)).toBe(true)
  })
})

describe('memory search', () => {
  it('scores matches above misses', () => {
    const m = sampleMemories.find((x) => x.id === 'm7')!
    expect(scoreMemory(m, 'deploy checkout').hits).toBe(2)
    expect(scoreMemory(m, 'unrelated').score).toBe(0)
  })
})
