import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RecordTable } from '../src/components/data-display/record-table/record-table'
import { TreeView, type TreeNode } from '../src/components/data-display/tree-view/tree-view'
import { ReorderableList } from '../src/components/data-display/reorderable-list/reorderable-list'
import { CardStack } from '../src/components/data-display/card-stack/card-stack'
import { SortableDataTable } from '../src/components/data-display/sortable-data-table/sortable-data-table'

afterEach(cleanup)

type Row = { name: string; size: number } & Record<string, unknown>
const rows: Row[] = Array.from({ length: 7 }, (_, index) => ({ name: `Row ${index + 1}`, size: 7 - index }))
const columns = [
  { key: 'name', label: 'Name' },
  { key: 'size', label: 'Size' },
]
const names = () => [...document.querySelectorAll('tbody tr[data-key] td[data-primary]')].map((cell) => cell.textContent)

describe('component/sortable-data-table', () => {
  it('pages rows, returns to the first page on sort and keeps selection across pages', async () => {
    const user = userEvent.setup()
    const onSelectionChange = vi.fn()
    render(<SortableDataTable rows={rows} columns={columns} rowKey="name" pageSize={3} selectable onSelectionChange={onSelectionChange} />)
    expect(names()).toEqual(['Row 1', 'Row 2', 'Row 3'])
    await user.click(screen.getByRole('checkbox', { name: 'Select Row 1' }))
    await user.click(screen.getByRole('button', { name: 'Page 3' }))
    expect(names()).toEqual(['Row 7'])
    await user.click(screen.getByRole('checkbox', { name: 'Select Row 7' }))
    expect(onSelectionChange).toHaveBeenLastCalledWith(['Row 1', 'Row 7'])
    await user.click(screen.getByRole('button', { name: /Sort by Size/ }))
    expect(names()).toEqual(['Row 7', 'Row 6', 'Row 5'])
  })

  it('opens and closes a row detail from its button', async () => {
    const user = userEvent.setup()
    render(<SortableDataTable rows={rows.slice(0, 2)} columns={columns} rowKey="name" renderDetail={(row) => <p>Notes for {row.name}</p>} />)
    const toggle = screen.getByRole('button', { name: 'Details for Row 2' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('Notes for Row 2')).toBeTruthy()
    await user.keyboard('{Enter}')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await waitFor(() => expect(screen.queryByText('Notes for Row 2')).toBeNull())
  })
})

describe('component/record-table', () => {
  it('searches, sorts, removes and restores rows', async () => {
    const user = userEvent.setup()
    const onRemove = vi.fn()
    render(<RecordTable onRemove={onRemove} />)
    const first = () => [...document.querySelectorAll('tbody tr td:first-child')].map((cell) => cell.textContent)
    await user.click(screen.getByRole('button', { name: 'Project' }))
    await user.click(screen.getByRole('button', { name: 'Project' }))
    expect(first()).toEqual(['SSO rollout', 'Mobile app', 'Docs refresh', 'Billing revamp'])
    await user.type(screen.getByRole('searchbox'), 'docs')
    expect(first()).toEqual(['Docs refresh'])
    await user.click(screen.getByRole('checkbox', { name: 'Select Docs refresh' }))
    await user.click(screen.getByRole('button', { name: 'Remove' }))
    expect(onRemove).toHaveBeenCalledWith(['2'])
    expect(screen.getByText('1 removed')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(first()).toEqual(['Docs refresh'])
  })
})

describe('component/tree-view', () => {
  it('reorders siblings with Alt and the arrow keys and keeps focus', async () => {
    const user = userEvent.setup()
    function Harness() {
      const [nodes, setNodes] = useState<TreeNode[]>([{ id: 'a', label: 'Alpha', children: [{ id: 'a1', label: 'Child' }] }, { id: 'b', label: 'Beta' }])
      return <TreeView nodes={nodes} onReorder={setNodes} defaultExpandedIds={['a']} />
    }
    render(<Harness />)
    const order = () => screen.getAllByRole('treeitem').map((row) => row.title)
    screen.getByRole('treeitem', { name: /Beta/ }).focus()
    await user.keyboard('{Alt>}{ArrowUp}{/Alt}')
    expect(order()).toEqual(['Beta', 'Alpha', 'Child'])
    expect(document.activeElement?.getAttribute('title')).toBe('Beta')
    expect(screen.getByRole('status').textContent).toBe('Moved Beta to position 1 of 2')
    await user.keyboard('{Alt>}{ArrowUp}{/Alt}')
    expect(order()).toEqual(['Beta', 'Alpha', 'Child'])
  })
})
describe('component/reorderable-list', () => {
  it('moves a row with the arrow keys, keeps focus and announces the position', async () => {
    const user = userEvent.setup()
    function Harness() {
      const [items, setItems] = useState([{ id: 'a', title: 'Alpha' }, { id: 'b', title: 'Beta' }, { id: 'c', title: 'Gamma' }])
      return <ReorderableList items={items} onReorder={setItems} />
    }
    render(<Harness />)
    screen.getByRole('button', { name: /^Reorder Alpha/ }).focus()
    await user.keyboard('{End}')
    expect(screen.getAllByRole('listitem').map((row) => row.querySelector('strong')?.textContent)).toEqual(['Beta', 'Gamma', 'Alpha'])
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Reorder Alpha\. Position 3 of 3/)
    expect(screen.getByRole('status').textContent).toBe('Alpha moved to position 3 of 3')
  })
})
describe('component/card-stack', () => {
  it('keeps focus on the decision button after the last card', async () => {
    const user = userEvent.setup()
    render(<CardStack items={['One']} getKey={(item) => item} getLabel={(item) => item} renderCard={(item) => <p>{item}</p>} labels={{ left: 'Decline', right: 'Approve' }} />)
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(screen.getByText('All cards reviewed')).toBeTruthy())
    expect(document.activeElement?.textContent).toBe('Approve')
  })
  it('says there is nothing to review when the list is empty', () => {
    render(<CardStack items={[] as string[]} getKey={(item) => item} getLabel={(item) => item} renderCard={(item) => <p>{item}</p>} />)
    expect(screen.getByText('Nothing to review')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull()
  })
})