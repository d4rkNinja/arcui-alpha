import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import Toast from '../src/components/feedback/toast/toast'

function Ticket() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Resolve</button>
      <Toast title="Ticket resolved" open={open} onOpenChange={setOpen} duration={0} />
    </>
  )
}

describe('Toast', () => {
  it('hands keyboard focus back when it is closed from inside', async () => {
    render(<Ticket />)
    const opener = screen.getByRole('button', { name: 'Resolve' })
    act(() => opener.focus())
    await act(async () => void fireEvent.click(opener))
    const close = screen.getByRole('button', { name: 'Dismiss notification' })
    act(() => close.focus())
    await act(async () => void fireEvent.click(close))
    expect(document.activeElement).toBe(opener)
  })
})
