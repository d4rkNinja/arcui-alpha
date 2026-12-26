import { Suspense } from 'react'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { items } from '../src/examples/catalog'

afterEach(cleanup)

describe('every installable item renders its demo', () => {
  it('discovers the whole library', () => {
    expect(items.length).toBeGreaterThan(350)
    expect(new Set(items.map((i) => `${i.kind}:${i.name}`)).size).toBe(items.length)
  })

  it.each(items.map((i) => [`${i.kind}/${i.name}`, i] as const))('%s', async (_, item) => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { container, unmount } = render(
      <Suspense fallback={<span data-testid="loading" />}>
        <item.Demo />
      </Suspense>,
    )
    await waitFor(() => expect(container.querySelector('[data-testid="loading"]')).toBeNull(), { timeout: 15000 })
    await act(async () => {})
    expect(document.body.innerHTML.length).toBeGreaterThan(20)
    unmount()
    const messages = errors.mock.calls.map((c) => c.map(String).join(' ')).filter((m) => !/Not implemented|not wrapped in act/.test(m))
    errors.mockRestore()
    expect(messages).toEqual([])
  }, 30000)
})
