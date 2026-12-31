'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Moon, Sun } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useOptionalTheme } from '../design-system/themes/theme-provider'
import { ElasticIndicator } from '../design-system/motion/indicator'
import { enter, swap } from '../design-system/motion/presets'
import { AppShell, type NavItem } from '../blocks/navigation/app-shell'
import { Pill, Step } from '../components/kit/kit'
import { Select } from '../components/inputs/select/select'
import { Skeleton } from '../components/feedback/skeleton/skeleton'
import { EmptyState } from '../components/feedback/empty-state/empty-state'
import { Alert } from '../components/feedback/alert/alert'
import { Button } from '../components/actions/button/button'
import { iconSize, type AccentName } from '../design-system/tokens/tokens'
import styles from './template-shell.module.css'

export type Branding = { name: string; accent?: AccentName; theme?: string }
/** Opens another page of the template by id. */
export type GoTo = (page: string) => void
type Content = ReactNode | ((go: GoTo) => ReactNode)
export type TemplatePage = Omit<NavItem, 'content' | 'tabs' | 'children'> & {
  /** The page. A function receives `go`, so a button inside the page can open another one. */
  content: Content
  /** Views of the page, shown as tabs under the title (app layout only). */
  tabs?: { id: string; label: string; count?: number; content: Content }[]
  /** The content brings its own `h1`, so the shell does not add one. */
  ownHeading?: boolean
  /** The content is a full frame of its own and fills the space under the top bar (site layout only). */
  flush?: boolean
}
export type TemplateProps = { brand?: Partial<Branding> }

const states = [['ready', 'Ready'], ['loading', 'Loading'], ['empty', 'Empty'], ['error', 'Error']] as const

/** The visible heading of a public page. Pair it with `ownHeading` so the shell does not add a second one. */
export function PageIntro({ title, lead }: { title: ReactNode; lead?: ReactNode }) {
  return (
    <header className={styles.intro}>
      {typeof title === 'string' ? <h1 className={styles.title}>{title}</h1> : title}
      {lead && <p className={styles.lead}>{lead}</p>}
    </header>
  )
}

/**
 * The frame every starter template shares: configurable brand, accent and shape, responsive navigation, one heading,
 * theme toggle, and the loading, empty and error states each page needs. `app` puts the pages in a sidebar;
 * `site` puts them in a top bar, for pages that visitors read.
 */
export function TemplateShell({ brand, pages, layout = 'app' }: {
  brand: Branding
  pages: TemplatePage[]
  /** `app` for a signed in product, `site` for a public website. */
  layout?: 'app' | 'site'
}) {
  const [state, setState] = useState('ready')
  const [page, setPage] = useState(pages[0]!.id)
  const [localDark, setLocalDark] = useState(false)
  // With a provider the brand reaches portals too; the attributes below cover use without one.
  const theme = useOptionalTheme()
  const setTheme = theme?.set
  useEffect(() => {
    setTheme?.({ ...(brand.accent && { accent: brand.accent }), ...(brand.theme && { brand: brand.theme }) })
  }, [brand.accent, brand.theme, setTheme])

  const current = pages.find((p) => p.id === page) ?? pages[0]!
  const wrap = (content: Content) => (
    <Step id={state}>
      {state === 'loading' && <div className={styles.page}><Skeleton loading variant="stats" label="Loading page" /><Skeleton loading variant="rows" lines={5} label="Loading records" /></div>}
      {state === 'empty' && <EmptyState title="Nothing here yet" description="Load the sample data to see this page filled in." action={<Button onClick={() => setState('ready')}>Load sample data</Button>} />}
      {state === 'error' && <Alert tone="danger" title="This page could not load" action={<Button size="sm" variant="secondary" onClick={() => setState('ready')}>Retry</Button>}>Check your connection and try again.</Alert>}
      {state === 'ready' && <div className={styles.page}>{typeof content === 'function' ? content(setPage) : content}</div>}
    </Step>
  )
  const stateControls = (
    <>
      <span className={styles.demo}><Pill>Demo data</Pill></span>
      <span className={styles.state}><Select label="Page state" variant="inline" value={state} onValueChange={setState} options={states.map(([value, label]) => ({ value, label }))} /></span>
    </>
  )
  const heading = !(current.ownHeading && state === 'ready') && <h1 className={styles.srOnly}>{brand.name}: {current.label}</h1>

  if (layout === 'site') {
    const dark = theme ? theme.resolved === 'dark' : localDark
    return (
      <div className={styles.site} data-accent={brand.accent} data-brand={brand.theme} data-theme={!theme && localDark ? 'dark' : undefined}>
        <header className={styles.siteBar}>
          <p className={styles.siteBrand}><span aria-hidden="true" className={styles.monogram}>{brand.name[0]}</span>{brand.name}</p>
          <nav aria-label="Site" className={styles.siteNav}>
            <ElasticIndicator selector='[aria-current="page"]' className={styles.current} />
            {pages.map((p) => <Button key={p.id} variant="ghost" size="sm" aria-current={p.id === current.id ? 'page' : undefined} onClick={() => setPage(p.id)}>{p.label}</Button>)}
          </nav>
          <div className={styles.siteTools}>
            {stateControls}
            <Button iconOnly variant="ghost" size="sm" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => (theme ? theme.set({ appearance: dark ? 'light' : 'dark' }) : setLocalDark(!dark))}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={dark ? 'sun' : 'moon'} className={styles.themeIcon} {...swap(dark ? -1 : 1)}>{dark ? <Sun size={iconSize.md} aria-hidden="true" /> : <Moon size={iconSize.md} aria-hidden="true" />}</motion.span>
              </AnimatePresence>
            </Button>
          </div>
        </header>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={current.id} className={styles.siteContent} data-flush={(current.flush && state === 'ready') || undefined} {...enter}>
            {heading}
            {wrap(current.content)}
          </motion.div>
        </AnimatePresence>
      </div>
    )
  }

  const items: NavItem[] = pages.map(({ content, tabs, ownHeading: _, flush: __, ...p }) => ({
    ...p,
    content: tabs ? null : wrap(content),
    tabs: tabs?.map((t) => ({ ...t, content: wrap(t.content) })),
  }))
  return (
    <div className={styles.app} data-accent={brand.accent} data-brand={brand.theme}>
      {heading}
      <AppShell
        brand={brand.name}
        items={items}
        page={current.id}
        onPageChange={setPage}
        footer={<>Sample workspace. Every figure here is made up.</>}
        actions={stateControls}
      />
    </div>
  )
}
