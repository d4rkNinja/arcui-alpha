import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ActionSystem } from '../src/components/actions/action-system/action-system'
import { UndoHistoryDemo } from '../src/components/actions/undo-history/undo-history'
import { UnsavedBar } from '../src/components/feedback/unsaved-bar/unsaved-bar'
import { filterQuery, FilterBuilder } from '../src/components/inputs/filter-builder/filter-builder'

afterEach(cleanup)

describe('action system', () => {
  it('runs an action from its button and from its shortcut', async () => {
    const run = vi.fn()
    const user = userEvent.setup()
    render(<ActionSystem actions={[{ id: 'a', label: 'Archive', shortcut: 'e', run }]} />)
    await user.click(screen.getByRole('button', { name: /Archive/ }))
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1))
    await user.keyboard('e')
    await waitFor(() => expect(run).toHaveBeenCalledTimes(2))
  })

  it('asks before a confirm action and offers undo afterwards', async () => {
    const run = vi.fn()
    const undo = vi.fn()
    const user = userEvent.setup()
    render(<ActionSystem actions={[{ id: 'd', label: 'Delete', confirm: 'Delete it?', run, undo }]} />)
    await user.click(screen.getByRole('button', { name: /Delete/ }))
    expect(run).not.toHaveBeenCalled()
    const confirm = screen.getByRole('group', { name: 'Confirm action' })
    await user.click(confirm.querySelectorAll('button')[1])
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1))
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(undo).toHaveBeenCalledTimes(1)
  })
})

describe('new editing components', () => {
  it('undoes and redoes a list change', async () => {
    const user = userEvent.setup()
    render(<UndoHistoryDemo />)
    await user.type(screen.getByRole('textbox'), 'Bread{Enter}')
    expect(screen.getByText('Bread')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /^Undo/ }))
    await waitFor(() => expect(screen.queryByText('Bread')).toBeNull())
    await user.click(screen.getByRole('button', { name: /^Redo/ }))
    expect(await screen.findByText('Bread')).toBeTruthy()
  })

  it('saves unsaved changes and keeps the bar when the save fails', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('No connection.'))
    const user = userEvent.setup()
    render(<UnsavedBar dirty onSave={save} />)
    await user.click(screen.getByRole('button', { name: /^Save/ }))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect((await screen.findAllByText(/No connection/)).length).toBeGreaterThan(0)
  })

  it('writes the filter rows as a readable query', () => {
    render(<FilterBuilder />)
    expect(screen.getByText(/Plan is "Pro" and Seats is at least 5/)).toBeTruthy()
    expect(filterQuery([], [])).toBeTypeOf('string')
  })

  it('keeps multi-choice labels intact and skips cleared choices', () => {
    const fields = [{ id: 'team', type: 'select' as const, label: 'Team' }]
    const row = { id: '1', field: 'team', operator: 'any', join: 'and' as const, value: 'One, two', values: ['One, two', 'Three'] }
    expect(filterQuery([row], fields)).toBe('Team is any of "One, two", "Three"')
    expect(filterQuery([{ ...row, operator: 'none' }], fields)).toBe('Team is none of "One, two", "Three"')
    expect(filterQuery([{ ...row, values: [] }], fields)).toBe('')
  })
})
