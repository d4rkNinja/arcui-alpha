'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown } from 'lucide-react'
import { useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { collapse, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { markShapes, type MarkName } from './model-picker-art'
import s from './model-picker.module.css'

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'
export type PickerMark = MarkName

export interface PickerModel {
  id: string
  name: string
  provider: string
  /** The one line shown under the name in the list. */
  blurb: string
  /** The longer sentence shown in the spec sheet. */
  description: string
  context: string
  price: { input: number; output: number }
  /** How quickly it answers, for example "Brisk". */
  speed?: string
  /** Where the engine runs, for example "Northern isles". */
  region?: string
  mark?: PickerMark
  effort?: { levels: Effort[]; default: Effort }
}
export interface PickerProvider {
  id: string
  name: string
  mark: PickerMark
}

const allEfforts: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']
const effortLabel: Record<Effort, string> = { low: 'Light', medium: 'Standard', high: 'Deep', xhigh: 'Deeper', max: 'Deepest' }
const ternEffort = { levels: ['low', 'medium', 'high', 'xhigh'] as Effort[], default: 'medium' as Effort }

/** Sample size of one bulletin, in thousands of tokens read and written. */
const bulletin = { read: 2, write: 0.8 }

export const sampleProviders: PickerProvider[] = [
  { id: 'Saltmarsh Labs', name: 'Saltmarsh Labs', mark: 'burst' },
  { id: 'Harbourlight', name: 'Harbourlight', mark: 'knot' },
  { id: 'Driftwood Audio', name: 'Driftwood Audio', mark: 'spark' },
  { id: 'Tidepool', name: 'Tidepool', mark: 'wave' },
  { id: 'Peat Works', name: 'Peat Works', mark: 'bolt' },
]

export const sampleModels: PickerModel[] = [
  { id: 'tern-large', name: 'Tern Large', provider: 'Saltmarsh Labs', blurb: 'Bulletins, scripts and long edits', description: 'Writes and edits news bulletins, show scripts and long interview cuts.', context: '640K tokens', price: { input: 3.6, output: 18.4 }, speed: 'Steady', region: 'Northern isles', effort: ternEffort },
  { id: 'tern-small', name: 'Tern Small', provider: 'Saltmarsh Labs', blurb: 'Quick headlines and ad reads', description: 'Turns around headlines, ad reads and sign-off lines in a few seconds.', context: '640K tokens', price: { input: 1.7, output: 8.2 }, speed: 'Brisk', region: 'Northern isles', effort: { levels: ['low', 'medium', 'high'], default: 'medium' } },
  { id: 'beacon-2', name: 'Beacon 2', provider: 'Harbourlight', blurb: 'Reviews audio and text together', description: 'Listens to a show and checks it against the written run sheet.', context: '360K tokens', price: { input: 2.9, output: 13.5 }, speed: 'Steady', region: 'Eastern shelf', effort: { levels: allEfforts, default: 'medium' } },
  { id: 'driftwood-archive', name: 'Driftwood Archive', provider: 'Driftwood Audio', blurb: 'Searches years of tapes at once', description: 'Reads the whole tape archive in one pass and finds the right clip.', context: '1.8M tokens', price: { input: 2.2, output: 10.5 }, speed: 'Unhurried', region: 'Cellar vault', effort: undefined },
  { id: 'peat-mini', name: 'Peat Mini', provider: 'Peat Works', blurb: 'Cheap overnight logging', description: 'Logs overnight automation, track by track, at the lowest cost.', context: '96K tokens', price: { input: 0.15, output: 0.6 }, speed: 'Brisk', region: 'Moorland rack' },
  { id: 'tidepool-live', name: 'Tidepool Live', provider: 'Tidepool', blurb: 'Captions for live call-ins', description: 'Writes live captions and short on-air replies while a caller is talking.', context: '192K tokens', price: { input: 2.6, output: 12.8 }, speed: 'Instant', region: 'Harbour edge' },
  { id: 'tern-pocket', name: 'Tern Pocket', provider: 'Saltmarsh Labs', blurb: 'Lowest delay for simple jobs', description: 'The fastest option for short jobs such as time checks and weather lines.', context: '420K tokens', price: { input: 0.08, output: 0.4 }, speed: 'Instant', region: 'Northern isles' },
]

const bulletinCost = (p: { input: number; output: number }) => {
  const dollars = (p.input * bulletin.read + p.output * bulletin.write) / 1000
  return dollars < 0.01 ? `${(dollars * 100).toFixed(2)} cents` : `${(dollars * 100).toFixed(1)} cents`
}

/** A small island sign per engine family. Decorative, so it is hidden from assistive technology. */
export function ModelMark({ mark = 'burst', size = 16 }: { mark?: PickerMark; size?: number }) {
  const shape = markShapes[mark]
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden focusable={false} className={s.mark} style={{ color: shape.tone }}>
      {shape.paths.map((d) => (
        <path key={d} d={d} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  )
}

/** Cross fades its children when `id` changes. Instant when motion is reduced. */
function Fade({ id, children }: { id: string | number; children: ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={id}
        className={s.fade}
        initial={reduce ? false : { opacity: 0, y: 2 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduce ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: { duration: duration.instant, ease: easing.exit } }}
        transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  )
}

const snap = (levels: Effort[], wanted: Effort) => {
  if (levels.includes(wanted)) return wanted
  const at = allEfforts.indexOf(wanted)
  return [...levels].sort((a, b) => Math.abs(allEfforts.indexOf(a) - at) - Math.abs(allEfforts.indexOf(b) - at))[0]
}

export interface ModelPickerProps {
  /** The catalog. */
  models?: PickerModel[]
  /** Providers in the order the extra list groups them. */
  providers?: PickerProvider[]
  /** Model ids pinned at the top of the list. */
  featured?: string[]
  /** The chosen model id (controlled). */
  value?: string
  /** The first chosen model when uncontrolled. */
  defaultValue?: string
  /** Called when someone picks a model. */
  onValueChange?: (id: string, model: PickerModel) => void
  /** Effort for the chosen model (controlled). */
  effort?: Effort
  /** The first effort when uncontrolled. */
  defaultEffort?: Effort
  /** Called when the effort changes, including when a new model snaps it. */
  onEffortChange?: (effort: Effort) => void
  /** Whether the engine list is open (controlled). */
  open?: boolean
  /** Opens the engine list on first render. */
  defaultOpen?: boolean
  /** Called when the engine list opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Shows the spec sheet for the chosen engine. */
  showSummary?: boolean
  /** Class on the root element. */
  className?: string
}

/** A spec sheet for the engine behind the newsroom tools: the chosen engine leads, a horizontal depth scale follows, and the list of other engines opens inline underneath. */
export function ModelPicker({
  models = sampleModels,
  providers = sampleProviders,
  featured,
  value,
  defaultValue,
  onValueChange,
  effort,
  defaultEffort,
  onEffortChange,
  open,
  defaultOpen = false,
  onOpenChange,
  showSummary = true,
  className,
}: ModelPickerProps) {
  const reduce = useReducedMotion()
  const uid = useId()
  const panelId = `${uid}-panel`
  const moreId = `${uid}-more`
  const trigger = useRef<HTMLButtonElement>(null)
  const feat = useMemo(() => {
    const ids = featured ?? (models === sampleModels ? ['tern-large', 'tern-small', 'beacon-2', 'driftwood-archive'] : models.slice(0, 4).map((m) => m.id))
    return ids.map((id) => models.find((m) => m.id === id)).filter((m): m is PickerModel => !!m)
  }, [featured, models])
  const [innerModel, setInnerModel] = useState(defaultValue ?? feat[0]?.id ?? models[0].id)
  const [innerEffort, setInnerEffort] = useState<Effort | undefined>(defaultEffort)
  const [innerOpen, setInnerOpen] = useState(defaultOpen)
  const [more, setMore] = useState(false)
  const [status, setStatus] = useState('')
  const id = value ?? innerModel
  const model = models.find((m) => m.id === id) ?? models[0]
  const levels = model.effort?.levels
  const current: Effort | undefined = levels ? snap(levels, effort ?? innerEffort ?? model.effort!.default) : undefined
  const isOpen = open ?? innerOpen
  const others = models.filter((m) => !feat.includes(m))
  const groups = providers.map((p) => ({ p, items: others.filter((m) => m.provider === p.id) })).filter((g) => g.items.length)
  const markOf = (m: PickerModel) => m.mark ?? providers.find((p) => p.id === m.provider)?.mark ?? 'burst'
  const grow = { ...collapse, transition: reduce ? transitions.instant : collapse.transition }

  const setOpen = (o: boolean) => {
    setInnerOpen(o)
    onOpenChange?.(o)
  }
  const choose = (next: string) => {
    const m = models.find((x) => x.id === next)
    if (!m || next === id) return
    setInnerModel(next)
    onValueChange?.(next, m)
    if (m.effort) {
      const snapped = snap(m.effort.levels, current ?? m.effort.default)
      setInnerEffort(snapped)
      if (snapped !== current) onEffortChange?.(snapped)
    }
    setStatus(`Engine changed to ${m.name}`)
  }
  const chooseEffort = (next: Effort) => {
    setInnerEffort(next)
    onEffortChange?.(next)
    setStatus(`Depth set to ${effortLabel[next]}`)
  }
  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }

  const row = (m: PickerModel) => (
    <label key={m.id} className={s.row} data-checked={m.id === id || undefined}>
      <input
        type="radio"
        name={`${uid}-engine`}
        value={m.id}
        className={s.radio}
        checked={m.id === id}
        onChange={() => choose(m.id)}
        onClick={(e) => { if (e.detail > 0) close() }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); close() } }}
      />
      <ModelMark mark={markOf(m)} size={18} />
      <span className={s.rowText}>
        <span className={s.rowName}>{m.name}</span>
        <span className={s.rowNote}>{m.blurb}</span>
      </span>
      {m.speed && <span className={s.rowPace}>{m.speed}</span>}
      <Check size={iconSize.md} aria-hidden className={s.tick} />
    </label>
  )

  const at = levels && current ? levels.indexOf(current) : 0
  const fill = levels && levels.length > 1 ? at / (levels.length - 1) : 1

  return (
    <section
      className={`${s.root} ${className ?? ''}`}
      data-house
      aria-label="Script engine"
      onKeyDown={(e) => { if (e.key === 'Escape' && isOpen) { e.stopPropagation(); close() } }}
    >
      <header className={s.head}>
        <h3 className={s.title}>Script engine</h3>
        <span className={s.headNote}>Skerrow FM newsroom</span>
      </header>

      {showSummary && (
        <section className={s.sheet} aria-label="Selected engine">
          <div className={s.sheetTop}>
            <Fade id={model.id}>
              <ModelMark mark={markOf(model)} size={28} />
              <span className={s.sheetName}>
                <span className={s.big}>{model.name}</span>
                <span className={s.maker}>by {model.provider}</span>
              </span>
            </Fade>
          </div>
          <p className={s.desc}><Fade id={model.id}>{model.description}</Fade></p>
          <dl className={s.specs}>
            <div className={s.spec}><dt>Pace</dt><dd><Fade id={model.speed ?? 'none'}>{model.speed ?? 'Not listed'}</Fade></dd></div>
            <div className={s.spec}><dt>Home region</dt><dd><Fade id={model.region ?? 'none'}>{model.region ?? 'Not listed'}</Fade></dd></div>
            <div className={s.spec}><dt>Memory</dt><dd><Fade id={model.context}>{model.context}</Fade></dd></div>
            <div className={s.spec}><dt>One bulletin costs</dt><dd><Fade id={`${model.price.input}-${model.price.output}`}>{bulletinCost(model.price)}</Fade></dd></div>
          </dl>
        </section>
      )}

      <fieldset className={s.depth}>
        <legend className={s.legend}>Thinking depth</legend>
        {levels && current ? (
          <div className={s.scale} style={{ gridTemplateColumns: `repeat(${levels.length}, minmax(0, 1fr))`, ['--notch-count' as string]: levels.length * 2 } as CSSProperties}>
            <span className={s.rail} aria-hidden>
              <motion.span className={s.railFill} initial={false} animate={{ scaleX: fill }} transition={reduce ? transitions.instant : transitions.spring} />
            </span>
            {levels.map((l, i) => (
              <label key={l} className={s.notch} data-reached={i <= at || undefined} data-checked={l === current || undefined}>
                <input type="radio" name={`${uid}-effort`} value={l} className={s.radio} checked={l === current} onChange={() => chooseEffort(l)} />
                <span className={s.notchDot} aria-hidden />
                <span className={s.notchLabel}>{effortLabel[l]}</span>
              </label>
            ))}
          </div>
        ) : (
          <p className={s.none}>This engine has no depth setting.</p>
        )}
      </fieldset>

      <button ref={trigger} type="button" className={s.trigger} aria-expanded={isOpen} aria-controls={panelId} onClick={() => setOpen(!isOpen)}>
        <span className={s.triggerLabel}>Switch engine</span>
        <span className={s.triggerNow}>{model.name}</span>
        <ChevronDown size={iconSize.md} aria-hidden className={s.chev} data-open={isOpen || undefined} />
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div key="panel" id={panelId} className={s.panelWrap} {...grow}>
            <div className={s.panel}>
              <fieldset className={s.set}>
                <legend className={s.legend}>Pinned engines</legend>
                {feat.map(row)}
              </fieldset>
              {groups.length > 0 && (
                <>
                  <button type="button" className={s.moreBtn} aria-expanded={more} aria-controls={moreId} onClick={() => setMore(!more)}>
                    <span>Everything else, by maker</span>
                    <ChevronDown size={iconSize.sm} aria-hidden className={s.chev} data-open={more || undefined} />
                  </button>
                  <AnimatePresence initial={false}>
                    {more && (
                      <motion.div key="more" id={moreId} className={s.moreWrap} {...grow}>
                        {groups.map((g) => (
                          <fieldset key={g.p.id} className={s.set}>
                            <legend className={s.legend}>{g.p.name}</legend>
                            {g.items.map(row)}
                          </fieldset>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {showSummary && (
        <p className={s.foot}>A bulletin is counted as 2,000 tokens read and 800 written. Engines, regions and rates are invented samples, not a quote.</p>
      )}
      <p className={s.sr} role="status" aria-live="polite">{status}</p>
    </section>
  )
}
