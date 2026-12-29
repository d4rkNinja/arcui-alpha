import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RecordTable } from '../src/components/data-display/record-table/record-table'
import { Kanban } from '../src/components/data-display/kanban/kanban'
import { TaskPlan } from '../src/components/data-display/task-plan/task-plan'
import { DiffReview } from '../src/components/data-display/diff-review/diff-review'
import { VirtualList } from '../src/components/data-display/virtual-list/virtual-list'
import { QuantityStepper } from '../src/components/inputs/quantity-stepper/quantity-stepper'
import { CodeEditor } from '../src/components/inputs/code-editor/code-editor'
import { WheelPicker } from '../src/components/inputs/wheel-picker/wheel-picker'
import { EmojiGrid } from '../src/components/inputs/emoji-grid/emoji-grid'
import { AccessPanel } from '../src/components/overlays/access-panel/access-panel'
import { InlineConfirm } from '../src/components/overlays/inline-confirm/inline-confirm'
import { AskPalette } from '../src/components/navigation/ask-palette/ask-palette'
import { FileExplorer } from '../src/components/navigation/file-explorer/file-explorer'
import { AppShell } from '../src/blocks/navigation/app-shell'
import { LoginSplit } from '../src/blocks/authentication/login-split'
import { TwoFactorSetup } from '../src/blocks/authentication/two-factor-setup'
import { CancelFlow } from '../src/blocks/billing/cancel-flow'
import { OrderSummary } from '../src/blocks/billing/order-summary'
import { ReleaseReadiness } from '../src/blocks/projects/release-readiness'
import { MultiStepForm } from '../src/blocks/onboarding/multi-step-form'
import { ApiKeys } from '../src/blocks/security/api-keys'
import { FileManager } from '../src/blocks/files/file-manager'
import { parseProps } from '../src/documentation/props'
import { readFileSync } from 'node:fs'
import { redact } from '../src/components/data-display/redaction-preview/redaction-preview'
import { snapShape } from '../src/components/special/sketch-board/sketch-board'
import { layoutSankey } from '../src/components/charts/sankey-chart/sankey-chart'
import { chordLayout } from '../src/components/charts/chord-chart/chord-chart'
import { pack } from '../src/components/charts/swarm-plot/swarm-plot'
import { linear, niceTicks } from '../src/components/charts/core/scale'
import { CartesianChart } from '../src/components/charts/core/cartesian'
import { parseEnv } from '../src/blocks/security/env-variables'
import { parseInvites } from '../src/blocks/team/invite-people'
import { pivot } from '../src/blocks/analytics/pivot-builder'
import { fillTemplate, variablesOf } from '../src/blocks/ai/prompt-lab'
import { rank } from '../src/blocks/ai/knowledge-base'
import { readRequest } from '../src/blocks/ai/smart-scheduler'
import { ThemeProvider, useTheme } from '../src/design-system/themes/theme-provider'
import { useReducedMotion } from '../src/hooks/use-reduced-motion'

afterEach(() => {
  cleanup()
  localStorage.clear()
  delete document.documentElement.dataset.motion
})
const setup = (ui: ReactElement) => ({ user: userEvent.setup(), ...render(ui) })
const rows = () => screen.getAllByRole('row').slice(1)

describe('pure logic', () => {
  it('redacts personal data with stable placeholders', () => {
    const out = redact('mail a@b.co and c@d.io, card 4111 1111 1111 1111')
    expect(out.text).toBe('mail [EMAIL_1] and [EMAIL_2], card [CARD_1]')
    expect(out.found.map((f) => f.value)).toContain('a@b.co')
  })
  it('snaps straight strokes to lines and closed ones to shapes', () => {
    expect(snapShape([[0, 0], [50, 1], [100, 0]])).toBe('M0,0 L100,0')
    expect(snapShape([[0, 0], [100, 0], [100, 100], [0, 100], [0, 2]])).toContain('Z')
  })
  it('lays out sankey flow conserving values', () => {
    const { nodes, links } = layoutSankey([{ from: 'a', to: 'b', value: 3 }, { from: 'b', to: 'c', value: 2 }], 300, 100)
    expect(nodes.find((n) => n.name === 'b')!.value).toBe(3)
    expect(nodes.every((n) => n.y + n.h <= 100.01)).toBe(true)
    expect(links[0].width / links[1].width).toBeCloseTo(1.5)
  })
  it('chord groups fill the circle without overlapping', () => {
    const { groups } = chordLayout([[0, 2], [1, 0]])
    expect(groups[0].b).toBeLessThan(groups[1].a)
    expect(groups[1].b).toBeLessThanOrEqual(1)
  })
  it('packs swarm dots without overlap', () => {
    const xs = Array.from({ length: 60 }, (_, i) => (i % 7) * 3)
    const ys = pack(xs, 4)
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) expect(Math.hypot(xs[i] - xs[j], ys[i] - ys[j])).toBeGreaterThanOrEqual(7.99)
  })
  it('builds readable ticks and linear scales', () => {
    expect(niceTicks(0, 92)).toEqual([0, 25, 50, 75, 100])
    expect(linear(0, 100, 0, 200)(50)).toBe(100)
  })
  it('parses env files, invites, templates, retrieval and scheduling', () => {
    expect(parseEnv('# c\nA=1\nB="two"\nbad line')).toEqual({ ok: [['A', '1'], ['B', 'two']], bad: ['bad line'] })
    expect(parseInvites('A@x.io, a@x.io nope')).toEqual({ valid: ['a@x.io'], invalid: ['nope'] })
    expect(variablesOf('{{a}} {{b}} {{a}}')).toEqual(['a', 'b'])
    expect(fillTemplate('hi {{n}}', { n: 'Ana' })).toBe('hi Ana')
    expect(rank('refund billing days')[0].source).toBe('refund-policy.pdf')
    expect(readRequest('45 min with Maya next week, afternoons')).toMatchObject({ minutes: 45, when: 'Next week', part: 'Afternoons', people: ['Maya'] })
    const table = pivot(0, 1, 'sum')
    expect(table.values.flat().reduce((a, b) => a + b, 0)).toBe(218)
  })
})

describe('data components', () => {
  it('sorts, filters, selects, removes and restores rows', async () => {
    const { user } = setup(<RecordTable />)
    await user.click(screen.getByRole('button', { name: /^Open issues/ }))
    expect(rows()[0].textContent).toContain('Docs refresh')
    await user.click(screen.getByRole('button', { name: /^Open issues/ }))
    await waitFor(() => expect(rows()[0].textContent).toContain('SSO rollout'))
    await user.type(screen.getByRole('searchbox'), 'mobile')
    await waitFor(() => expect(rows()).toHaveLength(1))
    await user.clear(screen.getByRole('searchbox'))
    await user.click(screen.getByRole('checkbox', { name: 'Select Billing revamp' }))
    await user.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(screen.queryByText('Billing revamp')).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Billing revamp')).toBeTruthy()
  })
  it('moves kanban cards from the keyboard and announces it', async () => {
    const { user } = setup(<Kanban />)
    screen.getByRole('button', { name: 'Move Write docs right' }).focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('status').textContent).toBe('Moved Write docs to In progress')
  })
  it('edits and runs a plan', async () => {
    const { user } = setup(<TaskPlan />)
    await user.click(screen.getByRole('button', { name: 'Remove Review the release notes' }))
    await user.type(screen.getByRole('textbox', { name: 'New step' }), 'Verify{Enter}')
    await user.click(screen.getByRole('button', { name: 'Run plan' }))
    expect(screen.getByText('Step 1 of 3')).toBeTruthy()
  })
  it('accepts every hunk with control enter', async () => {
    const done = vi.fn()
    const { user } = setup(<DiffReview onDone={done} />)
    await user.keyboard('{Control>}{Enter}{/Control}')
    expect(done).toHaveBeenCalledWith(['a', 'b', 'c'])
  })
  it('keeps the DOM small for very large lists', () => {
    render(<VirtualList count={100000} />)
    expect(screen.getAllByRole('listitem').length).toBeLessThan(20)
  })
  it('gives charts a keyboard cursor, legend filtering and a data table', async () => {
    const { user } = setup(<CartesianChart title="Demo" labels={['a', 'b']} series={[{ name: 'x', values: [1, 2] }, { name: 'y', values: [3, 4] }]} />)
    screen.getByRole('application').focus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByRole('status').textContent).toContain('x: 2')
    await user.click(screen.getByRole('button', { name: 'y' }))
    expect(screen.getByRole('button', { name: 'y' }).getAttribute('aria-pressed')).toBe('false')
    expect(within(screen.getByRole('table')).getByText('4')).toBeTruthy()
  })
})

describe('inputs and overlays', () => {
  it('bounds the stepper and survives rapid presses', async () => {
    const { user } = setup(<QuantityStepper label="pen" max={3} />)
    await user.click(screen.getByRole('button', { name: /Add pen/ }))
    for (let i = 0; i < 10; i++) await user.click(screen.getByRole('button', { name: 'Increase' }))
    expect(screen.getByRole('status', { name: '3' })).toBeTruthy()
    expect(screen.getByText('Limit 3')).toBeTruthy()
  })
  it('indents with tab and releases focus after escape', async () => {
    const { user } = setup(<><CodeEditor initial="" /><button>next</button></>)
    const area = screen.getByRole('textbox', { name: 'Code' }) as HTMLTextAreaElement
    await user.click(area)
    await user.keyboard('{Tab}')
    expect(area.value).toBe('  ')
    await user.keyboard('{Escape}{Tab}')
    expect(document.activeElement).not.toBe(area)
  })
  it('operates the wheel picker with arrows', async () => {
    const changed = vi.fn()
    const { user } = setup(<WheelPicker onChange={changed} />)
    screen.getByRole('spinbutton', { name: 'Hour' }).focus()
    await user.keyboard('{ArrowDown}')
    expect(changed).toHaveBeenLastCalledWith('Day 1, 10:30')
  })
  it('searches emoji and records recents', async () => {
    const select = vi.fn()
    const { user } = setup(<EmojiGrid onSelect={select} />)
    await user.type(screen.getByRole('searchbox'), 'rocket')
    await user.click(screen.getByRole('button', { name: 'rocket' }))
    expect(select).toHaveBeenCalledWith('🚀')
    expect(screen.getByRole('group', { name: 'Recently used' })).toBeTruthy()
  })
  it('validates invitations', async () => {
    const { user } = setup(<AccessPanel />)
    await user.type(screen.getByRole('textbox', { name: 'Email to invite' }), 'bad{Enter}')
    expect(screen.getByRole('alert').textContent).toContain('full email')
    await user.clear(screen.getByRole('textbox', { name: 'Email to invite' }))
    await user.type(screen.getByRole('textbox', { name: 'Email to invite' }), 'new@example.com{Enter}')
    expect(screen.getByText('new@example.com')).toBeTruthy()
  })
  it('requires the typed phrase before confirming', async () => {
    const confirm = vi.fn()
    const { user } = setup(<InlineConfirm phrase="atlas" onConfirm={confirm} />)
    await user.click(screen.getByRole('button', { name: 'Delete project' }))
    expect((screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement).disabled).toBe(true)
    await user.type(screen.getByRole('textbox'), 'atlas')
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(confirm).toHaveBeenCalled())
  })
  it('opens the palette with the shortcut and runs with the keyboard', async () => {
    const run = vi.fn()
    const { user } = setup(<AskPalette onRun={run} />)
    await user.keyboard('{Control>}k{/Control}')
    await user.type(await screen.findByRole('combobox'), 'bill{Enter}')
    expect(run).toHaveBeenCalledWith('View billing')
  })
  it('walks the file tree', async () => {
    const { user } = setup(<FileExplorer />)
    screen.getByRole('treeitem', { name: 'src' }).focus()
    await user.keyboard('{ArrowDown}{Enter}')
    await waitFor(() => expect(screen.getByLabelText('File preview').textContent).toContain('export const App'))
  })
})

describe('blocks', () => {
  it('switches app shell pages', async () => {
    const { user } = setup(<AppShell />)
    await user.click(screen.getAllByRole('button', { name: /Projects/ })[0])
    expect(await screen.findByRole('heading', { name: 'Current projects' })).toBeTruthy()
  })
  it('validates each login step', async () => {
    const submit = vi.fn(async () => {})
    const { user } = setup(<LoginSplit onSubmit={submit} />)
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy()
    await user.type(screen.getByRole('textbox', { name: 'Email' }), 'a@b.co{Enter}')
    await user.type(await screen.findByLabelText('Password', { selector: 'input' }), 'longenough{Enter}')
    await waitFor(() => expect(submit).toHaveBeenCalledWith('a@b.co', 'longenough'))
  })
  it('enrols two factor only with the right code and saved backups', async () => {
    const enabled = vi.fn()
    const { user } = setup(<TwoFactorSetup onEnabled={enabled} />)
    await user.click(screen.getByRole('button', { name: 'I added it' }))
    await user.click((await screen.findAllByRole('textbox'))[0])
    await user.keyboard('123456')
    await user.click(await screen.findByRole('checkbox', { name: 'I saved my backup codes' }))
    await user.click(screen.getByRole('button', { name: 'Turn on' }))
    expect(enabled).toHaveBeenCalled()
  })
  it('offers an alternative before cancelling', async () => {
    const { user } = setup(<CancelFlow />)
    await user.click(screen.getByRole('button', { name: 'The monthly fee is a stretch' }))
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByText(/30% off/)).toBeTruthy()
  })
  it('applies a promo code to the total', async () => {
    const { user } = setup(<OrderSummary />)
    await user.type(screen.getByRole('textbox', { name: 'Promo code' }), 'save10{Enter}')
    expect(await screen.findByText('10% off')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pay $68.05' })).toBeTruthy()
  })
  it('enables release only when every check is done', async () => {
    const ship = vi.fn()
    const { user } = setup(<ReleaseReadiness items={['a', 'b']} onShip={ship} />)
    const button = screen.getByRole('button', { name: 'Ship release' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    for (const box of screen.getAllByRole('checkbox')) await user.click(box)
    await user.click(screen.getByRole('button', { name: 'Ship release' }))
    expect(ship).toHaveBeenCalled()
  })
  it('keeps answers when stepping back through a form', async () => {
    const { user } = setup(<MultiStepForm />)
    await user.type(screen.getByRole('textbox', { name: /Student name/ }), 'Ana')
    await user.type(screen.getByRole('textbox', { name: /Email/ }), 'ana@example.com{Enter}')
    await user.click(await screen.findByRole('button', { name: 'Back' }))
    await waitFor(() => expect((screen.getByRole('textbox', { name: /Student name/ }) as HTMLInputElement).value).toBe('Ana'))
  })
  it('shows a new secret exactly once', async () => {
    const { user } = setup(<ApiKeys />)
    await user.click(screen.getByRole('button', { name: 'Create key' }))
    await user.type(await screen.findByRole('textbox', { name: 'Key name' }), 'Deploy{Enter}')
    expect(screen.getByText(/shown once/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByText(/shown once/)).toBeNull()
  })
})

describe('file manager', () => {
  it('uploads into the open folder, deletes and restores', async () => {
    const uploaded = vi.fn()
    const { user, container } = setup(<FileManager onUpload={uploaded} />)
    await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(['x'], 'notes.txt'))
    expect(uploaded).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Delete notes.txt' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Delete Budget.csv' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete Budget.csv' })).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('button', { name: 'Delete Budget.csv' })).toBeTruthy()
  })
  it('refuses uploads beyond the storage limit', async () => {
    const { user, container } = setup(<FileManager limitMb={161} />)
    await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(['x'], 'big.bin'))
    expect(screen.getByRole('alert').textContent).toContain('Not enough storage')
  })
})

describe('documentation', () => {
  it('reads props, defaults and notes from component source', () => {
    const props = parseProps(readFileSync('src/blocks/files/file-manager.tsx', 'utf8'), 'FileManager')
    expect(props.map((p) => p.name)).toEqual(['initial', 'limitMb', 'onUpload'])
    expect(props[1].defaultValue).toBe('500')
    const button = parseProps(readFileSync('src/components/actions/button/button.tsx', 'utf8'), 'Button')
    expect(button.map((p) => p.name)).toEqual(expect.arrayContaining(['variant', 'size', 'loading']))
  })
})

describe('theme system', () => {
  function Probe() {
    const theme = useTheme()
    const reduced = useReducedMotion()
    return (
      <>
        <button onClick={() => theme.set({ appearance: 'dark', accent: 'rose', density: 'comfortable', brand: 'sharp', reducedMotion: true })}>apply</button>
        <output>{String(reduced)}</output>
      </>
    )
  }
  it('propagates every theme choice to the root and the motion preference', async () => {
    const { user } = setup(<ThemeProvider><Probe /></ThemeProvider>)
    expect(screen.getByRole('status').textContent).toBe('false')
    await user.click(screen.getByRole('button', { name: 'apply' }))
    await act(async () => {})
    expect({ ...document.documentElement.dataset }).toMatchObject({ theme: 'dark', accent: 'rose', density: 'comfortable', brand: 'sharp', motion: 'reduced' })
    expect(screen.getByRole('status').textContent).toBe('true')
  })
})
