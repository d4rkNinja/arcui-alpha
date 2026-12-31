import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentDependencyGraph, layersOf } from '../src/components/ai/agent-dependency-graph/agent-dependency-graph'
import { AgentCommunicationNetwork, deliveryAt, linkId, linksAt, route, sampleLinks, sampleMessages } from '../src/components/ai/agent-communication-network/agent-communication-network'
import { AgentWorkflowBuilder, createsCycle, sampleWorkflow, stagesOf, workflowReducer, type WorkflowState } from '../src/components/ai/agent-workflow-builder/agent-workflow-builder'
import { AgentWorkspaceActivity, initWorkspace, nextEvent, workspaceReducer } from '../src/components/ai/agent-workspace-activity/agent-workspace-activity'
import { AgentExecutionReplay, laneRows } from '../src/components/ai/agent-execution-replay/agent-execution-replay'
import { AgentMemoryExplorer, sampleMemories } from '../src/components/ai/agent-memory-explorer/agent-memory-explorer'
import { ApprovalWorkflow, approvalReducer, sampleRequests, type ApprovalState } from '../src/components/ai/approval-workflow/approval-workflow'
import { compact, compactionCandidates, undone, ContextCompaction, type ContextBlock } from '../src/components/ai/context-compaction/context-compaction'
import { boardReducer, initBoard, MultiAgentTaskBoard } from '../src/components/ai/multi-agent-task-board/multi-agent-task-board'
import { activityPath, ParallelExecutionTimeline } from '../src/components/ai/parallel-execution-timeline/parallel-execution-timeline'
import { RecoveryRetryFlow } from '../src/components/ai/recovery-retry-flow/recovery-retry-flow'
import { schedule, runEnd } from '../src/components/ai/sim/sim'
import { forecast, hourLabel, TokenBudgetForecast } from '../src/components/ai/token-budget-forecast/token-budget-forecast'
import { sampleToolCalls, toolReducer, ToolCallInspector } from '../src/components/ai/tool-call-inspector/tool-call-inspector'

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const slider = () => screen.getByRole('slider', { name: 'Position in the run' }) as HTMLInputElement

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
})
afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.motion
  vi.useRealTimers()
})

describe('playback', () => {
  it('plays, pauses, resumes, finishes and replays', () => {
    render(<AgentExecutionReplay startAt={0} />)
    click('Play')
    advance(1000)
    const playing = Number(slider().value)
    expect(playing).toBeGreaterThan(700)
    click('Pause')
    advance(1000)
    expect(Number(slider().value)).toBe(playing)
    click('Play')
    advance(500)
    expect(Number(slider().value)).toBeGreaterThan(playing)
    advance(60_000)
    expect(slider().value).toBe(slider().max)
    click('Replay')
    expect(Number(slider().value)).toBeLessThan(100)
  })

  it('survives rapid scrubbing and a reset mid run', () => {
    render(<AgentExecutionReplay startAt={0} />)
    click('Play')
    for (const v of [9000, 100, 17000, 0, 12000, 50]) fireEvent.change(slider(), { target: { value: String(v) } })
    expect(Number(slider().value)).toBe(50)
    advance(400)
    expect(Number(slider().value)).toBeGreaterThan(50)
    fireEvent.change(slider(), { target: { value: '0' } })
    expect(Number(slider().value)).toBe(0)
  })

  it('leaves no frame or timer behind when unmounted during a run', () => {
    const view = render(<><AgentExecutionReplay autoplay /><ContextCompaction autoplay /><MultiAgentTaskBoard autoplay /><TokenBudgetForecast autoplay /><ApprovalWorkflow /></>)
    advance(1200)
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not autoplay under reduced motion, but still plays on request', () => {
    document.documentElement.dataset.motion = 'reduced'
    render(<AgentExecutionReplay autoplay startAt={0} />)
    advance(1000)
    expect(slider().value).toBe('0')
    click('Play')
    advance(500)
    expect(Number(slider().value)).toBeGreaterThan(0)
  })

  it('marks the event that was clicked when two share a moment', () => {
    render(<AgentExecutionReplay />)
    click(/Failed run tests/)
    expect(document.querySelector('[aria-current="step"]')!.textContent).toContain('Failed run tests')
  })
})

describe('schedules', () => {
  it('gives overlapping steps their own row', () => {
    const steps = schedule(7, 3).filter((x) => x.agent === 'Researcher')
    const rows = laneRows(steps)
    for (const a of steps) for (const b of steps) if (a !== b && a.start < b.end && b.start < a.end) expect(rows.row.get(a.id)).not.toBe(rows.row.get(b.id))
  })
  it('layers follow dependencies and tolerate unknown ids', () => {
    const steps = schedule(7, 3)
    const layers = layersOf(steps)
    const depth = new Map(layers.flatMap((l, i) => l.map((x) => [x.id, i])))
    for (const x of steps) for (const d of x.deps) expect(depth.get(d)!).toBeLessThan(depth.get(x.id)!)
    expect(layersOf([{ ...steps[0], deps: ['nope'] }])).toHaveLength(1)
  })
  it('keeps the activity path the same shape so it can morph', () => {
    const count = (n: number) => activityPath(schedule(7, n), runEnd(schedule(7, n)), n).split('L').length
    expect(count(1)).toBe(count(4))
  })
  it('changes the run when the pool changes, without the playhead leaving it', () => {
    render(<ParallelExecutionTimeline concurrency={1} />)
    const long = Number(slider().max)
    fireEvent.change(slider(), { target: { value: String(long) } })
    fireEvent.click(screen.getByRole('button', { name: '3' }))
    expect(Number(slider().max)).toBeLessThan(long)
    expect(Number(slider().value)).toBeLessThanOrEqual(Number(slider().max))
  })
  it('traces a pinned step in the graph and lets go on Escape', () => {
    render(<AgentDependencyGraph />)
    const node = screen.getByRole('button', { name: /^Run tests, / })
    fireEvent.click(node)
    expect(node.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /^Review diff, / }).hasAttribute('data-dim')).toBe(true)
    fireEvent.keyDown(node, { key: 'Escape' })
    expect(node.getAttribute('aria-pressed')).toBe('false')
  })
})

describe('context compaction', () => {
  const block = (id: number, tokens: number, pinned = false): ContextBlock => ({ id, kind: 'user', label: `m${id}`, tokens, pinned, merged: 0 })
  const state = { blocks: [block(1, 500, true), block(2, 400), block(3, 400), block(4, 400), block(5, 400)], next: 6, compactions: [], full: false }

  it('merges the oldest unpinned messages and can put them back', () => {
    expect(compactionCandidates(state.blocks).map((b) => b.id)).toEqual([2, 3, 4])
    const after = compact(state)
    expect(after.blocks.map((b) => b.id)).toEqual([1, 6, 5])
    expect(undone(after, 8000)!.map((b) => b.id)).toEqual([1, 2, 3, 4, 5])
    expect(undone(after, 1000)).toBeNull()
  })
  it('reports each compaction once and undoes it from the screen', () => {
    const onCompact = vi.fn()
    render(<ContextCompaction onCompact={onCompact} />)
    const undo = screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement
    expect(undo.disabled).toBe(true)
    click('Compact now')
    expect(onCompact).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status').textContent).toMatch(/Merged 5 blocks/)
    click('Undo')
    expect(screen.getByRole('status').textContent).toMatch(/Nothing has been compacted/)
    expect(onCompact).toHaveBeenCalledTimes(1)
  })
  it('rejects a message when the window is full', () => {
    render(<ContextCompaction capacity={6200} />)
    for (let i = 0; i < 4; i++) click('Add message')
    expect(screen.getByRole('alert').textContent).toMatch(/rejected/)
  })
})

describe('task board', () => {
  const pool = { agents: ['A', 'B'], capacity: 1 }
  it('moves an offline agent\'s work back without losing progress', () => {
    const start = initBoard(4, 4, pool)
    const mine = start.tasks.find((t) => t.agent === 'B' && t.state === 'running')!
    const off = boardReducer(start, { type: 'presence', agent: 'B', ...pool })
    expect(off.tasks.find((t) => t.id === mine.id)).toMatchObject({ state: 'queued', agent: null, left: mine.left })
    expect(off.tasks.some((t) => t.state === 'running' && t.agent === 'B')).toBe(false)
    const back = boardReducer(off, { type: 'presence', agent: 'B', ...pool })
    expect(back.tasks.some((t) => t.state === 'running' && t.agent === 'B')).toBe(true)
  })
  it('keeps a pinned task for its agent', () => {
    const start = initBoard(4, 4, pool)
    const queued = start.tasks.find((t) => t.state === 'queued')!
    const next = boardReducer(start, { type: 'assign', id: queued.id, agent: 'A', ...pool })
    expect(next.tasks.find((t) => t.id === queued.id)!.pin).toBe('A')
  })
  it('runs, pauses and reports each finished task once, then resets', () => {
    const onComplete = vi.fn()
    render(<MultiAgentTaskBoard onComplete={onComplete} />)
    click('Run')
    advance(60_000)
    expect(onComplete).toHaveBeenCalledTimes(7)
    expect((screen.getByRole('button', { name: 'Run' }) as HTMLButtonElement).disabled).toBe(true)
    click('Reset board')
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('approvals', () => {
  const state: ApprovalState = { pending: sampleRequests.map((r) => ({ ...r, left: 2 })), audit: [], clock: 0, spawned: 0, open: 'r1', edit: null, draft: '' }
  it('holds a request while it is edited and expires the rest', () => {
    let next = approvalReducer(state, { type: 'edit', id: 'r2', draft: 'x' })
    next = approvalReducer(approvalReducer(next, { type: 'tick' }), { type: 'tick' })
    expect(next.pending.map((p) => p.id)).toEqual(['r2'])
    expect(next.audit.filter((a) => a.decision === 'expired')).toHaveLength(2)
  })
  it('records an edited approval and opens the next request', () => {
    const next = approvalReducer(state, { type: 'decide', id: 'r1', decision: 'approved', edited: 'build/' })
    expect(next.audit[0]).toMatchObject({ decision: 'edited', note: 'Target changed from dist/' })
    expect(next.open).toBe('r2')
  })
  it('decides from the keyboard and calls back once', () => {
    const onDecision = vi.fn()
    render(<ApprovalWorkflow onDecision={onDecision} />)
    fireEvent.keyDown(screen.getByRole('button', { name: /Delete the generated build folder/ }), { key: 'd' })
    expect(onDecision).toHaveBeenCalledTimes(1)
    expect(onDecision.mock.calls[0][0].decision).toBe('denied')
  })
  it('pauses the timers', () => {
    const onDecision = vi.fn()
    render(<ApprovalWorkflow timeoutSeconds={15} onDecision={onDecision} />)
    click('Pause timers')
    advance(60_000)
    expect(onDecision).not.toHaveBeenCalled()
    click('Resume timers')
    advance(20_000)
    expect(onDecision).toHaveBeenCalledTimes(3)
  })
})

describe('tool calls', () => {
  const calls = sampleToolCalls
  it('fails as scripted, keeps progress per call and can be stopped', () => {
    let runs = toolReducer({}, { type: 'send', id: 'read' })
    runs = toolReducer(runs, { type: 'tick', calls, chars: 6, ms: 5000 })
    expect(runs.read).toMatchObject({ phase: 'error', attempts: [{ status: 503 }] })
    runs = toolReducer(toolReducer(runs, { type: 'send', id: 'read' }), { type: 'tick', calls, chars: 6, ms: 5000 })
    expect(runs.read.phase).toBe('streaming')
    const stopped = toolReducer(runs, { type: 'cancel', id: 'read' })
    expect(stopped.read.phase).toBe('cancelled')
    expect(toolReducer(stopped, { type: 'tick', calls, chars: 6, ms: 40 }).read.shown).toBe(stopped.read.shown)
  })
  it('streams, stops, retries and resets from the screen', () => {
    const view = render(<ToolCallInspector />)
    click('Send')
    advance(2000)
    click('Stop')
    expect(vi.getTimerCount()).toBe(0)
    click('Retry')
    advance(30_000)
    expect(screen.getByRole('button', { name: 'Send again' })).toBeTruthy()
    click('Send again')
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('forecast, retry and memory', () => {
  it('computes the run out hour', () => {
    expect(forecast([100, 100, 100], 1000, 24)).toMatchObject({ used: 300, rate: 100, runOut: 10, within: false })
    expect(forecast([100], 1000, 5).within).toBe(true)
    expect(hourLabel(21.999)).toBe('22:00')
  })
  it('restarts the retry flow when the failure changes and can skip a wait', () => {
    render(<RecoveryRetryFlow />)
    fireEvent.click(screen.getByRole('button', { name: 'Persistent' }))
    expect(Number(slider().value)).toBe(0)
    advance(1000)
    const skip = screen.getByRole('button', { name: 'Skip wait' }) as HTMLButtonElement
    expect(skip.disabled).toBe(false)
    const before = Number(slider().value)
    fireEvent.click(skip)
    expect(Number(slider().value)).toBeGreaterThan(before)
  })
  it('commits a forgotten memory after the window, on unmount, but not after undo', () => {
    const onForget = vi.fn()
    const forget = () => click(`Forget: ${sampleMemories[2].text}`)
    const view = render(<AgentMemoryExplorer onForget={onForget} />)
    forget()
    click('Undo')
    advance(10_000)
    expect(onForget).not.toHaveBeenCalled()
    forget()
    advance(6000)
    expect(onForget).toHaveBeenCalledTimes(1)
    click(`Forget: ${sampleMemories[3].text}`)
    view.unmount()
    expect(onForget).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('agent network', () => {
  it('routes around a cut link from the moment it is cut', () => {
    const cut = [{ link: linkId('coder', 'runner'), at: 3000, up: false }]
    expect(route(linksAt(sampleLinks, cut, 0), 'coder', 'runner')).toEqual(['coder', 'runner'])
    expect(route(linksAt(sampleLinks, cut, 4000), 'coder', 'runner')).toHaveLength(4)
    expect(route([], 'coder', 'runner')).toBeNull()
    expect(deliveryAt(sampleMessages[3], null, 5000)).toBe('failed')
  })
  it('cuts a link, sends a message and resets from the screen', () => {
    const onSend = vi.fn()
    // Without exit animations the removed row leaves at once.
    document.documentElement.dataset.motion = 'reduced'
    render(<AgentCommunicationNetwork onSend={onSend} />)
    click('Coder · Runner')
    expect(screen.getByRole('button', { name: 'Coder · Runner' }).getAttribute('aria-pressed')).toBe('false')
    click('Send')
    expect(onSend).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Share your latest findings')).toBeTruthy()
    click('Reset')
    advance(100)
    expect(screen.queryByText('Share your latest findings')).toBeNull()
    expect(screen.getByRole('button', { name: 'Coder · Runner' }).getAttribute('aria-pressed')).toBe('true')
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('workflow builder', () => {
  const state: WorkflowState = { nodes: sampleWorkflow, runs: {}, made: 5 }
  const ticks = (st: WorkflowState, n: number) => Array.from({ length: n }).reduce<WorkflowState>((s) => workflowReducer(s, { type: 'tick', ms: 100 }), st)

  it('refuses connections that would loop', () => {
    expect(createsCycle(sampleWorkflow, 'n1', 'n5')).toBe(true)
    expect(createsCycle(sampleWorkflow, 'n3', 'n2')).toBe(false)
    expect(workflowReducer(state, { type: 'after', id: 'n1', after: ['n5'] }).nodes[0].after).toEqual([])
    expect(stagesOf(sampleWorkflow).map((x) => x.length)).toEqual([1, 2, 1, 1])
  })
  it('keeps the chain connected when a step is removed', () => {
    expect(workflowReducer(state, { type: 'remove', id: 'n4' }).nodes.find((n) => n.id === 'n5')!.after).toEqual(['n2', 'n3'])
  })
  it('fails once, retries, waits for approval and finishes', () => {
    let st = ticks(state, 60)
    expect(st.runs.n3.state).toBe('failed')
    expect(st.runs.n4).toBeUndefined()
    st = ticks(workflowReducer(st, { type: 'retry', id: 'n3' }), 30)
    expect(st.runs.n4.state).toBe('waiting')
    st = ticks(workflowReducer(st, { type: 'decide', id: 'n4', approve: true }), 30)
    expect(st.runs.n5.state).toBe('done')
  })
  it('runs from the screen and calls onComplete once', () => {
    const onComplete = vi.fn()
    render(<AgentWorkflowBuilder onComplete={onComplete} />)
    click('Run')
    advance(8000)
    click('Retry')
    advance(4000)
    click('Approve')
    advance(4000)
    expect(screen.getByRole('status').textContent).toBe('Workflow finished.')
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('clears its timer when unmounted mid run', () => {
    const view = render(<AgentWorkflowBuilder />)
    click('Run')
    advance(500)
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('workspace activity', () => {
  const agents = ['Coder']
  const files = ['a.ts']
  it('refuses edits to a locked file', () => {
    let st = initWorkspace(5, agents, files, 0)
    st = workspaceReducer(st, { type: 'lock', file: 'a.ts' })
    for (let i = 0; i < 20; i++) st = workspaceReducer(st, { type: 'advance', seed: 5, agents, files })
    expect(st.events.some((e) => e.kind === 'edit')).toBe(false)
    expect(st.events.some((e) => e.kind === 'blocked')).toBe(true)
    expect(nextEvent(5, 3, agents, files, [])).toEqual(nextEvent(5, 3, agents, files, []))
  })
  it('streams, pauses and leaves no timer behind', () => {
    const view = render(<AgentWorkspaceActivity />)
    const rows = () => screen.getByRole('list', { name: 'Events, newest first' }).children.length
    const start = rows()
    click('Go live')
    advance(3000)
    expect(rows()).toBeGreaterThan(start)
    click('Pause')
    const held = rows()
    advance(5000)
    expect(rows()).toBe(held)
    click('Go live')
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})