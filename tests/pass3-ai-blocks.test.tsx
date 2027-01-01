import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentApprovals } from '../src/blocks/ai/agent-approvals'
import { AnswerCard } from '../src/blocks/ai/answer-card'
import { AssistantPanel } from '../src/blocks/ai/assistant-panel'
import { DocumentExtract } from '../src/blocks/ai/document-extract'
import { KnowledgeBase } from '../src/blocks/ai/knowledge-base'
import { ModelPicker } from '../src/blocks/ai/model-picker'

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const advance = (ms: number) => { for (let t = 0; t < ms; t += 50) act(() => { vi.advanceTimersByTime(50) }) }
const advanceAsync = async (ms: number) => { for (let t = 0; t < ms; t += 50) await act(async () => { await vi.advanceTimersByTimeAsync(50) }) }

beforeEach(() => {
  document.documentElement.dataset.motion = 'reduced'
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
})
afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.motion
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('blocks/agent-approvals run again', () => {
  it('restarts a stopped call from zero and finishes it', async () => {
    render(<AgentApprovals />)
    fireEvent.click(screen.getByRole('button', { name: /^Approve/ }))
    await advanceAsync(2000)
    click('Stop: Deploy web app to production')
    const calls = screen.getByRole('list', { name: 'Approved calls' })
    click('Run again: Deploy web app to production')
    expect(within(calls).getByText(/^Running/)).toBeTruthy()
    await advanceAsync(6000)
    expect(within(calls).getByText('Finished')).toBeTruthy()
  })
})

describe('blocks/answer-card reply actions', () => {
  it('keeps the actions out of the way until the reply has finished', () => {
    render(<AnswerCard />)
    const actions = screen.getByRole('group', { name: 'Reply actions' })
    expect(actions.hasAttribute('data-streaming')).toBe(true)
    expect(screen.getByRole('button', { name: 'Copy text' }).hasAttribute('disabled')).toBe(true)
    advance(20_000)
    expect(actions.hasAttribute('data-streaming')).toBe(false)
    expect(screen.getByRole('button', { name: 'Copy text' }).hasAttribute('disabled')).toBe(false)
  })
})

describe('blocks/assistant-panel narrow frame', () => {
  const narrow = () => vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(360)
  it('does not cover the page until asked', () => {
    narrow()
    render(<AssistantPanel />)
    expect(screen.queryByRole('button', { name: 'Close assistant' })).toBeNull()
    click('Open Assistant')
    expect(screen.getByRole('button', { name: 'Close assistant' })).toBeTruthy()
  })
  it('still starts open there when the caller asks for it', () => {
    narrow()
    render(<AssistantPanel defaultOpen />)
    expect(screen.getByRole('button', { name: 'Close assistant' })).toBeTruthy()
  })
})

describe('blocks/document-extract unread fields', () => {
  it('names the type of each empty slot and drops it once the value lands', () => {
    const { container } = render(<DocumentExtract />)
    const vendor = () => container.querySelector('[data-field="vendor"]')!
    expect(vendor().textContent).toContain('Text')
    click(/Extract/)
    advance(1000)
    expect(vendor().querySelector('input')?.value).toBe('Fernwood Studio')
    expect(vendor().textContent).not.toContain('Text')
  })
})

describe('blocks/model-picker comparison', () => {
  it('says what the bars compare and keeps them out of the accessible tree', () => {
    const { container } = render(<ModelPicker />)
    expect(screen.getByText(/bars compare the catalog/)).toBeTruthy()
    const facts = container.querySelector('dl')!
    expect(facts.querySelectorAll('dd[aria-hidden="true"]')).toHaveLength(3)
    expect(facts.textContent).toContain('400K')
  })
})

describe('blocks/knowledge-base views', () => {
  it('switches views and back', async () => {
    render(<KnowledgeBase />)
    click(/Test retrieval/)
    await advanceAsync(600)
    expect(screen.getByText('Test a question')).toBeTruthy()
    click(/^Sources/)
    await advanceAsync(600)
    expect(screen.getByRole('list', { name: 'Sources' })).toBeTruthy()
  })
})
