import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { AgentHandoffs, handoffSampleSteps } from '../src/components/data-display/agent-handoffs/agent-handoffs'
import { arcGeometry } from '../src/components/data-display/agent-handoffs/agent-handoffs-geometry'
import { AvatarGroup } from '../src/components/data-display/avatar-group/avatar-group'
import { Card } from '../src/components/data-display/card/card'
import { Kanban } from '../src/components/data-display/kanban/kanban'

afterEach(cleanup)

describe('agent-handoffs', () => {
  const ids = ['inbox', 'triage', 'engineer', 'reviewer', 'release']

  it('calls only returned work sent back, not the last pass to the start of the row', () => {
    const rework = arcGeometry(640, ids, handoffSampleSteps).arcs.map((arc) => arc.rework)
    // Only reviewer to engineer. The resubmission after it and the release to inbox pass are ordinary handoffs.
    expect(rework).toEqual([false, false, false, true, false, false, false])
  })

  it('lets the caller say a pass was returned', () => {
    const steps = [{ from: 'inbox', to: 'triage', tokens: 1, sentBack: true }]
    expect(arcGeometry(640, ids, steps).arcs[0].rework).toBe(true)
  })

  it('plays a handoff appended while the playhead is at the end', () => {
    const first = handoffSampleSteps.slice(0, 2)
    const end = first.reduce((sum, step) => sum + step.seconds, 0)
    const { rerender } = render(<AgentHandoffs handoffs={first} defaultTime={end} />)
    rerender(<AgentHandoffs handoffs={handoffSampleSteps.slice(0, 3)} defaultTime={end} />)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    expect(screen.getByRole('slider', { name: 'Time in the run' }).getAttribute('aria-valuetext')).toContain('handoff 3 of 3')
  })

  it('stays put when the viewer is looking at an earlier part of the run', () => {
    const { rerender } = render(<AgentHandoffs handoffs={handoffSampleSteps.slice(0, 2)} defaultTime={5} />)
    rerender(<AgentHandoffs handoffs={handoffSampleSteps.slice(0, 3)} defaultTime={5} />)
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    expect(screen.getByRole('slider', { name: 'Time in the run' }).getAttribute('aria-valuetext')).toContain('handoff 1 of 3')
  })
})

describe('avatar-group', () => {
  it('reaches each name by keyboard and hides the bubble with Escape', async () => {
    const user = userEvent.setup()
    render(<AvatarGroup members={[{ name: 'Priya Nair', detail: 'Product' }, { name: 'Owen Blake' }]} />)
    await user.tab()
    const first = screen.getByRole('img', { name: 'Priya Nair' })
    expect(document.activeElement).toBe(first)
    expect(first.getAttribute('aria-description')).toBe('Product')
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('img', { name: 'Owen Blake' }))
    await act(async () => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }) })
    expect(document.activeElement).toBe(screen.getByRole('img', { name: 'Owen Blake' }))
  })
})

describe('card', () => {
  it('marks only a card that opens', () => {
    const media = <img alt="" />
    const { container, rerender } = render(<Card title="Plain" media={media} />)
    expect(container.querySelector('[class*="expandHint"]')).toBeNull()
    rerender(<Card title="Opens" media={media} details={<p>More</p>} />)
    expect(container.querySelector('[class*="expandHint"]')?.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('kanban', () => {
  const lane = (name: string) => within(screen.getByRole('region', { name }))

  it('moves a card between lanes with Alt and the side arrows', () => {
    render(<Kanban />)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Move Write docs right' }), { key: 'ArrowRight', altKey: true })
    expect(lane('In progress').getByRole('button', { name: 'Move Write docs left' })).toBeTruthy()
  })

  it('does nothing past the first lane', () => {
    render(<Kanban />)
    const control = screen.getByRole('button', { name: 'Move Write docs right' })
    fireEvent.keyDown(control, { key: 'ArrowLeft', altKey: true })
    expect(lane('To do').getByRole('button', { name: 'Move Write docs right' })).toBe(control)
  })
})
