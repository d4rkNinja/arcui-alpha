'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, Building2, CalendarDays, Check, ChevronDown, Clock, CreditCard, Globe, KeyRound, LayoutGrid, Link2, Mail, Palette, Search, Shield, SlidersHorizontal, Type, Users, Zap, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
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
  /** Sections in rail order. */
  sections?: SettingsSection[]
  /** Every setting, with its kind, options and search keywords. */
  settings?: SettingDefinition[]
  /** Saved values by setting id. Edits are compared against these. */
  defaultValues?: Record<string, SettingValue>
  /** Setting ids listed in the search before anything is typed. */
  suggested?: string[]
  /** Heading on the left of the header band. */
  title?: string
  /** Persists the draft. Resolve to confirm, reject to keep the Save group in the header with Retry. Without it saving is simulated. */
  onSave?: (values: Record<string, SettingValue>, changed: string[]) => Promise<void> | void
  /** Called on every edit with the full draft. */
  onValuesChange?: (values: Record<string, SettingValue>) => void
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/** Settings for a tasting room as a section rail beside one pane at a time. Each pane mixes sliders, radio cards, segmented pickers, switches and fields. A search opens over the header, switches to the right pane and focuses the matching row. Unsaved changes and the Save group sit in the header band. Saving is simulated unless onSave is given. */
export function SettingsSearch({ sections = settingsSections, settings = settingDefinitions, defaultValues = savedSettings, suggested = suggestedSettingIds, title = 'Tasting room settings', onSave, onValuesChange }: SettingsSearchProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const pane = useRef<HTMLDivElement>(null)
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
    const def = settings.find((d) => d.id === id)
    if (!def) return
    setSection(def.section)
    setMessage(`Opened ${def.label} in ${sectionName(def.section)}`)
    requestAnimationFrame(() => {
      const row = document.getElementById(`${uid}-row-${id}`)
      if (!row) return
      row.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' })
      row.querySelector<HTMLElement>('[data-control]')?.focus({ preventScroll: true })
      setFlash(id)
      later(() => setFlash(''), 1800)
    })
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

  const goSection = (id: string) => {
    setSection(id)
    pane.current?.scrollTo({ top: 0, behavior: 'auto' })
  }

  const firstInvalid = settings.find((d) => errorOf(d))
  const doSave = async () => {
    if (firstInvalid) {
      setMessage(`Correct ${firstInvalid.label} before saving`)
      jump(firstInvalid.id)
      return
    }
    setSave('saving')
    try {
      if (onSave) await onSave(values, changed)
      else await new Promise<void>((resolve) => later(resolve, 900))
      setBaseline(values)
      setSave('saved')
      setMessage('Tasting room settings saved')
      later(() => setSave('idle'), 1800)
    } catch {
      setSave('error')
      setMessage('The settings were not saved')
    }
  }
  const discard = () => {
    setValues(baseline)
    setSave('idle')
    onValuesChange?.(baseline)
    setMessage('Edits discarded')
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

  const showDock = changed.length > 0 || save === 'saved' || save === 'saving'
  const activeSection = sections.find((x) => x.id === section) ?? sections[0]

  return (
    <div data-house className={s.root} onKeyDown={onRootKey}>
      <header className={s.header}>
        <h3 className={s.title}>{title}</h3>
        <AnimatePresence initial={false}>
          {showDock && (
            <motion.div className={s.dock} role="region" aria-label="Unsaved changes" data-state={save === 'saved' ? 'saved' : 'dirty'} {...fade}>
              {save === 'saved' ? (
                <span className={s.dockText}><Check size={iconSize.sm} aria-hidden="true" />Tasting room settings saved</span>
              ) : (
                <>
                  <span className={s.dockText}>
                    <InlineCounter value={changed.length} /> unsaved {changed.length === 1 ? 'change' : 'changes'}
                    {save === 'error' && <span className={s.dockError}>Not saved</span>}
                  </span>
                  <span className={s.dockActions}>
                    <button type="button" className={s.discard} onClick={discard} disabled={save === 'saving'}>Discard</button>
                    <Button size="sm" loading={save === 'saving'} onClick={doSave}>{save === 'error' ? 'Retry' : 'Save'}</Button>
                  </span>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        {!open && (
          <motion.div layoutId={`${uid}-search`} className={s.searchWrap} transition={reduced ? transitions.instant : transitions.layout}>
            <button ref={trigger} type="button" className={s.search} aria-haspopup="dialog" onClick={() => setOpen(true)}>
              <Search size={iconSize.sm} aria-hidden="true" /><span className={s.searchText}>Search settings</span><kbd className={s.kbd}>⌘K</kbd>
            </button>
          </motion.div>
        )}
      </header>

      <div className={s.body}>
        <nav className={s.rail} aria-label="Settings sections">
          {sections.map((sec) => {
            const Icon = icons[sec.icon]
            const count = settings.filter((d) => d.section === sec.id && changed.includes(d.id)).length
            return (
              <button key={sec.id} type="button" className={s.railItem} aria-current={section === sec.id ? 'true' : undefined} onClick={() => goSection(sec.id)}>
                {section === sec.id && <motion.span layoutId={`${uid}-rail`} className={s.railMark} transition={reduced ? transitions.instant : transitions.layout} />}
                <Icon size={iconSize.sm} aria-hidden="true" />
                <span className={s.railText}>{sec.label}</span>
                {count > 0 && <><i className={s.dot} aria-hidden="true" /><span className={s.srOnly}>{count} edited</span></>}
              </button>
            )
          })}
        </nav>

        <div ref={pane} className={s.pane}>
          {activeSection && (
            <motion.section key={activeSection.id} className={s.panel} aria-labelledby={`${uid}-h-${activeSection.id}`} {...fade}>
              <header className={s.panelHead}>
                <h4 id={`${uid}-h-${activeSection.id}`} className={s.panelTitle}>{activeSection.label}</h4>
                <p className={s.panelHint}>{activeSection.description}</p>
              </header>
              <div className={s.rows}>
                {settings.filter((d) => d.section === activeSection.id).map((d) => {
                  const err = errorOf(d)
                  const edited = values[d.id] !== baseline[d.id]
                  const wide = d.kind === 'slider' || d.kind === 'radio'
                  return (
                    <div key={d.id} id={`${uid}-row-${d.id}`} className={s.row} data-wide={wide ? '' : undefined} data-flash={flash === d.id ? '' : undefined}>
                      <div className={s.rowText}>
                        <span id={`${uid}-l-${d.id}`} className={s.rowLabel}>{d.label}{edited && <><i className={s.dot} aria-hidden="true" /><span className={s.srOnly}>Edited</span></>}</span>
                        <span id={`${uid}-d-${d.id}`} className={s.rowHint}>{d.description}</span>
                        {err && <span id={`${uid}-e-${d.id}`} role="alert" className={s.rowError}>{err}</span>}
                      </div>
                      <div className={s.control}>
                        <Control def={d} value={values[d.id]} onChange={(v) => set(d.id, v)} name={`${uid}-n-${d.id}`} ids={{ label: `${uid}-l-${d.id}`, desc: `${uid}-d-${d.id}${err ? ` ${uid}-e-${d.id}` : ''}` }} invalid={Boolean(err)} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </motion.section>
          )}
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div className={s.overlay} {...fade}>
            <motion.div layoutId={`${uid}-search`} className={s.palette} role="dialog" aria-modal="true" aria-label="Search settings" onKeyDown={onPaletteKey} transition={reduced ? transitions.instant : transitions.layout}>
              <div className={s.paletteInput}>
                <Search size={iconSize.md} aria-hidden="true" />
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
                      <Icon size={iconSize.md} aria-hidden="true" /><span className={s.resultLabel}>{d.label}</span><span className={s.resultSection}>{sectionName(d.section)}</span>
                    </li>
                  )
                })}
                {q && results.length === 0 && <li role="presentation" className={s.noResults}>No setting matches “{query}”.</li>}
              </ul>
            </motion.div>
            <div className={s.scrim} onClick={close} aria-hidden="true" />
          </motion.div>
        )}
      </AnimatePresence>
      <p className={s.srOnly} role="status" aria-live="polite">{message}</p>
    </div>
  )
}

function Control({ def, value, onChange, ids, name, invalid }: { def: SettingDefinition; value: SettingValue; onChange: (v: SettingValue) => void; ids: { label: string; desc: string }; name: string; invalid: boolean }) {
  const Icon = icons[def.icon]
  if (def.kind === 'switch') {
    return <Switch data-control="" checked={value === true} onCheckedChange={onChange} aria-labelledby={ids.label} aria-describedby={ids.desc} />
  }
  if (def.kind === 'segmented') {
    return <SegmentedControl label={def.label} value={String(value)} onValueChange={onChange} options={def.options ?? []} />
  }
  if (def.kind === 'slider') {
    const min = def.min ?? 0
    const max = def.max ?? 100
    const num = Number(value)
    const pct = max > min ? Math.round(((num - min) / (max - min)) * 100) : 0
    const text = `${num}${def.unit ?? ''}`
    return (
      <div className={s.slider}>
        <input
          type="range"
          data-control=""
          className={s.range}
          style={{ '--fill': `${pct}%` } as CSSProperties}
          min={min}
          max={max}
          step={def.step ?? 1}
          value={num}
          aria-labelledby={ids.label}
          aria-describedby={ids.desc}
          aria-valuetext={text}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className={s.sliderEnds} aria-hidden="true"><span>{min}{def.unit}</span><span>{max}{def.unit}</span></span>
        <output className={s.sliderValue} aria-hidden="true">{text}</output>
      </div>
    )
  }
  if (def.kind === 'radio') {
    return (
      <div className={s.cards} role="radiogroup" aria-labelledby={ids.label} aria-describedby={ids.desc}>
        {(def.options ?? []).map((o) => {
          const checked = String(value) === o.value
          return (
            <label key={o.value} className={s.card} data-checked={checked ? '' : undefined}>
              <input type="radio" className={s.radio} name={name} value={o.value} checked={checked} data-control={checked ? '' : undefined} onChange={() => onChange(o.value)} />
              <span className={s.cardBody}>
                <span className={s.cardLabel}>{o.label}</span>
                {o.hint && <span className={s.cardHint}>{o.hint}</span>}
              </span>
            </label>
          )
        })}
      </div>
    )
  }
  if (def.kind === 'select') {
    return (
      <label className={s.select}>
        <Icon size={iconSize.sm} aria-hidden="true" />
        <select data-control="" aria-labelledby={ids.label} aria-describedby={ids.desc} value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {(def.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <ChevronDown size={iconSize.sm} aria-hidden="true" />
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
