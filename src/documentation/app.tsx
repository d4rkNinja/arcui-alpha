import { Layers, Moon, Sun } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ElasticIndicator, GlideHighlight } from '../design-system/motion/indicator'
import { defaultDensity, iconSize, type Density } from '../design-system/tokens/tokens'
import { useTheme } from '../design-system/themes/theme-provider'
import { Button } from '../components/actions/button/button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { SearchField } from '../components/inputs/search-field/search-field'
import { items, searchText } from '../examples/catalog'
import { Library } from './library'
import { AiIntegration, Animation, Changelog, DesignSystem, GettingStarted, Installation, Listing, Overview, Themes } from './pages'
import { Preview } from './preview'
import { Landing } from '../landing/landing'
import { useRoute } from './router'
import s from './docs.module.css'

const sections = [['', 'Home'], ['overview', 'Overview'], ['getting-started', 'Getting started'], ['design-system', 'Design system'], ['themes', 'Themes'], ['animation', 'Animation system'], ['components', 'Components'], ['ai-library', 'AI components'], ['animated', 'Animated components'], ['charts', 'Charts'], ['blocks', 'Blocks'], ['templates', 'Templates'], ['installation', 'Installation guides'], ['ai', 'AI integration'], ['changelog', 'Changelog']]

function Search() {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const hits = query.trim() ? items.filter((i) => searchText(i).includes(query.trim().toLowerCase())).slice(0, 12) : []
  const go = (name: string) => { setQuery(''); window.location.hash = `#/item/${name}` }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') setQuery('')
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.min(hits.length - 1, active + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(0, active - 1)) }
    if (e.key === 'Enter' && hits[active]) go(hits[active].name)
  }
  return (
    <div className={s.search}>
      <SearchField label="Search every item" role="combobox" aria-expanded={hits.length > 0} aria-controls="search-results" aria-activedescendant={hits[active] ? `hit-${active}` : undefined} placeholder={`Search ${items.length} items`} value={query} onValueChange={(v) => { setQuery(v); setActive(0) }} onKeyDown={key} />
      <ul id="search-results" role="listbox" aria-label="Search results" className={s.results} hidden={!hits.length}>
        <GlideHighlight selector='[aria-selected="true"]' className={s.navHighlight} />
        {hits.map((h, i) => <li key={h.name} id={`hit-${i}`} role="option" aria-selected={i === active} className={s.hit} onPointerEnter={() => setActive(i)} onClick={() => go(h.name)}>{h.title} <span className={s.muted}>{h.aka.length ? `${h.aka[0]}, ${h.kind}` : h.kind}</span></li>)}
      </ul>
    </div>
  )
}

function Content({ page }: { page: string }) {
  switch (page) {
    case 'getting-started': return <GettingStarted />
    case 'design-system': return <DesignSystem />
    case 'themes': return <Themes />
    case 'animation': return <Animation />
    case 'components': return <Listing key={page} title="Components" lead="Atomic and composed components." kinds={['component']} />
    case 'ai-library': return <Listing title="AI components" lead="Explore prompts, responses and agent workflows." kinds={['component', 'block', 'chart']} ai />
    case 'animated': return <Listing key={page} title="Animated components" lead="Items where motion is the main feature." kinds={['component']} animated />
    case 'charts': return <Listing key={page} title="Charts" lead="Interactive charts with smooth data transitions." kinds={['chart']} />
    case 'blocks': return <Listing key={page} title="Blocks" lead="Working feature sections." kinds={['block']} />
    case 'templates': return <Listing key={page} title="Templates" lead="Starter applications." kinds={['template']} />
    case 'installation': return <Installation />
    case 'ai': return <AiIntegration />
    case 'changelog': return <Changelog />
    default: return <Overview />
  }
}

export function App() {
  const { segments, query } = useRoute()
  const theme = useTheme()
  const nav = useRef<HTMLElement>(null)
  const [page = '', name = ''] = segments
  useEffect(() => {
    if (page === 'preview') return
    window.scrollTo(0, 0)
    const menu = nav.current
    const current = menu?.querySelector<HTMLElement>('[aria-current="page"]')
    if (menu && current && menu.scrollWidth > menu.clientWidth) {
      menu.scrollLeft = current.offsetLeft - (menu.clientWidth - current.offsetWidth) / 2
    }
  }, [page, name])
  if (page === 'preview') return <Preview name={name} view={query.get('view')} />
  if (page === '') return <Landing />
  const themeToggle = <Button iconOnly variant="ghost" aria-label={theme.resolved === 'dark' ? 'Use light theme' : 'Use dark theme'} onClick={() => theme.set({ appearance: theme.resolved === 'dark' ? 'light' : 'dark' })}><span className={s.themeIcon} key={theme.resolved}>{theme.resolved === 'dark' ? <Sun size={iconSize.md} /> : <Moon size={iconSize.md} />}</span></Button>
  if (page === 'item') return <Library name={name} tools={<><Search />{themeToggle}</>} />
  return (
    <div className={s.layout}>
      <header className={s.header}>
        <a className={s.brand} href="#/"><Layers size={iconSize.lg} aria-hidden />UI System</a>
        <Search />
        <SegmentedControl className={s.density} label="Density" value={theme.density} onValueChange={(v) => theme.set({ density: v as Density })} options={(['compact', defaultDensity, 'comfortable'] as const).map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))} />
        {themeToggle}
      </header>
      <nav ref={nav} className={s.side} aria-label="Documentation">
        <GlideHighlight selector="a:focus-visible" hover="a" className={s.navHighlight} />
        <ElasticIndicator selector='a[aria-current="page"]' className={s.navPill} />
        {sections.map(([path, label]) => (
          <a key={path} className={s.navLink} href={`#/${path}`} aria-current={page === path ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      <main className={s.main}><Content page={page} /></main>
    </div>
  )
}
