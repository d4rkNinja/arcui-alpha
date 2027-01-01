import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UnsavedBar } from '../src/components/feedback/unsaved-bar/unsaved-bar'

afterEach(() => vi.useRealTimers())

function Form() {
  const [saved, setSaved] = useState('a')
  const [draft, setDraft] = useState('b')
  return (
    <>
      <input aria-label="Name" value={draft} onChange={(e) => setDraft(e.target.value)} />
      <UnsavedBar dirty={draft !== saved} changes={draft !== saved ? 1 : 0} savedDuration={900} onSave={() => setSaved(draft)} />
    </>
  )
}

describe('UnsavedBar', () => {
  it('comes back for an edit made while the saved confirmation is still up', async () => {
    vi.useFakeTimers()
    render(<Form />)
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Save' })))
    expect(screen.getByText('Changes saved')).toBeTruthy()
    await act(async () => void fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'c' } }))
    await act(async () => void vi.advanceTimersByTime(2000))
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
  })
})
