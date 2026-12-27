'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { useOptionalTheme } from '../design-system/themes/theme-provider'
import { AppShell, type NavItem } from '../blocks/navigation/app-shell'
import { Pill, Step } from '../components/kit/kit'
import { Select } from '../components/inputs/select/select'
import { Skeleton } from '../components/feedback/skeleton/skeleton'
import { EmptyState } from '../components/feedback/empty-state/empty-state'
import { Alert } from '../components/feedback/alert/alert'
import { Button } from '../components/actions/button/button'
import type { AccentName } from '../design-system/tokens/tokens'
import styles from './template-shell.module.css'

export type Branding = { name: string; accent?: AccentName; theme?: string }
export type TemplatePage = Omit<NavItem, 'content'> & { content: ReactNode }
export type TemplateProps = { brand?: Partial<Branding> }

const states = [['ready', 'Ready'], ['loading', 'Loading'], ['empty', 'Empty'], ['error', 'Error']] as const

/**
 * The frame every starter template shares: configurable brand, accent and shape, responsive navigation, a page header,
 * theme toggle, and the loading, empty and error states each page needs.
 */
export function TemplateShell({ brand, pages }: { brand: Branding; pages: TemplatePage[] }) {
  const [state, setState] = useState('ready')
  // With a provider the brand reaches portals too; the attributes below cover use without one.
  const setTheme = useOptionalTheme()?.set
  useEffect(() => {
    setTheme?.({ ...(brand.accent && { accent: brand.accent }), ...(brand.theme && { brand: brand.theme }) })
  }, [brand.accent, brand.theme, setTheme])
  const wrap = (content: ReactNode) => (
    <Step id={state}>
      {state === 'loading' && <div className={styles.page}><Skeleton loading variant="stats" label="Loading page" /><Skeleton loading variant="rows" lines={5} label="Loading records" /></div>}
      {state === 'empty' && <EmptyState title="Nothing here yet" description="Create your first item to get started." action={<Button onClick={() => setState('ready')}>Add sample data</Button>} />}
      {state === 'error' && <Alert tone="danger" title="This page could not load" action={<Button size="sm" variant="secondary" onClick={() => setState('ready')}>Retry</Button>}>Check your connection and try again.</Alert>}
      {state === 'ready' && <div className={styles.page}>{content}</div>}
    </Step>
  )
  const items: NavItem[] = pages.map((p) => ({ ...p, content: wrap(p.content) }))
  return (
    <div data-accent={brand.accent} data-brand={brand.theme}>
      <AppShell
        brand={brand.name}
        items={items}
        footer={<>Sample workspace. Every figure here is made up.</>}
        actions={<><Pill>Demo data</Pill><Select label="Page state" variant="inline" value={state} onValueChange={setState} options={states.map(([value, label]) => ({ value, label }))} /></>}
      />
    </div>
  )
}
