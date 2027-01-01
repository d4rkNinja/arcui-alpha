import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ActionButton } from '../src/components/actions/action-button/action-button'
import { Button } from '../src/components/actions/button/button'
import { ButtonVariants } from '../src/components/actions/button/button-demo'
import { CopyButton } from '../src/components/actions/copy-button/copy-button'
import { DragConfirm } from '../src/components/actions/drag-confirm/drag-confirm'
import { SplitButton } from '../src/components/actions/split-button/split-button'

afterEach(cleanup)

describe('button states', () => {
  it('shows its loading label, stays focusable and swallows presses while loading', async () => {
    const onClick = vi.fn()
    const user = userEvent.setup()
    render(<Button status="loading" loadingLabel="Uploading" onClick={onClick}>Upload file</Button>)
    const button = screen.getByRole('button', { name: 'Uploading' })
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect((button as HTMLButtonElement).disabled).toBe(false)
    await user.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('keeps the label as the name when there is no loading label', () => {
    render(<Button loading>Save</Button>)
    expect(screen.getByRole('button', { name: 'Save' }).getAttribute('aria-busy')).toBe('true')
  })

  it('lists every size in the variants view', () => {
    render(<ButtonVariants />)
    for (const size of ['xs', 'sm', 'md', 'lg']) expect(screen.getAllByRole('button', { name: `Size ${size}` })).toHaveLength(5)
  })
})

describe('actions that report progress', () => {
  it('passes the loading label through a split button', () => {
    render(<SplitButton label="Publish" status="loading" loadingLabel="Publishing" actions={[{ label: 'Schedule' }]} />)
    expect(screen.getByRole('button', { name: 'Publishing' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Publish more actions' })).toBeTruthy()
  })

  it('reports a failed action button and lets it run again', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(<ActionButton label="Save changes" onAction={run} />)
    await user.click(screen.getByRole('button', { name: /Save changes/ }))
    await user.click(await screen.findByRole('button', { name: /Try again/ }))
    await waitFor(() => expect(run).toHaveBeenCalledTimes(2))
  })

  it('confirms a slide from the keyboard with End', async () => {
    const confirm = vi.fn()
    const user = userEvent.setup()
    render(<DragConfirm onConfirm={confirm} />)
    screen.getByRole('slider').focus()
    await user.keyboard('{End}')
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
  })

  it('copies from the preview field', async () => {
    const user = userEvent.setup()
    render(<CopyButton preview value="https://example.com/q3" label="Copy link" />)
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await navigator.clipboard.readText()).toBe('https://example.com/q3')
  })
})
