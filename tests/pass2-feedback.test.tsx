import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Countdown } from '../src/components/feedback/countdown/countdown'
import { LimitUpsell } from '../src/components/feedback/limit-upsell/limit-upsell'
import { Progress } from '../src/components/feedback/progress/progress'
import { ToastStack, ToastStackProvider, useToastStack } from '../src/components/feedback/toast-stack/toast-stack'
import { FileFolder } from '../src/components/special/file-folder/file-folder'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('feedback/countdown', () => {
  it('shows the real time left on its first client render instead of zeros', () => {
    const now = Date.UTC(2026, 0, 1)
    render(<Countdown target={now + 10_000} clock={() => now} label="Launch in" />)
    expect(screen.getByRole('timer', { name: 'Launch in' }).textContent).toContain('10 seconds')
  })
})

describe('feedback/progress', () => {
  it('marks only a zero milestone as the start, so later names stay centred on their ticks', () => {
    render(<Progress value={50} milestones={[{ at: 25, label: 'Uploaded' }, { at: 100, label: 'Saved' }]} />)
    expect(screen.getByText('Uploaded').hasAttribute('data-start')).toBe(false)
    expect(screen.getByText('Saved').hasAttribute('data-end')).toBe(true)
  })
})

function Publish({ type }: { type: 'success' | 'loading' }) {
  const toasts = useToastStack()
  return <button type="button" onClick={() => toasts.toast({ type, title: `A ${type} notice` })}>Publish</button>
}

describe('feedback/toast-stack', () => {
  const drain = (container: HTMLElement) => container.querySelector('li span[data-type][aria-hidden="true"]:not([class*="icon"])')

  it('draws the time left for a toast that will close itself, and stops it while the stack is hovered', () => {
    const { container } = render(<ToastStackProvider><Publish type="success" /><ToastStack /></ToastStackProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    const bar = drain(container) as HTMLElement
    expect(bar.style.getPropertyValue('--toast-duration')).toBe('5000ms')
    expect(bar.hasAttribute('data-paused')).toBe(false)
    act(() => { fireEvent.pointerEnter(container.querySelector('ol')!, { pointerType: 'mouse' }); fireEvent.pointerMove(container.querySelector('ol')!, { pointerType: 'mouse' }) })
    expect((drain(container) as HTMLElement).hasAttribute('data-paused')).toBe(true)
  })

  it('draws no clock for a toast that waits for an update', () => {
    const { container } = render(<ToastStackProvider><Publish type="loading" /><ToastStack /></ToastStackProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(drain(container)).toBeNull()
  })
})

describe('feedback/limit-upsell', () => {
  it('moves to the later view and back', () => {
    render(<LimitUpsell />)
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(screen.getByRole('button', { name: 'See the Team plan' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'See the Team plan' }))
    expect(screen.getByRole('button', { name: 'Upgrade to Team' })).toBeTruthy()
  })
})

describe('special/file-folder', () => {
  it('stays open when a click follows the hover that opened it, and closes on the next click', () => {
    render(<FileFolder />)
    const folder = screen.getByRole('button', { name: /Moodboard/ })
    fireEvent.pointerEnter(folder.parentElement!, { pointerType: 'mouse' })
    expect(folder.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(folder)
    expect(folder.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(folder)
    expect(folder.getAttribute('aria-expanded')).toBe('false')
  })
})
