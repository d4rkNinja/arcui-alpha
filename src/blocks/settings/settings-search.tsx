'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, Building2, CalendarDays, Check, Clock, CreditCard, Globe, KeyRound, LayoutGrid, Link2, Mail, Palette, Search, Shield, SlidersHorizontal, Type, Users, Zap, type LucideIcon } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { fade } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { Button } from '../../components/actions/button/button'
import { Kbd } from '../../components/data-display/kbd/kbd'
import { InputGroup, InputGroupAddon, InputGroupInput } from '../../components/inputs/input-group/input-group'
import { RadioCards } from '../../components/inputs/radio-cards/radio-cards'
import { Select } from '../../components/inputs/select/select'
import { Slider } from '../../components/inputs/slider/slider'
import { Dialog, DialogContent } from '../../components/overlays/dialog/dialog'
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
  const picked = useRef(false)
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
      row.querySelector<HTMLElement>('button[aria-checked], [role="slider"], [role="radio"][tabindex="0"], [role="combobox"], [aria-pressed="true"], input')?.focus({ preventScroll: true })
      setFlash(id)
      later(() => setFlash(''), 1800)
    })
  }
  const openSearch = () => {
    picked.current = false
    setQuery('')
    setActive(0)
    setOpen(true)
  }
  const pick = (id: string) => {
    picked.current = true
    setOpen(false)
    requestAnimationFrame(() => jump(id))
  }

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
      openSearch()
    }
  }
  const onPaletteKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((current + 1) % Math.max(1, results.length)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((current - 1 + results.length) % Math.max(1, results.length)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (results[current]) pick(results[current].id) }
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
                    <Button type="button" variant="ghost" size="sm" onClick={discard} disabled={save === 'saving'}>Discard</Button>
                    <Button size="sm" loading={save === 'saving'} onClick={doSave}>{save === 'error' ? 'Retry' : 'Save'}</Button>
                  </span>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        <Button ref={trigger} type="button" variant="secondary" size="sm" aria-haspopup="dialog" onClick={openSearch}>
          <Search size={iconSize.sm} aria-hidden="true" />Search settings<span className={s.keys} aria-hidden="true"><Kbd keys="mod+k" size="sm" /></span>
        </Button>
      </header>

      <div className={s.body}>
        <nav className={s.rail} aria-label="Settings sections">
          {/* The glide primitive travels down the rail as well as across it on narrow screens. */}
          <GlideHighlight selector='[aria-current="true"]' className={s.railMark} />
          {sections.map((sec) => {
            const Icon = icons[sec.icon]
            const count = settings.filter((d) => d.section === sec.id && changed.includes(d.id)).length
            return (
              // reuse-ok: a full-width nav row (icon, left-aligned name, edited dot); Button centres a single-line label
              <button key={sec.id} type="button" className={s.railItem} aria-current={section === sec.id ? 'true' : undefined} onClick={() => goSection(sec.id)}>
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
                  const mark = edited && <><i className={s.dot} aria-hidden="true" /><span className={s.srOnly}>Edited</span></>
                  const control = <Control def={d} value={values[d.id]} onChange={(v) => set(d.id, v)} ids={{ label: `${uid}-l-${d.id}`, desc: `${uid}-d-${d.id}${err ? ` ${uid}-e-${d.id}` : ''}` }} invalid={Boolean(err)} />
                  return (
                    <div key={d.id} id={`${uid}-row-${d.id}`} className={s.row} data-wide={wide ? '' : undefined} data-flash={flash === d.id ? '' : undefined}>
                      {d.kind === 'slider' ? (
                        // The slider draws its own label and value, so the hint follows it like a field description.
                        <div className={s.sliderRow}>
                          {control}
                          <span className={s.rowHint}>{d.description}{mark}</span>
                        </div>
                      ) : (
                        <>
                          <div className={s.rowText}>
                            <span id={`${uid}-l-${d.id}`} className={s.rowLabel}>{d.label}{mark}</span>
                            <span id={`${uid}-d-${d.id}`} className={s.rowHint}>{d.description}</span>
                            {err && <span id={`${uid}-e-${d.id}`} role="alert" className={s.rowError}>{err}</span>}
                          </div>
                          <div className={s.control}>{control}</div>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            </motion.section>
          )}
        </div>
      </div>

      <Dialog open={open} onOpenChange={(next) => (next ? openSearch() : setOpen(false))}>
        <DialogContent data-house="" title="Search settings" aria-describedby={undefined} onCloseAutoFocus={(e) => { e.preventDefault(); if (!picked.current) trigger.current?.focus() }}>
          <div className={s.palette} onKeyDown={onPaletteKey}>
            <InputGroup>
              <InputGroupAddon><Search size={iconSize.md} aria-hidden="true" /></InputGroupAddon>
              <InputGroupInput
                autoFocus
                role="combobox"
                aria-label="Search settings"
                aria-expanded="true"
                aria-controls={`${uid}-results`}
                aria-activedescendant={results[current] ? `${uid}-opt-${results[current].id}` : undefined}
                aria-autocomplete="list"
                placeholder="Search settings"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setActive(0) }}
              />
            </InputGroup>
            {!q && results.length > 0 && <span className={s.resultsHead} aria-hidden="true">Suggested</span>}
            <div className={s.resultsFrame}>
              <GlideHighlight selector="[data-active]" className={s.resultMark} />
              <ul id={`${uid}-results`} role="listbox" aria-label={q ? 'Results' : 'Suggested settings'} className={s.results}>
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
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <p className={s.srOnly} role="status" aria-live="polite">{message}</p>
    </div>
  )
}

function Control({ def, value, onChange, ids, invalid }: { def: SettingDefinition; value: SettingValue; onChange: (v: SettingValue) => void; ids: { label: string; desc: string }; invalid: boolean }) {
  if (def.kind === 'switch') {
    return <Switch checked={value === true} onCheckedChange={onChange} aria-labelledby={ids.label} aria-describedby={ids.desc} />
  }
  if (def.kind === 'segmented') {
    return <SegmentedControl label={def.label} value={String(value)} onValueChange={onChange} options={def.options ?? []} />
  }
  if (def.kind === 'slider') {
    const min = def.min ?? 0
    const max = def.max ?? 100
    const format = (n: number) => `${n}${def.unit ?? ''}`
    return <Slider label={def.label} min={min} max={max} step={def.step ?? 1} value={Number(value)} onValueChange={(n) => onChange(String(n))} format={format} marks={[{ value: min, label: format(min) }, { value: max, label: format(max) }]} />
  }
  if (def.kind === 'radio') {
    return <RadioCards className={s.cards} options={(def.options ?? []).map((o) => ({ value: o.value, label: o.label, description: o.hint }))} value={String(value)} onValueChange={onChange} aria-labelledby={ids.label} aria-describedby={ids.desc} />
  }
  if (def.kind === 'select') {
    return <Select variant="inline" label={def.label} options={def.options ?? []} value={String(value)} onValueChange={onChange} aria-describedby={ids.desc} />
  }
  return (
    <InputGroup className={s.text}>
      {def.prefix && <InputGroupAddon>{def.prefix}</InputGroupAddon>}
      <InputGroupInput aria-labelledby={ids.label} aria-describedby={ids.desc} aria-invalid={invalid || undefined} placeholder={def.placeholder} value={String(value)} onChange={(e) => onChange(e.target.value)} />
    </InputGroup>
  )
}

export default SettingsSearch
