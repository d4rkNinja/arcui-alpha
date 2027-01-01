import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ThemeProvider, useTheme } from '../src/design-system/themes/theme-provider'
import { TemplateShell } from '../src/templates/template-shell'
import { GanttTimeline } from '../src/blocks/screens/gantt-timeline'
import { InboxTriage } from '../src/blocks/screens/inbox-triage'
import { InvoiceStudio } from '../src/blocks/screens/invoice-studio'
import { SupportConversation } from '../src/blocks/screens/support-conversation'
import { TeamDirectory } from '../src/blocks/screens/team-directory'
import { MonthCalendar } from '../src/blocks/screens/month-calendar'
import { ProjectBoard } from '../src/blocks/screens/project-board'
import { WeekCalendar } from '../src/blocks/screens/week-calendar'

const KEY = 'ui-system-theme'
const root = () => document.documentElement

afterEach(() => {
  cleanup()
  localStorage.clear()
  delete root().dataset.accent
  delete root().dataset.brand
})

let api: ReturnType<typeof useTheme>
function Probe() {
  api = useTheme()
  return null
}
const shell = <TemplateShell layout="site" brand={{ name: 'Acme', accent: 'rose', theme: 'soft' }} pages={[{ id: 'home', label: 'Home', content: <p>Home</p> }]} />
const App = ({ open }: { open: boolean }) => <ThemeProvider><Probe />{open && shell}</ThemeProvider>

describe('template theme', () => {
  it('styles the page without saving over the visitor theme, and hands it back on leaving', async () => {
    localStorage.setItem(KEY, JSON.stringify({ accent: 'violet', brand: 'sharp' }))
    const view = render(<App open />)
    await waitFor(() => expect(root().dataset.accent).toBe('rose'))
    expect(root().dataset.brand).toBe('soft')
    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject({ accent: 'violet', brand: 'sharp' })

    // A change the visitor makes while the template is open is saved, and the template keeps its own look.
    act(() => api.set({ accent: 'blue', density: 'compact' }))
    await waitFor(() => expect(root().dataset.density).toBe('compact'))
    expect(root().dataset.accent).toBe('rose')
    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject({ accent: 'blue', brand: 'sharp' })

    view.rerender(<App open={false} />)
    await waitFor(() => expect(root().dataset.accent).toBe('blue'))
    expect(root().dataset.brand).toBe('sharp')
  })
})

describe.each([['month calendar', MonthCalendar], ['week calendar', WeekCalendar], ['project board', ProjectBoard], ['timeline', GanttTimeline], ['inbox', InboxTriage], ['invoices', InvoiceStudio], ['support conversation', SupportConversation], ['team directory', TeamDirectory]] as const)('%s states', (_, Screen) => {
  it('shows a placeholder while loading, then an error that can be retried', async () => {
    let retries = 0
    const view = render(<Screen status="loading" />)
    expect(screen.getByRole('status', { name: /loading/i })).toBeTruthy()
    view.rerender(<Screen status="error" onRetry={() => { retries++ }} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(retries).toBe(1)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull())
  })
})