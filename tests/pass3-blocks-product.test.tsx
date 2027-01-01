import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { FileManager } from '../src/blocks/files/file-manager'
import { ReleaseReadiness } from '../src/blocks/projects/release-readiness'

describe('pass3 blocks-product', () => {
  it('file manager shows the chosen folder and only that folder', async () => {
    const user = userEvent.setup()
    render(<FileManager />)
    await user.click(screen.getByRole('button', { name: /^Media 2 files/ }))
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Documents files' })).toBeNull())
    expect(screen.getByRole('list', { name: 'Media files' }).textContent).toContain('MP4 · 120 MB')
  })

  it('release checklist reports each check and can start again', async () => {
    const user = userEvent.setup()
    render(<ReleaseReadiness items={[{ id: 'a', title: 'A', done: true }, 'b']} onShip={() => {}} />)
    const bar = screen.getByRole('progressbar', { name: 'Checks confirmed' })
    expect(bar.getAttribute('aria-valuenow')).toBe('1')
    await user.click(screen.getByRole('checkbox', { name: 'b' }))
    expect(bar.getAttribute('aria-valuenow')).toBe('2')
    await user.click(screen.getByRole('button', { name: 'Ship release' }))
    await user.click(await screen.findByRole('button', { name: 'Start again' }))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'b' }).getAttribute('aria-checked')).toBe('false'))
    expect(screen.getByRole('checkbox', { name: 'A' }).getAttribute('aria-checked')).toBe('true')
  })
})
