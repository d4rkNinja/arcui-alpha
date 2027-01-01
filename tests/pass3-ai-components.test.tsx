import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentHandoffRelay, initRelay, relayReducer, sampleRelayAgents, sampleRelayContext, workTime, type RelayState } from '../src/components/ai/agent-handoff-relay/agent-handoff-relay'
import { relatedTo, sampleMemories } from '../src/components/ai/agent-memory-explorer/agent-memory-explorer'
import { ParallelExecutionTimeline } from '../src/components/ai/parallel-execution-timeline/parallel-execution-timeline'
import { RecoveryRetryFlow } from '../src/components/ai/recovery-retry-flow/recovery-retry-flow'
import { cacheNeeded, forecast } from '../src/components/ai/token-budget-forecast/token-budget-forecast'
import { ToolCallInspector } from '../src/components/ai/tool-call-inspector/tool-call-inspector'

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const ticks = (state: RelayState, ms: number, auto = false) => {
  let next = state
  for (let i = 0; i < ms / 100; i++) next = relayReducer(next, { type: 'tick', ms: 100, agents: sampleRelayAgents, auto })
  return next
}

describe('handoff relay', () => {
  const start = () => initRelay(sampleRelayContext, sampleRelayAgents)

  it('sends the work back when something needed is left out', () => {
    let st = relayReducer(start(), { type: 'pack', packet: ['goal'] })
    st = ticks(relayReducer(st, { type: 'send' }), 2500)
    expect(st).toMatchObject({ holder: 0, phase: 'packing', packet: ['goal'] })
    expect(st.history[0]).toMatchObject({ outcome: 'refused', missing: ['plan'] })
  })
  it('passes the work on when the packet is complete, and a leaner packet is quicker', () => {
    const st = ticks(relayReducer(start(), { type: 'send' }), 8000)
    expect(st).toMatchObject({ holder: 1, phase: 'packing' })
    expect(st.history).toHaveLength(1)
    expect(st.pool.map((c) => c.id)).toContain('findings')
    expect(workTime(860)).toBeLessThan(workTime(6440))
  })
  it('can be called back before it is accepted, but not after', () => {
    const sending = ticks(relayReducer(start(), { type: 'send' }), 300)
    expect(ticks(relayReducer(sending, { type: 'cancel' }), 1000)).toMatchObject({ holder: 0, phase: 'packing', history: [{ outcome: 'cancelled' }] })
    const working = ticks(relayReducer(start(), { type: 'send' }), 1800)
    expect(working.phase).toBe('working')
    expect(relayReducer(working, { type: 'cancel' })).toBe(working)
  })
  it('on its own it adds what was refused and finishes the chain', () => {
    let st = relayReducer(start(), { type: 'pack', packet: [] })
    st = ticks(st, 40_000, true)
    expect(st.phase).toBe('done')
    expect(st.history.filter((h) => h.outcome === 'accepted')).toHaveLength(3)
  })
  it('runs from the screen, reports the answer and leaves no interval behind', () => {
    const onHandoff = vi.fn()
    const started = vi.spyOn(window, 'setInterval')
    const stopped = vi.spyOn(window, 'clearInterval')
    const view = render(<AgentHandoffRelay onHandoff={onHandoff} />)
    click('Hand off')
    expect((screen.getByRole('button', { name: 'Hand off' }) as HTMLButtonElement).disabled).toBe(true)
    advance(2000)
    expect(onHandoff).toHaveBeenCalledTimes(1)
    expect(onHandoff.mock.calls[0][0]).toMatchObject({ to: 'research', outcome: 'accepted' })
    view.unmount()
    expect(started).toHaveBeenCalled()
    for (const call of started.mock.results) expect(stopped).toHaveBeenCalledWith(call.value)
  })
})

describe('timeline selection', () => {
  it('pins a step and moves between steps with the arrow keys', () => {
    render(<ParallelExecutionTimeline />)
    const bar = screen.getByRole('button', { name: /^Plan the change, worker 1/ })
    fireEvent.click(bar)
    expect(bar.getAttribute('aria-pressed')).toBe('true')
    fireEvent.keyDown(bar, { key: 'ArrowRight' })
    expect(bar.getAttribute('aria-pressed')).toBe('false')
    expect(document.activeElement?.getAttribute('aria-pressed')).toBe('true')
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(document.querySelector('[aria-pressed="true"][aria-label*="worker"]')).toBeNull()
  })
})

describe('new controls', () => {
  it('sends every tool call at once', () => {
    const onSend = vi.fn()
    render(<ToolCallInspector onSend={onSend} />)
    click('Send all')
    expect(onSend).toHaveBeenCalledTimes(4)
    expect((screen.getByRole('button', { name: 'Send all' }) as HTMLButtonElement).disabled).toBe(true)
  })
  it('cancels a recovery and tries again', () => {
    const onCancel = vi.fn()
    render(<RecoveryRetryFlow onCancel={onCancel} />)
    click('Play')
    advance(300)
    click('Cancel')
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status').textContent).toMatch(/^Cancelled after/)
    click('Try again')
    expect(Number((screen.getByRole('slider', { name: 'Position in the run' }) as HTMLInputElement).value)).toBeLessThan(100)
  })
  it('finds the cache rate that lasts the period', () => {
    const history = [100, 100, 100]
    const needed = cacheNeeded(history, 2000, 24)!
    expect(forecast(history, 2000, 24, 1, needed).within).toBe(true)
    expect(forecast(history, 2000, 24, 1, needed - 5).within).toBe(false)
    expect(cacheNeeded(history, 310, 24)).toBeNull()
  })
  it('relates memories by the words they share', () => {
    const skill = sampleMemories.find((m) => m.id === 'm4')!
    expect(relatedTo(skill, sampleMemories).map((r) => r.m.id)).toContain('m3')
    expect(relatedTo(skill, sampleMemories).some((r) => r.m.id === skill.id)).toBe(false)
  })
})
