import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { SortableDataTable } from '../src/components/data-display/sortable-data-table/sortable-data-table'
import { Timeline } from '../src/components/data-display/timeline/timeline'
import { TreeView, type TreeNode } from '../src/components/data-display/tree-view/tree-view'
import { UsageEstimator } from '../src/components/data-display/usage-estimator/usage-estimator'
import { VirtualList } from '../src/components/data-display/virtual-list/virtual-list'
import { Accordion } from '../src/components/disclosure/accordion/accordion'
import { DesignSyncCard } from '../src/components/disclosure/design-sync-card/design-sync-card'

afterEach(cleanup)

describe('pass3 data-b', () => {
  it('shows no invented total while rates are missing', () => {
    const { container, rerender } = render(<UsageEstimator error="Rates did not load" />)
    expect(screen.getByText('No estimate')).toBeTruthy()
    expect(container.textContent).not.toContain('$0 ')
    rerender(<UsageEstimator loading />)
    expect(screen.getByText('Loading estimate')).toBeTruthy()
    expect(screen.queryByText('No estimate')).toBeNull()
  })

  it('wraps plain virtual rows so long text can be cut with an ellipsis', () => {
    render(<VirtualList count={5} renderRow={(i) => `A very long record name ${i}`} />)
    expect(screen.getByTitle('A very long record name 0')).toBeTruthy()
  })

  it('opens and closes a folder with hundreds of rows', async () => {
    const user = userEvent.setup()
    const nodes: TreeNode[] = [{ id: 'big', label: 'Big', children: Array.from({ length: 200 }, (_, i) => ({ id: `f${i}`, label: `file ${i}` })) }]
    render(<TreeView nodes={nodes} />)
    await user.click(screen.getByRole('treeitem', { name: /Big/ }))
    expect(screen.getAllByRole('treeitem')).toHaveLength(201)
  })

  it('groups large row counts', () => {
    const rows = Array.from({ length: 2000 }, (_, i) => ({ name: `Row ${i}` }))
    render(<SortableDataTable title="Rows" rows={rows} columns={[{ key: 'name', label: 'Name' }]} rowKey="name" pageSize={5} />)
    expect(screen.getByText('2,000 rows')).toBeTruthy()
  })

  it('stands initials in for a person without a portrait', () => {
    render(<Timeline label="Activity" now={Date.UTC(2027, 0, 4, 12)} events={[{ id: 'a', at: Date.UTC(2027, 0, 4, 11), actor: 'Ada Lovelace', title: 'added a note' }]} />)
    expect(screen.getByText('AL')).toBeTruthy()
  })

  it('keeps the question as the accordion trigger name, with its note', () => {
    render(<Accordion items={[{ title: 'Can I cancel?', meta: '3 replies', content: 'Yes.' }]} />)
    const trigger = screen.getByRole('button', { name: /Can I cancel\?.*3 replies/ })
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
  })

  it('adds local messages to the meeting chat', async () => {
    const user = userEvent.setup()
    render(<DesignSyncCard />)
    await user.click(screen.getByRole('button', { name: /Design sync/ }))
    await user.click(screen.getByRole('button', { name: 'Open chat' }))
    expect(screen.getByRole('log').textContent).toContain('No messages yet')
    await user.type(screen.getByRole('textbox', { name: 'Local message' }), 'Ready to review{Enter}')
    expect(within(screen.getByRole('log')).getByText('Ready to review')).toBeTruthy()
  })
})
