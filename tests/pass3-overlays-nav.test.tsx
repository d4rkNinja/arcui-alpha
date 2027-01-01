import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SelectionToolbarDemo } from '../src/blocks/navigation/selection-toolbar'
import { SidebarRail } from '../src/blocks/navigation/sidebar-rail'
import { Pagination } from '../src/components/navigation/pagination/pagination'
import { ReadingOutline } from '../src/components/navigation/reading-outline/reading-outline'
import { Sidebar } from '../src/components/navigation/sidebar/sidebar'
import { WorkspaceSwitcher } from '../src/components/navigation/workspace-switcher/workspace-switcher'
import { Dialog, DialogContent, DialogTrigger } from '../src/components/overlays/dialog/dialog'
import { Drawer, DrawerContent, DrawerTrigger } from '../src/components/overlays/drawer/drawer'
import { DropdownMenu } from '../src/components/overlays/dropdown-menu/dropdown-menu'
import { SharePanel } from '../src/components/overlays/share-panel/share-panel'

afterEach(() => { cleanup(); vi.restoreAllMocks() })
const setup = (ui: ReactElement) => ({ user: userEvent.setup(), ...render(ui) })

describe('nested overlays close one layer per Escape', () => {
  it('closes a menu inside a dialog before the dialog, then returns focus', async () => {
    const { user } = setup(<Dialog><DialogTrigger>Open release</DialogTrigger><DialogContent title="Release"><DropdownMenu label="Actions" items={[{ label: 'Copy link' }]} /></DialogContent></Dialog>)
    const trigger = screen.getByRole('button', { name: 'Open release' })
    await user.click(trigger)
    const actions = await screen.findByRole('button', { name: /actions/i })
    actions.focus()
    await user.keyboard('{Enter}')
    await screen.findByRole('menu')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(screen.getByRole('dialog', { name: 'Release' })).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(actions))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Release' })).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('closes the workspace menu before the drawer that holds it', async () => {
    const { user } = setup(<Drawer><DrawerTrigger>Open menu</DrawerTrigger><DrawerContent title="Menu"><WorkspaceSwitcher /></DrawerContent></Drawer>)
    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    const current = await screen.findByRole('button', { name: /northwind studio/i })
    await user.click(current)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('combobox', { name: /find a workspace/i })))
    await user.keyboard('har')
    await user.keyboard('{Escape}')
    expect((screen.getByRole('combobox', { name: /find a workspace/i }) as HTMLInputElement).value).toBe('')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(current.getAttribute('aria-expanded')).toBe('false'))
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeTruthy()
    expect(document.activeElement).toBe(current)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull())
  })

  it('closes the access list before the phone share sheet', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({ matches: query === '(max-width: 520px)', media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }) as unknown as MediaQueryList)
    const { user } = setup(<SharePanel />)
    await user.click(screen.getByRole('button', { name: 'Share' }))
    await screen.findByRole('dialog', { name: 'Share' })
    await user.click(screen.getByRole('button', { name: /invited people/i }))
    await screen.findByRole('listbox', { name: /who can open/i })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('listbox', { name: /who can open/i })).toBeNull())
    expect(screen.getByRole('dialog', { name: 'Share' })).toBeTruthy()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Share' })).toBeNull())
  })
})

describe('focus stays in reach', () => {
  it('steps out of a submenu with Escape before closing the menu', async () => {
    const { user } = setup(<DropdownMenu label="Actions" items={[{ label: 'Export', submenu: [{ label: 'As CSV' }] }]} />)
    screen.getByRole('button', { name: /actions/i }).focus()
    await user.keyboard('{Enter}')
    const parent = await screen.findByRole('menuitem', { name: 'Export' })
    await user.keyboard('{ArrowRight}')
    await screen.findByRole('menuitem', { name: 'As CSV' })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menuitem', { name: 'As CSV' })).toBeNull())
    expect(screen.getByRole('menuitem', { name: 'Export' })).toBeTruthy()
    expect(document.activeElement).toBe(parent)
  })

  it('returns to the workspace search after leaving the create form', async () => {
    const { user } = setup(<WorkspaceSwitcher />)
    await user.click(screen.getByRole('button', { name: /northwind studio/i }))
    await user.click(await screen.findByText('Create workspace'))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('combobox', { name: /find a workspace/i })))
  })

  it('moves focus to Undo after a bulk delete and back to the list after undoing', async () => {
    const { user } = setup(<SelectionToolbarDemo />)
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const undo = await screen.findByRole('button', { name: 'Undo' })
    expect(document.activeElement).toBe(undo)
    await user.keyboard('{Enter}')
    await waitFor(() => expect(document.activeElement?.getAttribute('role')).toBe('checkbox'))
  })

  it('unfolds the icon rail to reach the pages under a row', async () => {
    const { user } = setup(<SidebarRail defaultCollapsed />)
    await user.click(within(screen.getByRole('navigation', { name: 'Primary' })).getByRole('button', { name: 'Projects' }))
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Checkout redesign'))
  })
})

describe('navigation', () => {
  it('groups large page ranges the same way on every machine', () => {
    const { container } = render(<Pagination page={150} pageCount={200} total={2000} pageSize={10} onPageChange={() => {}} />)
    expect(container.querySelector('p')?.textContent).toBe('1,491 to 1,500 of 2,000')
  })

  it('lets the sidebar follow the page theme except for the dark voice layout', () => {
    const { rerender } = render(<Sidebar variant="research" />)
    expect(screen.getByRole('complementary').hasAttribute('data-theme')).toBe(false)
    rerender(<Sidebar variant="voice" />)
    expect(screen.getByRole('complementary').getAttribute('data-theme')).toBe('dark')
  })

  it('folds the reading outline under a disclosure that Escape closes', async () => {
    const { user } = setup(<ReadingOutline />)
    const toggle = screen.getByRole('button', { name: /on this page/i })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    screen.getByRole('link', { name: 'What we watch' }).focus()
    await user.keyboard('{Escape}')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle)
    await user.click(toggle)
    await user.click(screen.getByRole('link', { name: 'What we watch' }))
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })
})
