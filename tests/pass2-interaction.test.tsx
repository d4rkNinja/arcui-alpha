import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccessPanelDemo } from '../src/components/overlays/access-panel/access-panel'
import { ContextMenu } from '../src/components/overlays/context-menu/context-menu'
import { DropdownMenu } from '../src/components/overlays/dropdown-menu/dropdown-menu'

afterEach(cleanup)
const setup = (ui: ReactElement) => ({ user: userEvent.setup(), ...render(ui) })

describe('context menu', () => {
  const items = (spies: { copy: () => void; move: () => void }) => [
    { id: 'copy', label: 'Copy link', onSelect: spies.copy },
    { id: 'move', label: 'Move to', submenu: [{ id: 'finance', label: 'Finance', onSelect: spies.move }] },
  ]

  it('opens from the keyboard, reaches a nested row and returns focus', async () => {
    const spies = { copy: vi.fn(), move: vi.fn() }
    const { user } = setup(<ContextMenu label="Launch plan" items={items(spies)}><span>Launch plan</span></ContextMenu>)
    const target = screen.getByRole('group', { name: 'Launch plan' })
    target.focus()
    await user.keyboard('{Enter}')
    await screen.findByRole('menu')
    // Opened by keyboard, so the first row already has focus.
    await waitFor(() => expect(document.activeElement?.textContent).toContain('Copy link'))
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(document.activeElement?.textContent).toContain('Move to'))
    await user.keyboard('{ArrowRight}')
    const nested = await screen.findByRole('menuitem', { name: 'Finance' })
    await waitFor(() => expect(document.activeElement).toBe(nested))
    await user.keyboard('{Enter}')
    expect(spies.move).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(document.activeElement).toBe(target))
  })

  it('stays open while a checked row is toggled', async () => {
    const toggle = vi.fn()
    const { user } = setup(<ContextMenu label="Columns" items={[{ id: 'owner', label: 'Owner', checked: true, onSelect: toggle }]}><span>Columns</span></ContextMenu>)
    await user.click(screen.getByRole('group', { name: 'Columns' }))
    const row = await screen.findByRole('menuitemcheckbox', { name: 'Owner' })
    expect(row.getAttribute('aria-checked')).toBe('true')
    await user.click(row)
    expect(toggle).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('menu')).toBeTruthy()
  })
})

describe('dropdown menu on a phone', () => {
  it('unfolds a submenu in place', async () => {
    const original = window.matchMedia
    window.matchMedia = ((query: string) => ({ matches: query === '(max-width: 480px)', media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
    try {
      const pick = vi.fn()
      const { user } = setup(<DropdownMenu label="Actions" items={[{ label: 'Export', submenu: [{ label: 'CSV', onSelect: pick }] }]} />)
      await user.click(screen.getByRole('button', { name: /Actions/ }))
      const parent = await screen.findByRole('menuitem', { name: 'Export' })
      expect(parent.getAttribute('aria-expanded')).toBe('false')
      await user.click(parent)
      expect(parent.getAttribute('aria-expanded')).toBe('true')
      expect(screen.getAllByRole('menu')).toHaveLength(1)
      await user.click(within(screen.getByRole('group', { name: 'Export' })).getByRole('menuitem', { name: 'CSV' }))
      expect(pick).toHaveBeenCalledTimes(1)
    } finally {
      window.matchMedia = original
    }
  })
})

describe('access panel demo', () => {
  it('stays closed until asked, and Escape closes it back to Share', async () => {
    const { user } = setup(<AccessPanelDemo />)
    expect(screen.queryByRole('textbox', { name: 'Email to invite' })).toBeNull()
    const share = screen.getByRole('button', { name: 'Share' })
    await user.click(share)
    await user.click(screen.getByRole('textbox', { name: 'Email to invite' }))
    await user.keyboard('{Escape}{Escape}')
    await waitFor(() => expect(share.getAttribute('aria-expanded')).toBe('false'))
    expect(document.activeElement).toBe(share)
  })
})
