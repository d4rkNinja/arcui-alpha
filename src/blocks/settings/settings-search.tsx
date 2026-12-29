'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, Building2, CalendarDays, Clock, CornerDownLeft, CreditCard, Globe, KeyRound, LayoutGrid, Link2, Mail, Palette, Search, Shield, SlidersHorizontal, Type, Users, Zap, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { Kbd } from '../../components/data-display/kbd/kbd'
import { UnsavedBar } from '../../components/feedback/unsaved-bar/unsaved-bar'
import { Input } from '../../components/inputs/input/input'
import { RadioCards } from '../../components/inputs/radio-cards/radio-cards'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { Slider } from '../../components/inputs/slider/slider'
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
  /** Heading of the page. */
  title?: string
  /** Persists the draft. Resolve to confirm, reject to keep the unsaved bar open with Retry. Without it saving is simulated. */
  onSave?: (values: Record<string, SettingValue>, changed: string[]) => Promise<void> | void
  /** Called on every edit with the full draft. */
  onValuesChange?: (values: Record<string, SettingValue>) => void
}

/** The part of a name that matched what was typed. */
function Highlight({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query) : -1
  if (at < 0) return <>{text}</>
  return <>{text.slice(0, at)}<mark className={s.match}>{text.slice(at, at + query.length)}</mark>{text.slice(at + query.length)}</>
}

/** Workspace settings on one scrolling page. A search field grows into a palette that takes you to any setting, the section list follows the scroll, and edits collect in a save bar. Saving is simulated unless onSave is given. */
export function SettingsSearch({ sections = settingsSections, settings = settingDefinitions, defaultValues = savedSettings, suggested = suggestedSettingIds, title = 'Settings', onSave, onValuesChange }: SettingsSearchProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const frameRef = useRef<HTMLDivElement>(null)
  const pane = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const jumping = useRef(false)
  const settle = useTimeout()
  const [baseline, setBaseline] = useState(defaultValues)
  const [values, setValues] = useState(defaultValues)
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState({ width: 0, height: 0 })
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [section, setSection] = useState(sections[0]?.id ?? '')
  const [flash, setFlash] = useState('')
  const [round, setRound] = useState(0)
  const [message, setMessage] = useState('')

  const changed = settings.filter((d) => values[d.id] !== baseline[d.id]).map((d) => d.id)
  const errorOf = (d: SettingDefinition) => (d.validate && typeof values[d.id] === 'string' ? d.validate(values[d.id] as string) : '')
  const sectionName = (id: string) => sections.find((x) => x.id === id)?.label ?? ''

  const q = query.trim().toLowerCase()
  const results = (q
    ? settings.filter((d) => [d.label, d.description, sectionName(d.section), ...(d.keywords ?? [])].join(' ').toLowerCase().includes(q))
      .sort((a, b) => Number(b.label.toLowerCase().includes(q)) - Number(a.label.toLowerCase().includes(q)))
    : suggested.map((id) => settings.find((d) => d.id === id)).filter((d): d is SettingDefinition => Boolean(d))
  ).slice(0, 5)
  const current = Math.min(active, Math.max(0, results.length - 1))

  const set = (id: string, value: SettingValue) => {
    const next = { ...values, [id]: value }
    setValues(next)
    onValuesChange?.(next)
  }

  const row = (id: string) => pane.current?.querySelector<HTMLElement>(`[data-setting="${id}"]`)
  const scrollPane = (top: number) => {
    jumping.current = true
    pane.current?.scrollTo?.({ top, behavior: reduced ? 'auto' : 'smooth' })
    settle(() => { jumping.current = false }, 700)
  }
  const offsetIn = (node: HTMLElement) => node.getBoundingClientRect().top - (pane.current?.getBoundingClientRect().top ?? 0) + (pane.current?.scrollTop ?? 0)

  const jump = (id: string) => {
    const def = settings.find((d) => d.id === id)
    const node = row(id)
    if (!def || !node || !pane.current) return
    setSection(def.section)
    setMessage(`Opened ${def.label} in ${sectionName(def.section)}`)
    scrollPane(Math.max(0, offsetIn(node) - pane.current.clientHeight / 3))
    // reuse-ok: this is the Switch component with a role selector for focus, not a hand-rolled switch
    node.querySelector<HTMLElement>('button[role="switch"], [role="slider"], [role="radio"][tabindex="0"], [role="combobox"], [aria-pressed="true"], [aria-checked="true"], input')?.focus({ preventScroll: true })
    // Restart the wash when the same row is picked twice.
    setFlash('')
    requestAnimationFrame(() => setFlash(id))
    later(() => setFlash(''), 2400)
  }

  const goSection = (id: string) => {
    setSection(id)
    const node = pane.current?.querySelector<HTMLElement>(`[data-section="${id}"]`)
    if (node) scrollPane(offsetIn(node))
  }
  /** The section list marks whichever section has reached the top of the page. */
  const spy = () => {
    const host = pane.current
    if (!host || jumping.current) return
    const nodes = [...host.querySelectorAll<HTMLElement>('[data-section]')]
    const atEnd = host.scrollTop + host.clientHeight >= host.scrollHeight - 2
    const passed = nodes.filter((node) => offsetIn(node) <= host.scrollTop + host.clientHeight / 4)
    const next = (atEnd ? nodes[nodes.length - 1] : passed[passed.length - 1] ?? nodes[0])?.dataset.section
    if (next) setSection(next)
  }

  const openSearch = () => {
    const box = trigger.current?.getBoundingClientRect()
    setFrom({ width: box?.width ?? 0, height: box?.height ?? 0 })
    setQuery('')
    setActive(0)
    setOpen(true)
  }
  const close = () => {
    setOpen(false)
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }
  const pick = (id: string) => {
    setOpen(false)
    requestAnimationFrame(() => jump(id))
  }

  const save = async () => {
    const invalid = settings.find((d) => errorOf(d))
    if (invalid) {
      jump(invalid.id)
      throw new Error(`Correct ${invalid.label} first`)
    }
    const next = values
    if (onSave) await onSave(next, changed)
    else await new Promise<void>((resolve) => window.setTimeout(resolve, 900))
    setBaseline(next)
    setMessage('Settings saved')
  }
  const discard = () => {
    setValues(baseline)
    setRound((n) => n + 1)
    onValuesChange?.(baseline)
    setMessage('Edits discarded')
  }

  // The open palette is modal within the frame, so focus stays in its field.
  useEffect(() => {
    if (open) frameRef.current?.querySelector<HTMLInputElement>('[role="combobox"][aria-controls]')?.focus({ preventScroll: true })
  }, [open])

  // On narrow screens the section list is a row; keep the current one in view without moving the page.
  useEffect(() => {
    const list = rail.current
    const item = list?.querySelector<HTMLElement>('[aria-current="true"]')
    if (list && item && list.scrollWidth > list.clientWidth) list.scrollTo?.({ left: item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2, behavior: reduced ? 'auto' : 'smooth' })
  }, [section, reduced])

  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
    if (open) return
    if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
      e.preventDefault()
      openSearch()
    }
  }
  const onPaletteKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((current + 1) % Math.max(1, results.length)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((current - 1 + results.length) % Math.max(1, results.length)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (results[current]) pick(results[current].id) }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
    else if (e.key === 'Tab') e.preventDefault()
  }

  const grown: ReactNode = (
    <>
      <div className={s.query}>
        <Search size={iconSize.md} aria-hidden="true" />
        {/* reuse-ok: the field is the palette's own top edge; it grows out of the trigger and carries no box of its own */}
        <input
          role="combobox"
          aria-label="Search settings"
          aria-expanded="true"
          aria-controls={`${uid}-results`}
          aria-activedescendant={results[current] ? `${uid}-opt-${results[current].id}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder="Search settings"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0) }}
        />
        {/* reuse-ok: a small key cap that closes the palette */}
        <button type="button" className={s.esc} onClick={close} aria-label="Close search">Esc</button>
      </div>
      {!q && results.length > 0 && <p className={s.resultsHead} aria-hidden="true">Suggested</p>}
      <div className={s.resultsFrame}>
        <GlideHighlight selector="[data-active]" className={s.resultMark} />
        <ul id={`${uid}-results`} role="listbox" aria-label={q ? 'Results' : 'Suggested settings'} className={s.results}>
          {results.map((d, i) => {
            const Icon = icons[d.icon]
            return (
              <li key={d.id} id={`${uid}-opt-${d.id}`} role="option" aria-selected={i === current} className={s.result} data-active={i === current ? '' : undefined} onPointerMove={() => setActive(i)} onClick={() => pick(d.id)}>
                <Icon size={iconSize.md} aria-hidden="true" />
                <span className={s.resultText}>
                  <span className={s.resultLabel}><Highlight text={d.label} query={q} /></span>
                  <span className={s.resultHint}>{d.description}</span>
                </span>
                <span className={s.resultSection}>{sectionName(d.section)}</span>
              </li>
            )
          })}
        </ul>
        {results.length === 0 && <p className={s.noResults}>No setting matches “{query}”.</p>}
      </div>
      <div className={s.hints} aria-hidden="true">
        <span><Kbd keys="up" size="sm" /><Kbd keys="down" size="sm" />Move</span>
        <span><CornerDownLeft size={iconSize.sm} />Go to setting</span>
      </div>
    </>
  )

  return (
    <div ref={frameRef} data-house="" className={s.root} onKeyDown={onRootKey}>
      <header className={s.header} inert={open}>
        <h3 className={s.title}>{title}</h3>
        {/* reuse-ok: looks like a field and becomes the palette; Button centres a single label */}
        <button ref={trigger} type="button" className={s.trigger} data-hidden={open || undefined} aria-haspopup="dialog" aria-expanded={open} onClick={openSearch}>
          <Search size={iconSize.md} aria-hidden="true" />
          <span>Search settings</span>
          <span className={s.keys} aria-hidden="true"><Kbd keys="mod+k" size="sm" /></span>
        </button>
      </header>

      <div className={s.body} inert={open}>
        <nav ref={rail} className={s.rail} aria-label="Settings sections">
          <GlideHighlight selector='[aria-current="true"]' className={s.railMark} />
          {sections.map((sec) => {
            const Icon = icons[sec.icon]
            const count = settings.filter((d) => d.section === sec.id && changed.includes(d.id)).length
            return (
              // reuse-ok: a full-width nav row (icon, left-aligned name, edited dot); Button centres a single-line label
              <button key={sec.id} type="button" className={s.railItem} aria-current={section === sec.id ? 'true' : undefined} onClick={() => goSection(sec.id)}>
                <Icon size={iconSize.md} aria-hidden="true" />
                <span className={s.railText}>{sec.label}</span>
                {count > 0 && <><i className={s.dot} aria-hidden="true" /><span className={s.srOnly}>{count} edited</span></>}
              </button>
            )
          })}
        </nav>

        <div ref={pane} className={s.pane} onScroll={spy} tabIndex={0} role="region" aria-label="All settings">
          {sections.map((sec) => (
            <section key={sec.id} className={s.panel} data-section={sec.id} aria-labelledby={`${uid}-h-${sec.id}`}>
              <h4 id={`${uid}-h-${sec.id}`} className={s.panelTitle}>{sec.label}</h4>
              <p className={s.panelHint}>{sec.description}</p>
              {settings.filter((d) => d.section === sec.id).map((d) => {
                const error = errorOf(d)
                const edited = values[d.id] !== baseline[d.id]
                const wide = d.kind === 'slider' || d.kind === 'radio'
                const ids = { label: `${uid}-l-${d.id}`, desc: `${uid}-d-${d.id}` }
                return (
                  <div key={d.id} data-setting={d.id} className={s.row} data-wide={wide || undefined} data-flash={flash === d.id || undefined}>
                    <div className={s.rowText}>
                      <span id={ids.label} className={s.rowLabel}>{d.label}{edited && <><i className={s.dot} aria-hidden="true" /><span className={s.srOnly}>Edited</span></>}</span>
                      <span id={ids.desc} className={s.rowHint}>{d.description}</span>
                    </div>
                    <div className={s.control}>
                      <Control def={d} value={values[d.id]} onChange={(v) => set(d.id, v)} ids={ids} error={error} />
                    </div>
                  </div>
                )
              })}
            </section>
          ))}
        </div>
      </div>

      <UnsavedBar key={round} className={s.saveBar} dirty={changed.length > 0} changes={changed.length} saveLabel="Save" onSave={save} onDiscard={discard} />

      <AnimatePresence>
        {open && (
          <motion.div key="scrim" className={s.scrim} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter} onClick={close} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {open && (
          <div key="anchor" className={s.anchor}>
            {/* reuse-ok: the palette grows out of the search field, which a centred Dialog cannot do */}
            <motion.div
              /* reuse-ok: the palette grows out of the search field, which a centred Dialog cannot do */
              role="dialog"
              aria-modal="true"
              aria-label="Search settings"
              className={s.palette}
              onKeyDown={onPaletteKey}
              initial={reduced || !from.width ? { opacity: 0 } : { opacity: 1, width: from.width, height: from.height }}
              animate={{ opacity: 1, width: '100%', height: 'auto' }}
              exit={{ opacity: 0, transition: transitions.exit }}
              transition={reduced ? transitions.instant : transitions.morph}
            >
              <div className={s.paletteInner}>{grown}</div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <p className={s.srOnly} role="status" aria-live="polite">{message}</p>
    </div>
  )
}

function Control({ def, value, onChange, ids, error }: { def: SettingDefinition; value: SettingValue; onChange: (v: SettingValue) => void; ids: { label: string; desc: string }; error: string }) {
  if (def.kind === 'switch') {
    return <Switch checked={value === true} onCheckedChange={onChange} aria-labelledby={ids.label} aria-describedby={ids.desc} />
  }
  if (def.kind === 'segmented') {
    return <SegmentedControl label={def.label} value={String(value)} onValueChange={onChange} options={def.options ?? []} />
  }
  if (def.kind === 'slider') {
    const min = def.min ?? 0
    const max = def.max ?? 100
    return <div className={s.wideControl}><Slider label={def.label} min={min} max={max} step={def.step ?? 1} value={Number(value)} onValueChange={(n) => onChange(String(n))} format={(n: number) => `${n}${def.unit ?? ''}`} /></div>
  }
  if (def.kind === 'radio') {
    return <RadioCards className={s.wideControl} options={(def.options ?? []).map((o) => ({ value: o.value, label: o.label, description: o.hint }))} value={String(value)} onValueChange={onChange} aria-labelledby={ids.label} aria-describedby={ids.desc} />
  }
  if (def.kind === 'select') {
    return <div className={s.field}><Select label={def.label} options={def.options ?? []} value={String(value)} onValueChange={onChange} aria-describedby={ids.desc} /></div>
  }
  return (
    <div className={s.field}>
      <Input label={def.label} aria-label={def.label} leading={def.prefix} placeholder={def.placeholder} error={error || undefined} value={String(value)} autoComplete="off" spellCheck={false} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

export default SettingsSearch
