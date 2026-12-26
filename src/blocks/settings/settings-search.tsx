'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, Building2, CalendarDays, Check, ChevronDown, Clock, CreditCard, Globe, KeyRound, LayoutGrid, Link2, Mail, Palette, Search, Shield, SlidersHorizontal, Type, Users, Zap, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Switch } from '../../components/inputs/switch/switch'
import {
  savedSettings, settingDefinitions, settingsSections, suggestedSettingIds,
  type SettingDefinition, type SettingIcon, type SettingValue, type SettingsSection,
} from './settings-search-data'
import s from './settings-search.module.css'

export type { SettingDefinition, SettingsSection, SettingValue }

const icons: Record<SettingIcon, LucideIcon> = {
  sliders: SlidersHorizontal, palette: Palette, bell: Bell, shield: Shield, users: Users, card: CreditCard, building: Building2, link: Link2, globe: Globe,
  clock: Clock, calendar: CalendarDays, mail: Mail, key: KeyRound, type: Type, layout: LayoutGrid, zap: Zap,
}

export interface SettingsSearchProps {
  /** Sections in page order. */
  sections?: SettingsSection[]
  /** Every setting, with its kind, options and search keywords. */
  settings?: SettingDefinition[]
  /** Saved values by setting id. Edits are compared against these. */
  defaultValues?: Record<string, SettingValue>
  /** Setting ids listed in the search before anything is typed. */
  suggested?: string[]
  /** Heading beside the search field. */
  title?: string
  /** Persists the draft. Resolve to confirm, reject to keep the bar open with Retry. Without it saving is simulated. */
  onSave?: (values: Record<string, SettingValue>, changed: string[]) => Promise<void> | void
  /** Called on every edit with the full draft. */
  onValuesChange?: (values: Record<string, SettingValue>) => void
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/** Workspace settings on one scrolling page with a section nav, a search that grows into a palette and flies to the matching row, and an unsaved changes bar. Saving is simulated unless onSave is given. */
export function SettingsSearch({ sections = settingsSections, settings = settingDefinitions, defaultValues = savedSettings, suggested = suggestedSettingIds, title = 'Settings', onSave, onValuesChange }: SettingsSearchProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const content = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [baseline, setBaseline] = useState(defaultValues)
  const [values, setValues] = useState(defaultValues)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [section, setSection] = useState(sections[0]?.id ?? '')
  const [flash, setFlash] = useState('')
  const [save, setSave] = useState<SaveState>('idle')
  const [message, setMessage] = useState('')

  const changed = settings.filter((d) => values[d.id] !== baseline[d.id]).map((d) => d.id)
  const errorOf = (d: SettingDefinition) => (d.validate && typeof values[d.id] === 'string' ? d.validate(values[d.id] as string) : '')
  const sectionName = (id: string) => sections.find((x) => x.id === id)?.label ?? ''

  const q = query.trim().toLowerCase()
  const results = (q
    ? settings.filter((d) => [d.label, d.description, sectionName(d.section), ...(d.keywords ?? [])].join(' ').toLowerCase().includes(q))
    : suggested.map((id) => settings.find((d) => d.id === id)).filter((d): d is SettingDefinition => Boolean(d))
  ).slice(0, 8)
  const current = Math.min(active, Math.max(0, results.length - 1))

  const set = (id: string, value: SettingValue) => {
    const next = { ...values, [id]: value }
    setValues(next)
    if (save === 'saved' || save === 'error') setSave('idle')
    onValuesChange?.(next)
  }

  const jump = (id: string) => {
    const row = document.getElementById(`${uid}-row-${id}`)
    const box = content.current
    if (!row || !box) return
    const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 24
    box.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' })
    row.querySelector<HTMLElement>('[data-control]')?.focus({ preventScroll: true })
    setFlash(id)
    later(() => setFlash(''), 1800)
    const def = settings.find((d) => d.id === id)
    setMessage(`Jumped to ${def?.label ?? id}`)
  }
  const pick = (id: string) => {
    setOpen(false)
    setQuery('')
    requestAnimationFrame(() => jump(id))
  }
  const close = () => {
    setOpen(false)
    setQuery('')
    requestAnimationFrame(() => trigger.current?.focus())
  }

  useEffect(() => {
    if (!open) return
    setActive(0)
  }, [open, query])

  const onSpy = () => {
    const box = content.current
    if (!box) return
    const top = box.getBoundingClientRect().top
    let found = sections[0]?.id ?? ''
    for (const sec of sections) {
      const node = document.getElementById(`${uid}-section-${sec.id}`)
      if (node && node.getBoundingClientRect().top - top <= 48) found = sec.id
    }
    setSection(found)
  }
  const goSection = (id: string) => {
    const node = document.getElementById(`${uid}-section-${id}`)
    const box = content.current
    if (!node || !box) return
    setSection(id)
    box.scrollTo({ top: node.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 16, behavior: reduced ? 'auto' : 'smooth' })
  }

  const firstInvalid = settings.find((d) => errorOf(d))
  const doSave = async () => {
    if (firstInvalid) {
      setMessage(`Fix ${firstInvalid.label} before saving`)
      jump(firstInvalid.id)
      return
    }
    setSave('saving')
    try {
      if (onSave) await onSave(values, changed)
      else await new Promise<void>((resolve) => later(resolve, 900))
      setBaseline(values)
      setSave('saved')
      setMessage('Settings saved')
      later(() => setSave('idle'), 1800)
    } catch {
      setSave('error')
      setMessage('Could not save settings')
    }
  }
  const discard = () => {
    setValues(baseline)
    setSave('idle')
    onValuesChange?.(baseline)
    setMessage('Changes discarded')
  }

  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
    if (open) return
    if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
      e.preventDefault()
      setOpen(true)
    }
  }
  const onPaletteKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((current + 1) % Math.max(1, results.length)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((current - 1 + results.length) % Math.max(1, results.length)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (results[current]) pick(results[current].id) }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
    else if (e.key === 'Tab') e.preventDefault()
  }

  const showBar = changed.length > 0 || save === 'saved' || save === 'saving'
  const barKey = save === 'saved' ? 'saved' : 'dirty'

  return (
    <div className={s.root} onKeyDown={onRootKey}>
      <header className={s.header}>
        <h3 className={s.title}>{title}</h3>
        {!open && (
          <motion.div layoutId={`${uid}-search`} className={s.searchWrap} transition={reduced ? { duration: 0 } : transitions.layout} style={{ borderRadius: 'var(--radius-pill)' }}>
            <button ref={trigger} type="button" className={s.search} aria-haspopup="dialog" onClick={() => setOpen(true)}>
              <Search size={14} aria-hidden="true" /><span className={s.searchText}>Search settings</span><kbd className={s.kbd}>⌘K</kbd>
            </button>
          </motion.div>
        )}
      </header>

      <div className={s.body}>
        <nav className={s.nav} aria-label="Settings sections">
          {sections.map((sec) => {
            const Icon = icons[sec.icon]
            const dirty = settings.some((d) => d.section === sec.id && changed.includes(d.id))
            return (
              <button key={sec.id} type="button" className={s.navItem} aria-current={section === sec.id ? 'true' : undefined} onClick={() => goSection(sec.id)}>
                {section === sec.id && <motion.span layoutId={`${uid}-nav`} className={s.navActive} transition={reduced ? { duration: 0 } : transitions.layout} />}
                <Icon size={16} aria-hidden="true" /><span>{sec.label}</span>
                {dirty && <><i className={s.dot} aria-hidden="true" /><span className={s.srOnly}>Edited</span></>}
              </button>
            )
          })}
        </nav>

        <div ref={content} className={s.content} onScroll={onSpy}>
          {sections.map((sec) => (
            <section key={sec.id} id={`${uid}-section-${sec.id}`} className={s.section} aria-labelledby={`${uid}-h-${sec.id}`}>
              <h4 id={`${uid}-h-${sec.id}`} className={s.sectionTitle}>{sec.label}</h4>
              <div className={s.rows}>
                {settings.filter((d) => d.section === sec.id).map((d) => {
                  const Icon = icons[d.icon]
                  const err = errorOf(d)
                  const edited = values[d.id] !== baseline[d.id]
                  return (
                    <div key={d.id} id={`${uid}-row-${d.id}`} className={s.row} data-flash={flash === d.id ? '' : undefined} data-inline={d.kind === 'switch' ? '' : undefined}>
                      <Icon size={16} className={s.rowIcon} aria-hidden="true" />
                      <div className={s.rowText}>
                        <span id={`${uid}-l-${d.id}`} className={s.rowLabel}>{d.label}{edited && <><i className={s.dot} aria-hidden="true" /><span className={s.srOnly}>Edited</span></>}</span>
                        <span id={`${uid}-d-${d.id}`} className={s.rowHint}>{d.description}</span>
                        {err && <span id={`${uid}-e-${d.id}`} role="alert" className={s.rowError}>{err}</span>}
                      </div>
                      <div className={s.control}>
                        <Control def={d} value={values[d.id]} onChange={(v) => set(d.id, v)} ids={{ label: `${uid}-l-${d.id}`, desc: `${uid}-d-${d.id}${err ? ` ${uid}-e-${d.id}` : ''}` }} invalid={Boolean(err)} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {showBar && (
          <motion.div className={s.barWrap} {...(reduced ? fade : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: 8 }, transition: transitions.spring })}>
            <div className={s.bar} role="region" aria-label="Unsaved changes" data-state={barKey}>
              <AnimatePresence mode="popLayout" initial={false}>
                {save === 'saved' ? (
                  <motion.span key="saved" className={s.barText} {...fade}><Check size={14} aria-hidden="true" />Settings saved</motion.span>
                ) : (
                  <motion.span key="dirty" className={s.barText} {...fade}>
                    <InlineCounter value={changed.length} /> unsaved {changed.length === 1 ? 'change' : 'changes'}
                    {save === 'error' && <span className={s.barError}>Could not save</span>}
                  </motion.span>
                )}
              </AnimatePresence>
              {save !== 'saved' && (
                <span className={s.barActions}>
                  <button type="button" className={s.discard} onClick={discard} disabled={save === 'saving'}>Discard</button>
                  <Button size="sm" loading={save === 'saving'} onClick={doSave}>{save === 'error' ? 'Retry' : 'Save'}</Button>
                </span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.div className={s.overlay} {...fade}>
            <div className={s.scrim} onClick={close} aria-hidden="true" />
            <motion.div layoutId={`${uid}-search`} className={s.palette} role="dialog" aria-modal="true" aria-label="Search settings" onKeyDown={onPaletteKey} transition={reduced ? { duration: 0 } : transitions.layout} style={{ borderRadius: 'var(--radius-panel)' }}>
              <div className={s.paletteInput}>
                <Search size={16} aria-hidden="true" />
                <input
                  autoFocus
                  role="combobox"
                  aria-label="Search settings"
                  aria-expanded="true"
                  aria-controls={`${uid}-results`}
                  aria-activedescendant={results[current] ? `${uid}-opt-${results[current].id}` : undefined}
                  aria-autocomplete="list"
                  placeholder="Search settings"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <kbd className={s.kbd}>Esc</kbd>
              </div>
              <ul id={`${uid}-results`} role="listbox" aria-label={q ? 'Results' : 'Suggested settings'} className={s.results}>
                {!q && results.length > 0 && <li role="presentation" className={s.resultsHead}>Suggested</li>}
                {results.map((d, i) => {
                  const Icon = icons[d.icon]
                  return (
                    <li key={d.id} id={`${uid}-opt-${d.id}`} role="option" aria-selected={i === current} className={s.result} data-active={i === current ? '' : undefined} onMouseEnter={() => setActive(i)} onClick={() => pick(d.id)}>
                      <Icon size={16} aria-hidden="true" /><span className={s.resultLabel}>{d.label}</span><span className={s.resultSection}>{sectionName(d.section)}</span>
                    </li>
                  )
                })}
                {q && results.length === 0 && <li role="presentation" className={s.noResults}>No setting matches “{query}”.</li>}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <p className={s.srOnly} role="status" aria-live="polite">{message}</p>
    </div>
  )
}

function Control({ def, value, onChange, ids, invalid }: { def: SettingDefinition; value: SettingValue; onChange: (v: SettingValue) => void; ids: { label: string; desc: string }; invalid: boolean }) {
  const Icon = icons[def.icon]
  if (def.kind === 'switch') {
    return <Switch data-control="" checked={value === true} onCheckedChange={onChange} aria-labelledby={ids.label} aria-describedby={ids.desc} />
  }
  if (def.kind === 'segmented') {
    return <SegmentedControl label={def.label} value={String(value)} onValueChange={onChange} options={def.options ?? []} />
  }
  if (def.kind === 'select') {
    return (
      <label className={s.select}>
        <Icon size={14} aria-hidden="true" />
        <select data-control="" aria-labelledby={ids.label} aria-describedby={ids.desc} value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {(def.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <ChevronDown size={14} aria-hidden="true" />
      </label>
    )
  }
  return (
    <label className={s.text} data-invalid={invalid ? '' : undefined}>
      {def.prefix && <span className={s.prefix}>{def.prefix}</span>}
      <input data-control="" aria-labelledby={ids.label} aria-describedby={ids.desc} aria-invalid={invalid || undefined} placeholder={def.placeholder} value={String(value)} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

export default SettingsSearch
