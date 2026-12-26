'use client'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, ChevronRight, Gauge, Layers } from 'lucide-react'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import s from './model-picker.module.css'

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'
export type PickerMark = 'burst' | 'knot' | 'spark' | 'wave' | 'bolt'

export interface PickerModel {
  id: string
  name: string
  provider: string
  /** The one line shown under the name in the menu. */
  blurb: string
  /** The longer sentence shown in the review. */
  description: string
  context: string
  price: { input: number; output: number }
  mark?: PickerMark
  effort?: { levels: Effort[]; default: Effort }
}
export interface PickerProvider {
  id: string
  name: string
  mark: PickerMark
}

const allEfforts: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']
const effortLabel: Record<Effort, string> = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max' }
const claudeEffort = { levels: ['low', 'medium', 'high', 'xhigh'] as Effort[], default: 'medium' as Effort }

export const sampleProviders: PickerProvider[] = [
  { id: 'Anthropic', name: 'Anthropic', mark: 'burst' },
  { id: 'Northlight', name: 'Northlight', mark: 'knot' },
  { id: 'Meridian', name: 'Meridian', mark: 'spark' },
  { id: 'Tidal', name: 'Tidal', mark: 'wave' },
  { id: 'Quill', name: 'Quill', mark: 'bolt' },
]

export const sampleModels: PickerModel[] = [
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', provider: 'Anthropic', blurb: 'Coding, agents and analysis', description: 'Coding, agents and analysis.', context: '1M tokens', price: { input: 4, output: 20 }, effort: claudeEffort },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', provider: 'Anthropic', blurb: 'Fast everyday work', description: 'Fast everyday work.', context: '1M tokens', price: { input: 2, output: 10 }, effort: { levels: ['low', 'medium', 'high'], default: 'medium' } },
  { id: 'gpt-6.1-sol', name: 'GPT-6.1 Sol', provider: 'Northlight', blurb: 'Text and image reasoning', description: 'Text and image reasoning.', context: '400K tokens', price: { input: 3, output: 15 }, effort: { levels: allEfforts, default: 'medium' } },
  { id: 'gemini-4-argon', name: 'Gemini 4 Argon', provider: 'Meridian', blurb: 'Read entire repositories', description: 'Read entire repositories.', context: '2M tokens', price: { input: 2.5, output: 12 } },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', provider: 'Anthropic', blurb: 'Lowest latency', description: 'Lowest latency for simple tasks.', context: '500K tokens', price: { input: 0.1, output: 0.5 } },
  { id: 'grok-4-7', name: 'Grok 4.7', provider: 'Tidal', blurb: 'Live, conversational', description: 'Live, conversational answers.', context: '256K tokens', price: { input: 3, output: 15 } },
  { id: 'deepseek-v4-flash', name: 'DeepSeek V4.1 Flash', provider: 'Quill', blurb: 'Cheap bulk work', description: 'Cheap bulk work.', context: '128K tokens', price: { input: 0.2, output: 0.8 } },
]

const price = (n: number) => `$${n.toFixed(2)}`

/** A small generic glyph per provider family. Decorative, so it is hidden from assistive technology. */
export function ModelMark({ mark = 'burst', size = 16 }: { mark?: PickerMark; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true as const, focusable: false as const, className: s.mark }
  if (mark === 'burst')
    return (
      <svg {...common} style={{ color: 'var(--tone-amber)' }}>
        {Array.from({ length: 10 }, (_, i) => <line key={i} x1="12" y1="12" x2="12" y2="2.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" transform={`rotate(${i * 36} 12 12)`} />)}
      </svg>
    )
  if (mark === 'knot')
    return (
      <svg {...common} style={{ color: 'var(--foreground)' }}>
        {[0, 60, 120].map((r) => <ellipse key={r} cx="12" cy="12" rx="9" ry="4.2" fill="none" stroke="currentColor" strokeWidth="1.6" transform={`rotate(${r} 12 12)`} />)}
      </svg>
    )
  if (mark === 'spark')
    return (
      <svg {...common} style={{ color: 'var(--tone-sky)' }}>
        <path d="M12 2c.8 5.6 4.4 9.2 10 10-5.6.8-9.2 4.4-10 10-.8-5.6-4.4-9.2-10-10 5.6-.8 9.2-4.4 10-10z" fill="currentColor" />
      </svg>
    )
  if (mark === 'wave')
    return (
      <svg {...common} style={{ color: 'var(--tone-teal)' }}>
        <path d="M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    )
  return (
    <svg {...common} style={{ color: 'var(--tone-violet)' }}>
      <path d="M13 2 5 13h6l-1 9 9-12h-6z" fill="currentColor" />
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
        exit={reduce ? { opacity: 0, transition: { duration: duration.instant * 0 } } : { opacity: 0, transition: { duration: duration.instant, ease: easing.exit } }}
        transition={reduce ? { duration: duration.instant * 0 } : { duration: duration.fast, ease: easing.enter }}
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
  /** Providers in the order More models groups them. */
  providers?: PickerProvider[]
  /** Model ids listed at the top of the menu. */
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
  /** Shows the review under the pill. */
  showSummary?: boolean
  /** Class on the root element. */
  className?: string
}

/** One quiet pill that opens featured models, a reasoning effort submenu and every other model by provider. */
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
  const statusId = useId()
  const feat = useMemo(() => {
    const ids = featured ?? (models === sampleModels ? ['claude-opus-5-5', 'claude-sonnet-5-5', 'gpt-6.1-sol', 'gemini-4-argon'] : models.slice(0, 4).map((m) => m.id))
    return ids.map((id) => models.find((m) => m.id === id)).filter((m): m is PickerModel => !!m)
  }, [featured, models])
  const [innerModel, setInnerModel] = useState(defaultValue ?? feat[0]?.id ?? models[0].id)
  const [innerEffort, setInnerEffort] = useState<Effort | undefined>(defaultEffort)
  const [innerOpen, setInnerOpen] = useState(defaultOpen)
  const [status, setStatus] = useState('')
  const id = value ?? innerModel
  const model = models.find((m) => m.id === id) ?? models[0]
  const levels = model.effort?.levels
  const current: Effort | undefined = levels ? snap(levels, effort ?? innerEffort ?? model.effort!.default) : undefined
  const isOpen = open ?? innerOpen
  const others = models.filter((m) => !feat.includes(m))
  const groups = providers.map((p) => ({ p, items: others.filter((m) => m.provider === p.id) })).filter((g) => g.items.length)
  const markOf = (m: PickerModel) => m.mark ?? providers.find((p) => p.id === m.provider)?.mark ?? 'burst'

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
  const chooseEffort = (next: string) => {
    setInnerEffort(next as Effort)
    onEffortChange?.(next as Effort)
    setStatus(`Effort set to ${effortLabel[next as Effort]}`)
  }
  const setOpen = (o: boolean) => {
    setInnerOpen(o)
    onOpenChange?.(o)
  }

  const row = (m: PickerModel) => (
    <Menu.RadioItem key={m.id} value={m.id} className={s.item}>
      <ModelMark mark={markOf(m)} size={18} />
      <span className={s.itemText}>
        <span className={s.itemName}>{m.name}</span>
        <span className={s.itemNote}>{m.blurb}</span>
      </span>
      <Menu.ItemIndicator className={s.check}><Check size={16} aria-hidden /></Menu.ItemIndicator>
    </Menu.RadioItem>
  )

  return (
    <div className={`${s.root} ${className ?? ''}`}>
      <Menu.Root open={isOpen} onOpenChange={setOpen}>
        <Menu.Trigger asChild>
          <motion.button
            type="button"
            layout={!reduce}
            transition={transitions.spring}
            className={s.pill}
          >
            <Fade id={model.id}>
              <ModelMark mark={markOf(model)} />
              <span className={s.pillName}>{model.name}</span>
            </Fade>
            {current && <span className={s.pillEffort}><Fade id={current}>{effortLabel[current]}</Fade></span>}
            <span className={s.sr}>, change model</span>
            <ChevronDown size={14} aria-hidden className={s.chev} data-open={isOpen || undefined} />
          </motion.button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content className={s.menu} sideOffset={6} align="center" collisionPadding={8} aria-label="Choose a model">
            <Menu.RadioGroup value={id} onValueChange={choose} aria-label="Featured models">
              {feat.map(row)}
            </Menu.RadioGroup>
            <Menu.Separator className={s.sep} />
            {levels && current && (
              <Menu.Sub>
                <Menu.SubTrigger className={s.sub}>
                  <Gauge size={16} aria-hidden />
                  <span className={s.grow}>Effort</span>
                  <span className={s.subValue}>{effortLabel[current]}</span>
                  <ChevronRight size={14} aria-hidden />
                </Menu.SubTrigger>
                <Menu.Portal>
                  <Menu.SubContent className={s.menu} sideOffset={8} alignOffset={-6} collisionPadding={8}>
                    <Menu.RadioGroup value={current} onValueChange={chooseEffort} aria-label="Reasoning effort">
                      {levels.map((l) => (
                        <Menu.RadioItem key={l} value={l} className={s.item}>
                          <span className={s.itemText}><span className={s.itemName}>{effortLabel[l]}</span></span>
                          <Menu.ItemIndicator className={s.check}><Check size={16} aria-hidden /></Menu.ItemIndicator>
                        </Menu.RadioItem>
                      ))}
                    </Menu.RadioGroup>
                  </Menu.SubContent>
                </Menu.Portal>
              </Menu.Sub>
            )}
            {groups.length > 0 && (
              <Menu.Sub>
                <Menu.SubTrigger className={s.sub}>
                  <Layers size={16} aria-hidden />
                  <span className={s.grow}>More models</span>
                  <ChevronRight size={14} aria-hidden />
                </Menu.SubTrigger>
                <Menu.Portal>
                  <Menu.SubContent className={s.menu} sideOffset={8} alignOffset={-6} collisionPadding={8}>
                    <Menu.RadioGroup value={id} onValueChange={choose} aria-label="More models">
                      {groups.map((g) => (
                        <div key={g.p.id}>
                          <Menu.Label className={s.group}>{g.p.name}</Menu.Label>
                          {g.items.map(row)}
                        </div>
                      ))}
                    </Menu.RadioGroup>
                  </Menu.SubContent>
                </Menu.Portal>
              </Menu.Sub>
            )}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>

      {showSummary && (
        <section className={s.summary} aria-label="Selected model">
          <p className={s.desc}><Fade id={model.id}>{model.description}</Fade></p>
          <dl className={s.stats}>
            <div><dt>Context</dt><dd><Fade id={model.context}>{model.context}</Fade></dd></div>
            <div><dt>Input</dt><dd><Fade id={model.price.input}>{price(model.price.input)}</Fade></dd></div>
            <div><dt>Output</dt><dd><Fade id={model.price.output}>{price(model.price.output)}</Fade></dd></div>
            <div><dt>Effort</dt><dd><Fade id={current ?? 'none'}>{current ? effortLabel[current] : 'Not applicable'}</Fade></dd></div>
          </dl>
          <p className={s.foot}>Prices per million tokens. Non-Anthropic prices are sample values</p>
        </section>
      )}
      <p id={statusId} className={s.sr} role="status" aria-live="polite">{status}</p>
    </div>
  )
}
