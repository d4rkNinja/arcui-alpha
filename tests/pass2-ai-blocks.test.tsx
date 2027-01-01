import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentApprovals } from '../src/blocks/ai/agent-approvals'
import { AgentSession } from '../src/blocks/ai/agent-session'
import { AnswerCard } from '../src/blocks/ai/answer-card'
import { AssistantPanel } from '../src/blocks/ai/assistant-panel'
import { CallInsights } from '../src/blocks/ai/call-insights'
import { ChatWorkspace } from '../src/blocks/ai/chat-workspace'
import { DocumentExtract } from '../src/blocks/ai/document-extract'
import { EvalSuite } from '../src/blocks/ai/eval-suite'
import { ModelCompare } from '../src/blocks/ai/model-compare'
import { ModelPicker } from '../src/blocks/ai/model-picker'
import { AiFeatureLaunch } from '../src/blocks/ai/feature-launch'
import { lookUp, tidy } from '../src/blocks/ai/feature-launch-try'
import { InlineAiEdit } from '../src/blocks/ai/inline-ai-edit'
import { KnowledgeBase } from '../src/blocks/ai/knowledge-base'
import { PromptComposer } from '../src/blocks/ai/prompt-composer'
import { PromptLab } from '../src/blocks/ai/prompt-lab'
import { ScheduledAgents } from '../src/blocks/ai/scheduled-agents'
import { SmartScheduler } from '../src/blocks/ai/smart-scheduler'
import { AiSearchBar } from '../src/blocks/ai/smart-search'
import { Orchestration } from '../src/blocks/ai/orchestration'
import { TaskQueue } from '../src/blocks/ai/task-queue'

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const query = (name: string | RegExp) => screen.queryByRole('button', { name })
/** One act per step, so each tick sees the render the last one caused, as in a browser. */
const advance = (ms: number) => { for (let t = 0; t < ms; t += 50) act(() => { vi.advanceTimersByTime(50) }) }
/** The same, letting promises settle between steps. */
const advanceAsync = async (ms: number) => { for (let t = 0; t < ms; t += 50) await act(async () => { await vi.advanceTimersByTimeAsync(50) }) }
/** Unmounting mid run must leave nothing scheduled. */
const unmountsClean = (unmount: () => void) => {
  unmount()
  act(() => { vi.runOnlyPendingTimers() })
  expect(vi.getTimerCount()).toBe(0)
}

beforeEach(() => {
  document.documentElement.dataset.motion = 'reduced'
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
})
afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.motion
  vi.useRealTimers()
})

describe('blocks/model-picker test replies', () => {
  const runs = () => screen.getByRole('list', { name: 'Test replies, newest first' })

  it('streams a reply, stops it, asks again and clears', () => {
    render(<ModelPicker />)
    click('Ask Atlas Large')
    advance(400)
    click('Stop')
    expect(within(runs()).getByText('Stopped')).toBeTruthy()
    const frozen = screen.getByRole('region', { name: 'Test reply' }).textContent
    advance(3000)
    expect(screen.getByRole('region', { name: 'Test reply' }).textContent).toBe(frozen)
    click('Ask again')
    advance(20_000)
    expect(screen.getByText(/in batches of 20\./)).toBeTruthy()
    expect(within(runs()).getAllByRole('button')).toHaveLength(2)
    click('Clear')
    expect(query('Clear')).toBeNull()
    expect(query('Ask Atlas Large')).toBeTruthy()
  })

  // The three row cap is checked in a real browser: jsdom never finishes the exit of a removed row.
  it('never runs two replies at once', () => {
    render(<ModelPicker />)
    for (let i = 0; i < 5; i++) {
      click(/^Ask/)
      expect(screen.getAllByRole('button', { name: 'Stop' })).toHaveLength(1)
      click('Stop')
    }
  })

  it('leaves no timer behind when unmounted mid reply', () => {
    const { unmount } = render(<ModelPicker />)
    click('Ask Atlas Large')
    advance(200)
    unmountsClean(unmount)
  })

  it('has no test replies without the summary', () => {
    render(<ModelPicker showSummary={false} />)
    expect(screen.queryByRole('region', { name: 'Test reply' })).toBeNull()
  })
})

describe('blocks/document-extract run', () => {
  it('stops, resumes without rereading, and restores an edit', () => {
    render(<DocumentExtract />)
    click('Extract')
    advance(1500)
    click('Stop')
    const vendor = screen.getByRole('textbox', { name: 'Vendor' }) as HTMLInputElement
    expect(vendor.value).toBe('Fernwood Studio')
    fireEvent.change(vendor, { target: { value: 'Fernwood Studio Ltd' } })
    click('Resume')
    advance(30_000)
    expect((screen.getByRole('textbox', { name: 'Vendor' }) as HTMLInputElement).value).toBe('Fernwood Studio Ltd')
    click('Restore Vendor to what was read')
    expect((screen.getByRole('textbox', { name: 'Vendor' }) as HTMLInputElement).value).toBe('Fernwood Studio')
    expect(query('Extract again')).toBeTruthy()
  })

  it('leaves no timer behind when unmounted mid run', () => {
    const { unmount } = render(<DocumentExtract />)
    click('Extract')
    advance(700)
    unmountsClean(unmount)
  })
})

describe('blocks/eval-suite run', () => {
  it('stops, resumes from the same cases and can start over', () => {
    render(<EvalSuite />)
    expect(query(/^Refunds/)).toHaveProperty('disabled', true)
    click('Run suite')
    advance(1500)
    click('Stop')
    const counted = screen.getByRole('button', { name: /^Refunds/ }).getAttribute('aria-label')
    advance(3000)
    expect(screen.getByRole('button', { name: /^Refunds/ }).getAttribute('aria-label')).toBe(counted)
    expect(query('Start over')).toBeTruthy()
    click('Resume')
    advance(60_000)
    expect(query('Run again')).toBeTruthy()
    expect(query('Start over')).toBeNull()
  })

  it('leaves no timer behind when unmounted mid run', () => {
    const { unmount } = render(<EvalSuite />)
    click('Run suite')
    advance(700)
    unmountsClean(unmount)
  })
})

describe('blocks/agent-approvals simulated execution', () => {
  // A settled card stays in jsdom until its exit ends, so the live button is the last one.
  const press = (name: RegExp) => fireEvent.click(screen.getAllByRole('button', { name }).at(-1)!)
  it('runs an approved call once, stops it, and restores the samples', async () => {
    render(<AgentApprovals />)
    const approve = screen.getByRole('button', { name: /^Approve/ })
    fireEvent.click(approve)
    fireEvent.click(approve)
    await advanceAsync(2000)
    const calls = screen.getByRole('list', { name: 'Approved calls' })
    expect(within(calls).getAllByRole('listitem')).toHaveLength(1)
    click('Stop: Deploy web app to production')
    const at = within(calls).getByText(/^Stopped at/).textContent
    await advanceAsync(3000)
    expect(within(calls).getByText(/^Stopped at/).textContent).toBe(at)
    for (let i = 0; i < 3; i++) { press(/^Approve/); await advanceAsync(2000) }
    await advanceAsync(6000)
    click('Restore sample requests')
    expect(screen.getByRole('list', { name: 'Waiting requests' })).toBeTruthy()
    expect(query(/^Stop:/)).toBeNull()
  })

  it('does not run a denied call, and leaves no timer behind', async () => {
    const { unmount } = render(<AgentApprovals />)
    click(/^Deny/)
    await advanceAsync(2000)
    expect(screen.queryByRole('list', { name: 'Approved calls' })).toBeNull()
    press(/^Approve/)
    await advanceAsync(1600)
    unmountsClean(unmount)
  })
})

describe('blocks/agent-session stop and resume', () => {
  it('holds the clock while paused and carries on after', () => {
    render(<AgentSession />)
    advance(500)
    click('Stop')
    const time = screen.getByLabelText('Elapsed time').textContent
    const share = screen.getByRole('progressbar', { name: 'Run progress' }).getAttribute('aria-valuenow')
    advance(5000)
    expect(screen.getByLabelText('Elapsed time').textContent).toBe(time)
    expect(screen.getByRole('progressbar', { name: 'Run progress' }).getAttribute('aria-valuenow')).toBe(share)
    click('Resume')
    advance(12_000)
    expect(query('Approve')).toBeTruthy()
    expect(query('Stop')).toBeNull()
  })

  it('leaves no timer behind when unmounted mid run', () => {
    const { unmount } = render(<AgentSession />)
    advance(400)
    unmountsClean(unmount)
  })
})

describe('blocks/answer-card stop and carry on', () => {
  it('keeps the partial reply and finishes it from where it stopped', () => {
    render(<AnswerCard />)
    advance(1650)
    click('Stop')
    expect(screen.getByText(/Stopped before it finished/)).toBeTruthy()
    expect(screen.queryByText(/nobody is surprised\./)).toBeNull()
    advance(3000)
    expect(screen.queryByText(/nobody is surprised\./)).toBeNull()
    click('Carry on')
    advance(8000)
    expect(screen.getByText(/nobody is surprised\./)).toBeTruthy()
    expect(query('Carry on')).toBeNull()
    expect(query('Previous version')).toBeNull()
  })

  it('handles a stop before the first word', () => {
    const { unmount } = render(<AnswerCard />)
    click('Stop')
    expect(screen.getByText(/Stopped before the first word/)).toBeTruthy()
    click('Carry on')
    advance(400)
    unmountsClean(unmount)
  })
})
describe('blocks/smart-search stop', () => {
  const answer = () => screen.getByRole('region', { name: 'AI answer' })
  // Reduced motion writes the sample answer at once, so there is nothing to stop part way.
  beforeEach(() => { delete document.documentElement.dataset.motion })

  it('stops an answer part way and carries it on', () => {
    render(<AiSearchBar />)
    click('Ask again')
    advance(600)
    click('Stop')
    const partial = answer().textContent
    advance(2000)
    expect(answer().textContent).toBe(partial)
    click('Carry on')
    advance(3000)
    expect(answer().textContent).toMatch(/replay the event with/)
    expect(query('Stop')).toBeNull()
  })

  it('says so when stopped before the first word, and unmounts clean', () => {
    const { unmount } = render(<AiSearchBar />)
    click('Ask again')
    click('Stop')
    advance(2000)
    expect(screen.getByText('Stopped before the first word.')).toBeTruthy()
    expect(query('Carry on')).toBeNull()
    click('Ask again')
    advance(200)
    unmountsClean(unmount)
  })
})

describe('blocks/smart-scheduler', () => {
  it('pages through other times and stops a search', () => {
    render(<SmartScheduler />)
    const first = screen.getByRole('list', { name: 'Times that fit' }).textContent
    click('Other times')
    expect(screen.getByRole('list', { name: 'Times that fit' }).textContent).not.toBe(first)
    click('Find times')
    click('Stop')
    return advanceAsync(2000).then(() => {
      expect(screen.queryByRole('list', { name: 'Times that fit' })).toBeNull()
      expect(query('Find times')).toBeTruthy()
    })
  })

  it('leaves no timer behind when unmounted mid search', () => {
    const { unmount } = render(<SmartScheduler />)
    click('Find times')
    unmountsClean(unmount)
  })
})

describe('blocks/prompt-lab runs', () => {
  it('lets the prompt change the reply and compares two runs', () => {
    render(<PromptLab />)
    click('Run test')
    advance(8000)
    expect(screen.getByRole('region', { name: 'Reply' }).textContent).toMatch(/escalate/)
    expect(query('Compare runs')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'v1' }))
    click('Run test')
    advance(8000)
    expect(screen.getByRole('region', { name: 'Reply' }).textContent).not.toMatch(/escalate/)
    click('Compare runs')
    expect(screen.getByRole('group', { name: 'Changes since the run before' }).querySelector('del')).toBeTruthy()
  })

  it('stops a run and leaves no timer behind', () => {
    const { unmount } = render(<PromptLab />)
    click('Run test')
    advance(600)
    click('Stop')
    expect(screen.getByRole('region', { name: 'Reply' }).textContent).toMatch(/Stopped/)
    click('Run test')
    advance(300)
    unmountsClean(unmount)
  })
})

describe('blocks/scheduled-agents stop and resume', () => {
  it('remembers the step a run stopped at and carries on from it', () => {
    render(<ScheduledAgents defaultOpenId="triage" />)
    click('Run now')
    advance(1700)
    click('Stop')
    expect(screen.getByText(/^Stopped at step 3 of 4$/)).toBeTruthy()
    advance(3000)
    expect(screen.getByText(/^Stopped at step 3 of 4$/)).toBeTruthy()
    click('Resume')
    advance(1800)
    expect(screen.queryByText(/^Stopped at step/)).toBeNull()
    expect(query('Run now')).toBeTruthy()
  })

  it('leaves no timer behind when unmounted mid run', () => {
    const { unmount } = render(<ScheduledAgents defaultOpenId="triage" />)
    click('Run now')
    advance(900)
    unmountsClean(unmount)
  })
})

describe('blocks/prompt-composer stop, carry on and edit', () => {
  const ask = () => {
    fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: 'Draft release notes' } })
    click('Send message')
  }

  it('carries a stopped answer on, then puts the message back to edit', async () => {
    render(<PromptComposer />)
    ask()
    // 650 ms of thinking, then two words every 20 ms under reduced motion: this lands part way.
    await advanceAsync(800)
    click('Stop generating')
    await advanceAsync(500)
    const log = () => screen.getByRole('log', { name: 'Conversation' })
    expect(log().textContent).toMatch(/You stopped this answer/)
    expect(log().textContent).not.toMatch(/signal you receive/)
    click('Carry on')
    await advanceAsync(3000)
    expect(log().textContent).toMatch(/Stop keeps whatever has arrived\./)
    expect(log().textContent!.match(/This reply is simulated/g)).toHaveLength(1)
    click('Edit')
    expect((screen.getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement).value).toBe('Draft release notes')
  })

  it('leaves no timer behind when unmounted mid answer', async () => {
    const { unmount } = render(<PromptComposer />)
    ask()
    await advanceAsync(1000)
    unmountsClean(unmount)
  })
})

describe('blocks/knowledge-base pause', () => {
  const embedded = () => screen.getByRole('list', { name: 'Sources' }).textContent

  it('holds indexing while paused and carries on after', () => {
    delete document.documentElement.dataset.motion
    render(<KnowledgeBase />)
    advance(400)
    click('Pause')
    const held = embedded()
    advance(3000)
    expect(embedded()).toBe(held)
    click('Resume')
    advance(1000)
    expect(embedded()).not.toBe(held)
  })

  it('leaves no timer behind when unmounted mid indexing', () => {
    const { unmount } = render(<KnowledgeBase />)
    advance(400)
    unmountsClean(unmount)
  })
})

describe('blocks/inline-ai-edit', () => {
  it('renders the document with its history controls', () => {
    const { unmount } = render(<InlineAiEdit />)
    expect(screen.getByText('Billing update for March')).toBeTruthy()
    unmountsClean(unmount)
  })
})

describe('blocks/chat-workspace stop and carry on', () => {
  it('keeps the partial reply and finishes it', () => {
    render(<ChatWorkspace />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Your question' }), { target: { value: 'How do I add an index safely?' } })
    click('Send message')
    const reply = () => screen.getAllByRole('article', { name: 'Assistant' }).at(-1)!
    for (let i = 0; i < 80 && reply().textContent!.length < 90; i++) advance(50)
    click('Stop reply')
    const partial = reply().textContent!
    advance(3000)
    expect(reply().textContent).toBe(partial)
    click('Carry on')
    advance(20_000)
    expect(reply().textContent!.length).toBeGreaterThan(partial.length)
    expect(query('Carry on')).toBeNull()
    expect(query('Send message')).toBeTruthy()
  })

  it('leaves no timer behind when unmounted mid reply', () => {
    const { unmount } = render(<ChatWorkspace />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Your question' }), { target: { value: 'Hello' } })
    click('Send message')
    advance(400)
    unmountsClean(unmount)
  })
})

describe('blocks/call-insights follow ups', () => {
  it('adds a follow up from a moment and removes it again', () => {
    render(<CallInsights />)
    expect(screen.getAllByRole('checkbox')).toHaveLength(3)
    click('Add as next step')
    expect(screen.getByRole('checkbox', { name: 'Answer Jonas on the pricing point at 4:12' })).toBeTruthy()
    click('Remove follow up')
    expect(screen.queryByRole('checkbox', { name: 'Answer Jonas on the pricing point at 4:12' })).toBeNull()
  })

  it('leaves no timer behind when unmounted while a clip plays', () => {
    const { unmount } = render(<CallInsights />)
    click('Play clip')
    advance(600)
    unmountsClean(unmount)
  })
})

describe('blocks/feature-launch trial', () => {
  it('rewrites what the visitor typed and undoes it', () => {
    render(<AiFeatureLaunch />)
    click('Try it now')
    const draft = () => screen.getByRole('textbox', { name: 'Your draft' }) as HTMLTextAreaElement
    fireEvent.change(draft(), { target: { value: 'pls check the export thing tho' } })
    click('Rewrite')
    expect(draft().value).toBe('Please check the export work though.')
    click('Undo')
    expect(draft().value).toBe('pls check the export thing tho')
    click('Back to preview')
    expect(screen.queryByRole('textbox', { name: 'Your draft' })).toBeNull()
  })

  it('answers from the sample pages only, and unmounts clean', () => {
    expect(lookUp('when do we ship?').source).toBe('Launch thread')
    expect(lookUp('who is the chef?').source).toBe('')
    expect(tidy('')).toBe('')
    // The preview only moves, and so only has a pause button, with full motion.
    delete document.documentElement.dataset.motion
    const { unmount } = render(<AiFeatureLaunch />)
    click('Pause preview')
    click('Play preview')
    advance(400)
    unmountsClean(unmount)
  })
})

describe('blocks/orchestration controls', () => {
  it('stops and resumes, leaves one worker out, then runs it again', () => {
    render(<Orchestration />)
    click('Run')
    advance(3500)
    click('Stop')
    const frozen = screen.getByRole('list', { name: 'Workers' }).textContent
    advance(3000)
    expect(screen.getByRole('list', { name: 'Workers' }).textContent).toBe(frozen)
    click('Resume')
    click(/Check payment latency/)
    click('Stop this worker')
    advance(25_000)
    expect(screen.getByText(/^Partial answer, without "Check payment latency"/).textContent).not.toMatch(/latency has not changed/)
    click('Run this worker again')
    advance(25_000)
    expect(screen.getByText(/so most slow payments now fail/)).toBeTruthy()
    expect(query('Run again')).toBeTruthy()
  })

  it('leaves no timer behind when unmounted mid run', () => {
    const { unmount } = render(<Orchestration />)
    click('Run')
    advance(3000)
    unmountsClean(unmount)
  })
})

describe('blocks/task-queue stop and resume', () => {
  it('keeps finished steps when stopped and carries on', () => {
    render(<TaskQueue />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Describe a task' }), { target: { value: 'Add retries' } })
    click('Start task')
    return advanceAsync(4500).then(() => {
      click('Stop')
      const bar = () => screen.getByRole('progressbar', { name: 'Progress of Add retries' })
      const kept = bar().getAttribute('aria-valuenow')
      expect(Number(kept)).toBeGreaterThan(0)
      advance(3000)
      expect(bar().getAttribute('aria-valuenow')).toBe(kept)
      click('Resume')
      advance(8000)
      expect(screen.queryByRole('progressbar', { name: 'Progress of Add retries' })).toBeNull()
      expect(query('Stop')).toBeNull()
    })
  })

  it('leaves no timer behind when unmounted mid run', async () => {
    const { unmount } = render(<TaskQueue />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Describe a task' }), { target: { value: 'Add retries' } })
    click('Start task')
    await advanceAsync(2000)
    unmountsClean(unmount)
  })
})

describe('blocks/model-compare stop and carry on', () => {
  it('votes after a stop, or finishes writing first', () => {
    render(<ModelCompare />)
    advance(1500)
    click('Stop')
    expect(query('Prefer A')).toBeTruthy()
    click('Carry on writing')
    expect(screen.getByText('You can vote when both answers finish.')).toBeTruthy()
    advance(20_000)
    expect(query('Carry on writing')).toBeNull()
    click('Prefer A')
    expect(screen.getByText('You picked Atlas Large')).toBeTruthy()
  })

  it('leaves no timer behind when unmounted mid run', () => {
    const { unmount } = render(<ModelCompare />)
    advance(800)
    unmountsClean(unmount)
  })
})

describe('blocks/assistant-panel stop and regenerate', () => {
  it('stops a reply, regenerates it and applies the edit', async () => {
    render(<AssistantPanel />)
    click('Add a contingency column')
    click('Stop')
    await advanceAsync(1500)
    expect(query('Apply')).toBeNull()
    click('Regenerate')
    await advanceAsync(3000)
    click('Apply')
    // The page cross fades to the new table with real frames, so the card and the announcement are what jsdom can see.
    expect(screen.getByText('Applied to the page')).toBeTruthy()
    expect(screen.getByText('Edit applied to the page. You can undo it.')).toBeTruthy()
    expect(query('Regenerate')).toBeNull()
  })

  it('leaves no timer behind when unmounted while waiting', () => {
    const { unmount } = render(<AssistantPanel />)
    click('Shorten the summary')
    unmountsClean(unmount)
  })
})