import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FilterToolbar, filterOperators, type FilterChip, type FilterField } from '../src/components/data-display/filter-toolbar/filter-toolbar'
import { ExpandingSearch } from '../src/components/inputs/expanding-search/expanding-search'
import { SearchField } from '../src/components/inputs/search-field/search-field'

afterEach(cleanup)

const status: FilterField = { id: 'status', label: 'Status', type: 'multi', operators: filterOperators('multi'), options: ['Open', 'Waiting', 'Solved'] }

function Harness({ fields, initial, onAdd }: { fields: FilterField[]; initial: FilterChip[]; onAdd?: (chip: FilterChip) => void }) {
  const [filters, setFilters] = useState(initial)
  return (
    <FilterToolbar
      filters={filters}
      onRemove={(id) => setFilters((all) => all.filter((f) => f.id !== id))}
      addFilter={{ fields, onAdd: (chip) => { onAdd?.(chip); setFilters((all) => (all.some((f) => f.id === chip.id) ? all.map((f) => (f.id === chip.id ? chip : f)) : [...all, chip])) } }}
    />
  )
}

describe('pass3: filter toolbar', () => {
  it('changes a condition from the chip and keeps the chosen values', async () => {
    const onAdd = vi.fn()
    const user = userEvent.setup()
    render(<Harness fields={[status]} initial={[{ id: 'status', label: 'Status', value: 'Open, Waiting', values: ['Open', 'Waiting'], operator: 'any' }]} onAdd={onAdd} />)
    expect(screen.getByRole('group', { name: 'Status is any of Open, Waiting' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Condition for Status: is any of' }))
    await user.click(screen.getByRole('menuitemradio', { name: 'is none of' }))
    expect(onAdd).toHaveBeenLastCalledWith(expect.objectContaining({ operator: 'none', values: ['Open', 'Waiting'] }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Condition for Status: is none of' })).toBeTruthy())
  })

  it('reports a failed lookup and recovers on retry', async () => {
    let calls = 0
    const owner: FilterField = { id: 'owner', label: 'Owner', type: 'multi', loadOptions: async () => { if (!calls++) throw new Error('offline'); return ['Priya Nair'] } }
    const user = userEvent.setup()
    render(<Harness fields={[owner]} initial={[]} />)
    await user.click(screen.getByRole('button', { name: 'Add filter' }))
    await user.click(screen.getByRole('menuitem', { name: 'Owner' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Could not load options')
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('menuitemcheckbox', { name: 'Priya Nair' })).toBeTruthy()
  })

  it('offers a search only for long or loaded lists', async () => {
    const user = userEvent.setup()
    render(<Harness fields={[status]} initial={[]} />)
    await user.click(screen.getByRole('button', { name: 'Add filter' }))
    await user.click(screen.getByRole('menuitem', { name: 'Status' }))
    expect(await screen.findByRole('menuitemcheckbox', { name: 'Open' })).toBeTruthy()
    expect(screen.queryByRole('searchbox')).toBeNull()
  })
})

describe('pass3: search field', () => {
  it('marks itself invalid and describes the error', () => {
    render(<SearchField label="Search members" value="pri" onValueChange={() => {}} resultCount={2} error="Search is unavailable." />)
    const input = screen.getByRole('searchbox', { name: 'Search members' })
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(input.getAttribute('aria-describedby')!)?.textContent).toBe('Search is unavailable.')
    // A failed search has no count to report.
    expect(screen.getByRole('status').textContent).toBe('')
  })
})

describe('pass3: expanding search', () => {
  it('tells a remote source what is typed and offers a retry on failure', async () => {
    const onQueryChange = vi.fn(), onRetry = vi.fn()
    const user = userEvent.setup()
    render(<ExpandingSearch label="Search" items={[]} error="No answer." onRetry={onRetry} onQueryChange={onQueryChange} />)
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await user.keyboard('bil')
    expect(onQueryChange).toHaveBeenLastCalledWith('bil')
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalled()
  })
})
