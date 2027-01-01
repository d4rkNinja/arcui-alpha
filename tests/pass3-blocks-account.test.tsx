import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SignupForm } from '../src/blocks/authentication/signup-form/signup-form'
import { CancelFlow } from '../src/blocks/billing/cancel-flow'
import { OrderSummary } from '../src/blocks/billing/order-summary'
import { SpendAlert } from '../src/blocks/billing/spend-alert'
import { SubscriptionCheckout } from '../src/blocks/billing/subscription-checkout'
import { UsageBilling } from '../src/blocks/billing/usage-billing'
import { EnvVariables } from '../src/blocks/security/env-variables'

afterEach(cleanup)
const setup = (ui: ReactElement) => ({ user: userEvent.setup(), ...render(ui) })

describe('blocks-account pass 3', () => {
  it('confirms a finished payment', async () => {
    const { user } = setup(<OrderSummary onPay={() => Promise.resolve()} />)
    await user.click(screen.getByRole('button', { name: /^Pay/ }))
    expect(await screen.findByText(/Payment of .* received\./)).toBeTruthy()
  })

  it('does not save a budget below what is already spent', async () => {
    const onSave = vi.fn(() => Promise.resolve())
    const { user } = setup(<SpendAlert onSave={onSave} />)
    const budget = screen.getByRole('textbox', { name: 'Monthly budget' })
    await user.clear(budget)
    await user.type(budget, '100')
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('asks for the missing note before accepting that offer', async () => {
    const onAccept = vi.fn()
    const { user } = setup(<CancelFlow onAccept={onAccept} />)
    await user.click(screen.getByRole('button', { name: 'Something we need is missing' }))
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await user.click(await screen.findByRole('button', { name: 'Send note and stay' }))
    expect(await screen.findByText('Add a sentence about what is missing.')).toBeTruthy()
    expect(onAccept).not.toHaveBeenCalled()
  })

  it('keeps the offer open when accepting it fails', async () => {
    const { user } = setup(<CancelFlow onAccept={() => Promise.reject(new Error('down'))} />)
    await user.click(screen.getByRole('button', { name: 'The monthly fee is a stretch' }))
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await user.click(await screen.findByRole('button', { name: 'Accept offer' }))
    expect(await screen.findByText(/could not be applied/, undefined, { timeout: 3000 })).toBeTruthy()
  })

  it('rejects an empty spend alert amount', async () => {
    const { user } = setup(<UsageBilling />)
    await user.click(screen.getByRole('button', { name: 'Add alert' }))
    await user.keyboard('0')
    await user.tab()
    expect(await screen.findByText(/Enter an amount above 0/)).toBeTruthy()
  })

  it('drops a decline message once the card is edited', async () => {
    const { user } = setup(<SubscriptionCheckout onPay={() => Promise.reject(new Error('The card was declined.'))} />)
    await user.click(screen.getByRole('button', { name: 'Use test card' }))
    await user.click(screen.getByRole('button', { name: /^Pay \$/ }))
    expect(await screen.findByText('The card was declined.')).toBeTruthy()
    await user.type(screen.getByRole('textbox', { name: 'CVC' }), '4')
    await waitFor(() => expect(screen.queryByText('The card was declined.')).toBeNull())
  })

  it('clears a server error once the person edits a field', async () => {
    const { user } = setup(<SignupForm serverError="An account with this email already exists." />)
    expect(screen.getByText('An account with this email already exists.')).toBeTruthy()
    await user.type(screen.getByRole('textbox', { name: 'Full name' }), 'A')
    await waitFor(() => expect(screen.queryByText('An account with this email already exists.')).toBeNull())
  })

  it('can undo a removed environment variable', async () => {
    const { user } = setup(<EnvVariables />)
    const edits = () => screen.getAllByRole('button', { name: /^Edit / }).length
    const before = edits()
    await user.click(screen.getAllByRole('button', { name: /^Edit / })[0])
    await user.click(await screen.findByRole('button', { name: 'Remove' }))
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(edits()).toBe(before))
  })
})
