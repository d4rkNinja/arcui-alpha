'use client'
/*
 * Built on the Radix dropdown menu primitive rather than the library DropdownMenu: that component takes a flat list of
 * actions, and this menu needs radio groups, an inline effort track and a list that opens in place.
 */
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { duration, easing, iconSize, spring } from '../../design-system/tokens/tokens'
import { collapse, transitions } from '../../design-system/motion/presets'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { markShapes, type MarkName } from './model-picker-art'
import { ModelTry } from './model-picker-try'
import s from './model-picker.module.css'

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'
export type PickerMark = MarkName

export interface PickerModel {
  id: string
  name: string
  provider: string
  /** The one line shown under the name in the menu. */
  blurb: string
  /** The longer sentence shown under the pill. */
  description: string
  context: string
  /** Dollars per million tokens. */
  price: { input: number; output: number }
  /** How quickly it answers, shown under the pill when set. */
  speed?: string
  /** Where the model runs, shown under the pill when set. */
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
const effortLabel: Record<Effort, string> = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra', max: 'Max' }
const effortName: Record<Effort, string> = { low: 'low', medium: 'medium', high: 'high', xhigh: 'extra high', max: 'maximum' }

export const sampleProviders: PickerProvider[] = [
  { id: 'Atlas', name: 'Atlas', mark: 'burst' },
  { id: 'Meridian', name: 'Meridian', mark: 'knot' },
  { id: 'Northwind', name: 'Northwind', mark: 'wave' },
]

export const sampleModels: PickerModel[] = [
  { id: 'atlas-large', name: 'Atlas Large', provider: 'Atlas', blurb: 'Analysis and code changes', description: 'For multi-step analysis, code changes and long documents.', context: '400K', price: { input: 5, output: 25 }, effort: { levels: allEfforts, default: 'medium' } },
  { id: 'atlas-medium', name: 'Atlas Medium', provider: 'Atlas', blurb: 'Drafting and support replies', description: 'For everyday drafting, summaries and support replies.', context: '200K', price: { input: 2, output: 8 }, effort: { levels: ['low', 'medium', 'high'], default: 'medium' } },
  { id: 'atlas-mini', name: 'Atlas Mini', provider: 'Atlas', blurb: 'Tagging and routing', description: 'For short, high-volume tasks such as tagging and routing.', context: '128K', price: { input: 0.25, output: 1 } },
  { id: 'meridian-code', name: 'Meridian Code', provider: 'Meridian', blurb: 'Review and refactors', description: 'For code review, refactors and test writing.', context: '256K', price: { input: 4, output: 16 }, effort: { levels: ['low', 'medium', 'high'], default: 'high' } },
  { id: 'meridian-flash', name: 'Meridian Flash', provider: 'Meridian', blurb: 'Inline completion', description: 'For autocomplete and small inline edits.', context: '64K', price: { input: 0.2, output: 0.8 } },
  { id: 'northwind-long', name: 'Northwind Long', provider: 'Northwind', blurb: 'Very long files', description: 'For very long files and transcripts in one pass.', context: '1M', price: { input: 3, output: 12 }, effort: { levels: ['low', 'medium', 'high'], default: 'medium' } },
  { id: 'northwind-voice', name: 'Northwind Voice', provider: 'Northwind', blurb: 'Call notes and transcripts', description: 'For live transcripts and notes from calls.', context: '128K', price: { input: 1.5, output: 6 } },
]

/** A small sign per model family. Decorative, so it is hidden from assistive technology. */
export function ModelMark({ mark = 'burst', size = 16 }: { mark?: PickerMark; size?: number }) {
  const shape = markShapes[mark]
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden focusable={false} className={s.mark} style={{ color: shape.tone }}>
      {shape.paths.map((d) => (
        <path key={d} d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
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

/** Springs to the measured width of its content when `id` changes, so the pill never snaps to a new name. */
function Morph({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  const measure = useRef<HTMLSpanElement>(null)
  const seen = useRef(id)
  const [size, setSize] = useState<{ width: number | 'auto'; travel: boolean }>({ width: 'auto', travel: false })
  useLayoutEffect(() => {
    const node = measure.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const current = node.dataset.id!
      const travel = seen.current !== current
      seen.current = current
      // The fractional width, rounded up: a whole-pixel offsetWidth can clip the last letter.
      setSize({ width: Math.ceil(entry?.borderBoxSize?.[0]?.inlineSize ?? node.offsetWidth + 1), travel })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <motion.span className={s.morph} initial={false} animate={{ width: size.width }} transition={size.travel && !reduce ? spring.snappy : transitions.instant}>
      <span ref={measure} data-id={id} className={s.measure} aria-hidden="true">{children}</span>
      <Fade id={id}>{children}</Fade>
    </motion.span>
  )
}

const snap = (levels: Effort[], wanted: Effort) => {
  if (levels.includes(wanted)) return wanted
  const at = allEfforts.indexOf(wanted)
  return [...levels].sort((a, b) => Math.abs(allEfforts.indexOf(a) - at) - Math.abs(allEfforts.indexOf(b) - at))[0]
}

/** "400K" or "1M" as a number, so context windows can be compared. Zero when it is written some other way. */
const windowSize = (text: string) => {
  const m = /^\s*([\d.]+)\s*([KM])/i.exec(text)
  return m ? Number(m[1]) * (m[2].toUpperCase() === 'M' ? 1_000_000 : 1_000) : 0
}

/** Where the chosen model sits against the largest value in the catalog. It slides when the model changes. */
function Meter({ share }: { share: number }) {
  const reduce = useReducedMotion()
  return (
    <dd className={s.meter} aria-hidden="true">
      <motion.span initial={false} animate={{ scaleX: share }} transition={reduce ? transitions.instant : transitions.layout} />
    </dd>
  )
}

/** Left and right move along the effort track; up and down stay with the menu. */
function sideways(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  event.preventDefault()
  const next = event.key === 'ArrowRight' ? event.currentTarget.nextElementSibling : event.currentTarget.previousElementSibling
  if (next instanceof HTMLElement && next.getAttribute('role') === 'menuitemradio') next.focus()
}

export interface ModelPickerProps {
  /** The catalog. */
  models?: PickerModel[]
  /** Providers in the order the extra list groups them. */
  providers?: PickerProvider[]
  /** Model ids pinned at the top of the menu. */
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
  /** Whether the menu is open (controlled). */
  open?: boolean
  /** Opens the menu on first render. */
  defaultOpen?: boolean
  /** Called when the menu opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Shows the short review of the chosen model under the pill. */
  showSummary?: boolean
  /** Lets someone ask the chosen model a sample question and compare the last replies. On with the sample catalog, needs `showSummary`. */
  showSample?: boolean
  /** `pill` is the standalone control; `inline` is a quieter, smaller button for a composer or settings toolbar. */
  variant?: 'pill' | 'inline'
  /** Class on the root element. */
  className?: string
}

/** One quiet pill that names the model. It opens a menu of featured models, the effort level and every other model by provider. */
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
  showSample = models === sampleModels,
  variant = 'pill',
  className,
}: ModelPickerProps) {
  const reduce = useReducedMotion()
  const feat = useMemo(() => {
    const ids = featured ?? (models === sampleModels ? ['atlas-large', 'atlas-medium', 'atlas-mini'] : models.slice(0, 3).map((m) => m.id))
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
  const grouped = providers.map((p) => ({ p, items: others.filter((m) => m.provider === p.id) })).filter((g) => g.items.length)
  const loose = others.filter((m) => !providers.some((p) => p.id === m.provider))
  const groups = loose.length ? [...grouped, { p: { id: 'other', name: 'Other', mark: 'spark' as PickerMark }, items: loose }] : grouped
  const markOf = (m: PickerModel) => m.mark ?? providers.find((p) => p.id === m.provider)?.mark ?? 'burst'
  const largest = useMemo(() => ({
    context: Math.max(...models.map((m) => windowSize(m.context))),
    input: Math.max(...models.map((m) => m.price.input)),
    output: Math.max(...models.map((m) => m.price.output)),
  }), [models])
  const share = (value: number, max: number) => (max > 0 ? value / max : 0)
  const grow = { ...collapse, transition: reduce ? transitions.instant : collapse.transition }

  const setOpen = (o: boolean) => {
    // A menu reopened on a model from the longer list shows where that model is.
    if (o) setMore(!feat.some((m) => m.id === id))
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
    setStatus(`Model changed to ${m.name}`)
  }
  const chooseEffort = (next: Effort) => {
    setInnerEffort(next)
    onEffortChange?.(next)
    setStatus(`Effort set to ${effortName[next]}`)
  }

  const row = (m: PickerModel, index: number) => (
    <Menu.RadioItem key={m.id} value={m.id} className={s.item} textValue={m.name} style={{ '--order': Math.min(index, 8) } as CSSProperties}>
      <span className={s.itemMark} aria-hidden="true"><ModelMark mark={markOf(m)} size={iconSize.md} /></span>
      <span className={s.itemText}>
        <span className={s.itemName}>{m.name}</span>
        <span className={s.itemNote}>{m.blurb}</span>
      </span>
      <svg className={s.tick} viewBox="0 0 24 24" aria-hidden="true">
        <Menu.ItemIndicator asChild><path d="M5 13l4 4L19 7" /></Menu.ItemIndicator>
      </svg>
    </Menu.RadioItem>
  )

  return (
    <div className={`${s.root} ${className ?? ''}`} data-variant={variant} data-summary={showSummary || undefined}>
      <Menu.Root open={isOpen} onOpenChange={setOpen}>
        <Menu.Trigger asChild>
          <Button variant={variant === 'inline' ? 'ghost' : 'secondary'} size={variant === 'inline' ? 'sm' : 'md'} type="button" className={s.pill}>
            <span className={s.sr}>Model: </span>
            <Morph id={`${model.id}-${current ?? 'none'}`}>
              <ModelMark mark={markOf(model)} size={iconSize.md} />
              <span className={s.pillName}>{model.name}</span>{' '}
              {current && <span className={s.pillEffort}>{effortLabel[current]}<span className={s.sr}> effort</span></span>}
            </Morph>
            <span className={s.sr}>. Change model</span>
            <ChevronDown size={iconSize.md} aria-hidden className={s.chevron} />
          </Button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content className={s.menu} sideOffset={8} align={variant === 'inline' ? 'end' : 'center'} collisionPadding={12} loop aria-label="Model and effort">
            <GlideHighlight className={s.highlight} />
            <Menu.RadioGroup value={id} onValueChange={choose} aria-label="Featured models">
              {feat.map(row)}
            </Menu.RadioGroup>

            <Menu.Separator className={s.separator} />
            <div className={s.effort}>
              <Menu.Label className={s.label}>Effort</Menu.Label>
              {levels && current ? (
                <Menu.RadioGroup value={current} onValueChange={(v) => chooseEffort(v as Effort)} className={s.track} aria-label="Effort">
                  <ElasticIndicator selector='[data-state="checked"]' className={s.thumb} />
                  {levels.map((level) => (
                    <Menu.RadioItem key={level} value={level} className={s.level} aria-label={`${effortName[level]} effort`} onSelect={(e) => e.preventDefault()} onKeyDown={sideways}>
                      {effortLabel[level]}
                    </Menu.RadioItem>
                  ))}
                </Menu.RadioGroup>
              ) : (
                <p className={s.none}>{model.name} has no effort setting.</p>
              )}
            </div>

            {groups.length > 0 && (
              <>
                <Menu.Separator className={s.separator} />
                <Menu.Item className={s.moreItem} aria-expanded={more} onSelect={(e) => { e.preventDefault(); setMore(!more) }}>
                  <span>More models</span>
                  <span className={s.count}>{others.length}</span>
                  <ChevronDown size={iconSize.md} aria-hidden className={s.moreChevron} data-open={more || undefined} />
                </Menu.Item>
                <AnimatePresence initial={false}>
                  {more && (
                    <motion.div key="more" className={s.more} {...grow}>
                      <Menu.RadioGroup value={id} onValueChange={choose} aria-label="More models">
                        {groups.map((g) => (
                          <Menu.Group key={g.p.id}>
                            <Menu.Label className={s.label}>{g.p.name}</Menu.Label>
                            {g.items.map(row)}
                          </Menu.Group>
                        ))}
                      </Menu.RadioGroup>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            )}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>

      {showSummary && (
        <section className={s.summary} aria-label="Selected model">
          <p className={s.desc}><Fade id={model.id}>{model.description}</Fade></p>
          <dl className={s.facts}>
            <div className={s.fact}><dt>Context</dt><Meter share={share(windowSize(model.context), largest.context)} /><dd><Fade id={model.context}>{model.context}</Fade></dd></div>
            <div className={s.fact}><dt>Input</dt><Meter share={share(model.price.input, largest.input)} /><dd><AnimatedCounter value={model.price.input} prefix="$" decimals={2} size="sm" /></dd></div>
            <div className={s.fact}><dt>Output</dt><Meter share={share(model.price.output, largest.output)} /><dd><AnimatedCounter value={model.price.output} prefix="$" decimals={2} size="sm" /></dd></div>
            {model.speed && <div className={s.fact}><dt>Speed</dt><dd className={s.wide}><Fade id={model.speed}>{model.speed}</Fade></dd></div>}
            {model.region && <div className={s.fact}><dt>Region</dt><dd className={s.wide}><Fade id={model.region}>{model.region}</Fade></dd></div>}
          </dl>
          <p className={s.note}>{models === sampleModels ? 'Sample models. Prices per million tokens, bars compare the catalog.' : 'Prices per million tokens. Bars compare the catalog.'}</p>
        </section>
      )}
      {showSummary && showSample && <ModelTry model={model} effort={current} effortText={(e) => effortLabel[e]} />}
      <p className={s.sr} role="status" aria-live="polite">{status}</p>
    </div>
  )
}
