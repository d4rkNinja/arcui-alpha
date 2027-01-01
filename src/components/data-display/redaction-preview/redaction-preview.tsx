'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, AtSign, Check, CreditCard, Phone, RotateCcw, Send, Shield, Sparkles, Square, User, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { morphFade } from '../../../design-system/motion/motion-tokens'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import { Switch } from '../../inputs/switch/switch'
import styles from './redaction-preview.module.css'

export type PiiType = 'name' | 'email' | 'phone' | 'card'
/** A span of personal data. `end` is exclusive. */
export interface PiiMatch {
  type: PiiType
  start: number
  end: number
}
/** A redacted span with its value and the placeholder that replaced it. */
export interface PiiEntity extends PiiMatch {
  value: string
  token: string
}
export type PiiRedactionPhase = 'idle' | 'scanning' | 'redacted' | 'sending' | 'thinking' | 'streaming' | 'restoring' | 'done' | 'error'

export const piiSampleMessage =
  "Hi, I'm Nina Alvarez. I was charged twice for my March invoice. Please refund the second charge on card 4242 4242 4242 4242. Write to me at nina.alvarez@fernhill.example or call +1 415 555 0132."
const SAMPLE_REPLY =
  'Thanks, [NAME_1]. I can see two charges for your March invoice on [CARD_1]. The second is a duplicate, so I have started a refund. A confirmation will go to [EMAIL_1], and we will call [PHONE_1] if we need anything else.'
const GENERIC_REPLY = 'Thanks for writing in. We have your message and will reply shortly.'

const luhn = (digits: string) => {
  let sum = 0
  let double = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i])
    if (double) {
      d *= 2
      if (d > 9) d -= 9
    }
    sum += d
    double = !double
  }
  return sum % 10 === 0
}

/** Finds emails, cards (13 to 19 digits that pass Luhn), phone numbers (7 to 15 digits) and names. Safe on the server. */
export function detectPii(text: string, options: { names?: string[] } = {}): PiiMatch[] {
  const found: PiiMatch[] = []
  const free = (start: number, end: number) => !found.some((m) => start < m.end && end > m.start)
  const add = (type: PiiType, start: number, end: number) => {
    if (free(start, end)) found.push({ type, start, end })
  }
  for (const m of text.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) add('email', m.index, m.index + m[0].length)
  for (const m of text.matchAll(/\b(?:\d[ -]?){12,18}\d\b/g)) {
    const digits = m[0].replace(/\D/g, '')
    if (digits.length >= 13 && digits.length <= 19 && luhn(digits)) add('card', m.index, m.index + m[0].length)
  }
  for (const m of text.matchAll(/\+?\d[\d ().-]{5,}\d/g)) {
    const digits = m[0].replace(/\D/g, '')
    if (digits.length >= 7 && digits.length <= 15) add('phone', m.index, m.index + m[0].length)
  }
  for (const name of options.names ?? []) {
    if (!name.trim()) continue
    const lower = text.toLowerCase()
    const needle = name.toLowerCase()
    let at = lower.indexOf(needle)
    while (at >= 0) {
      add('name', at, at + name.length)
      at = lower.indexOf(needle, at + name.length)
    }
  }
  for (const m of text.matchAll(/\b(?:I'm|I am|this is|my name is)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/g)) {
    const name = m[1] ?? ''
    add('name', m.index + m[0].length - name.length, m.index + m[0].length)
  }
  return found.sort((a, b) => a.start - b.start)
}

/** Swaps each span for a numbered placeholder. A repeated value gets the same token. Overlapping spans after the first are skipped. */
export function redactPii(text: string, matches: PiiMatch[]): { prompt: string; entities: PiiEntity[] } {
  const sorted = [...matches].sort((a, b) => a.start - b.start)
  const entities: PiiEntity[] = []
  const tokens = new Map<string, string>()
  const counts: Record<PiiType, number> = { name: 0, email: 0, phone: 0, card: 0 }
  let prompt = ''
  let cursor = 0
  for (const m of sorted) {
    if (m.start < cursor || m.end > text.length) continue
    const value = text.slice(m.start, m.end)
    const key = `${m.type}:${value.toLowerCase()}`
    let token = tokens.get(key)
    if (!token) {
      counts[m.type] += 1
      token = `[${m.type.toUpperCase()}_${counts[m.type]}]`
      tokens.set(key, token)
    }
    prompt += text.slice(cursor, m.start) + token
    cursor = m.end
    entities.push({ ...m, value, token })
  }
  return { prompt: prompt + text.slice(cursor), entities }
}

/** Puts the original values back into a reply and leaves unknown tokens as they are. */
export function restorePii(reply: string, entities: PiiEntity[]): string {
  const map = new Map(entities.map((e) => [e.token, e.value]))
  return reply.replace(/\[(?:NAME|EMAIL|PHONE|CARD)_\d+\]/g, (token) => map.get(token) ?? token)
}

/** Older helper: redacts emails, cards and phone numbers and lists what was found. */
export function redact(text: string) {
  const { prompt, entities } = redactPii(text, detectPii(text))
  return { text: prompt, found: entities.map((e) => ({ token: e.token, value: e.value, kind: e.type.toUpperCase() })) }
}

const typeMeta: { type: PiiType; label: string; icon: LucideIcon }[] = [
  { type: 'name', label: 'Name', icon: User },
  { type: 'email', label: 'Email', icon: AtSign },
  { type: 'phone', label: 'Phone', icon: Phone },
  { type: 'card', label: 'Card', icon: CreditCard },
]
const TOKEN = /(\[(?:NAME|EMAIL|PHONE|CARD)_\d+\])/
const typeOfToken = (token: string): PiiType => token.slice(1, token.indexOf('_')).toLowerCase() as PiiType

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(id)
        reject(new DOMException('Aborted', 'AbortError'))
      },
      { once: true },
    )
  })
}

/** Where the message is on its way: with the person, in the filter or at the model. */
const stopOf: Record<PiiRedactionPhase, number> = { idle: 0, scanning: 1, redacted: 1, sending: 2, thinking: 2, streaming: 2, restoring: 1, done: 0, error: 1 }

function Track({ phase, model, reduced }: { phase: PiiRedactionPhase; model: ReactNode; reduced: boolean }) {
  const stop = stopOf[phase]
  return (
    <div className={styles.track} aria-hidden="true">
      <span className={styles.rail}>
        <motion.span className={styles.carrier} initial={false} animate={{ x: `${stop * 50}%` }} transition={reduced ? { duration: 0 } : transitions.layout}>
          <span className={styles.packet} />
        </motion.span>
      </span>
      {['You', 'Filter', model].map((name, i) => <span key={i} className={styles.stop} data-on={stop === i || undefined}>{name}</span>)}
    </div>
  )
}

export interface RedactionPreviewProps {
  /** The message to check. The sample is a double charge support request. */
  defaultMessage?: string
  /** Same as defaultMessage, kept for older call sites. */
  initial?: string
  /** Lets people edit the message before a scan. Cmd or Ctrl plus Enter scans from the field. */
  editable?: boolean
  /** Names the built in detector always flags, on top of introductions like "this is". */
  names?: string[]
  /** Replaces the built in detector, for example with your DLP service. The end of a span is exclusive. */
  detect?: (text: string, signal: AbortSignal) => PiiMatch[] | Promise<PiiMatch[]>
  /** Sends the redacted prompt to your model and resolves with its reply, placeholders included. Without it the reply is simulated. */
  send?: (prompt: string, signal: AbortSignal) => Promise<string>
  /** The model the safe prompt goes to. */
  model?: { name: string; mark?: ReactNode }
  /** Plays scan, send and restore on a loop while on screen. Stops for good when someone interacts. Off with reduced motion. */
  autoPlay?: boolean
  /** Shows the original message instead of the safe prompt. Pair with onShowOriginalChange. */
  showOriginal?: boolean
  /** Initial Show original state when uncontrolled. */
  defaultShowOriginal?: boolean
  /** Called when the Show original switch changes. */
  onShowOriginalChange?: (show: boolean) => void
  /** Called once the message is redacted, with the safe prompt and every entity. */
  onRedact?: (result: { prompt: string; entities: PiiEntity[] }) => void
  /** Called when the reply is restored, with the raw reply and the text the person sees. */
  onReply?: (reply: { raw: string; restored: string }) => void
  /** Called on every phase change. */
  onPhaseChange?: (phase: PiiRedactionPhase) => void
  /** Class on the root card. */
  className?: string
}

function Parts({ text, entities, restored }: { text: string; entities: PiiEntity[]; restored: boolean }) {
  return (
    <>
      {text.split(TOKEN).map((part, i) => {
        if (!TOKEN.test(part)) return <span key={i}>{part}</span>
        const entity = entities.find((e) => e.token === part)
        const type = entity?.type ?? typeOfToken(part)
        if (restored && entity) return <mark key={i} className={styles.value} data-type={type}>{entity.value}</mark>
        return <span key={i} className={styles.token} data-type={type}>{part}</span>
      })}
    </>
  )
}

/**
 * A redaction gate that strips personal data from a customer message before a prompt reaches the language model. Each name, email, phone
 * number and card is marked and swapped for a placeholder, the safe prompt travels to the model, and the reply comes back with the
 * original values put back. Detection is pattern based, not a compliance guarantee. The reply is simulated without `send`.
 */
export function RedactionPreview({
  defaultMessage,
  initial,
  editable = true,
  names = ['Nina Alvarez'],
  detect,
  send,
  model = { name: 'Assistant' },
  autoPlay = true,
  showOriginal,
  defaultShowOriginal = false,
  onShowOriginalChange,
  onRedact,
  onReply,
  onPhaseChange,
  className,
}: RedactionPreviewProps) {
  const reduced = useReducedMotion()
  const startMessage = defaultMessage ?? initial ?? piiSampleMessage
  const preset = autoPlay && !detect && !send && startMessage === piiSampleMessage && !reduced
  const [message, setMessage] = useState(startMessage)
  const sample = useRef(redactPii(piiSampleMessage, detectPii(piiSampleMessage, { names: ['Nina Alvarez'] })))
  const [phase, setPhase] = useState<PiiRedactionPhase>(preset ? 'done' : 'idle')
  const [entities, setEntities] = useState<PiiEntity[]>(preset ? sample.current.entities : [])
  const [prompt, setPrompt] = useState(preset ? sample.current.prompt : '')
  const [scanned, setScanned] = useState(preset ? sample.current.entities.length : 0)
  const [replyRaw, setReplyRaw] = useState(preset ? SAMPLE_REPLY : '')
  const [replyFull, setReplyFull] = useState(preset ? SAMPLE_REPLY : '')
  const [restored, setRestored] = useState(preset)
  const [error, setError] = useState('')
  const [innerShow, setInnerShow] = useState(defaultShowOriginal)
  const [auto, setAuto] = useState(autoPlay && !reduced)
  const [onScreen, setOnScreen] = useState(true)
  const show = showOriginal ?? innerShow
  const control = useRef<AbortController | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const phaseCallback = useRef(onPhaseChange)
  const loop = useTimeout()
  const simulated = !send

  useEffect(() => {
    phaseCallback.current = onPhaseChange
  })
  useEffect(() => () => control.current?.abort(), [])
  useEffect(() => {
    phaseCallback.current?.(phase)
  }, [phase])

  useEffect(() => {
    const node = root.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const seen = new IntersectionObserver(([entry]) => setOnScreen(entry?.isIntersecting ?? true), { threshold: 0.25 })
    seen.observe(node)
    return () => seen.disconnect()
  }, [])

  const sendFlow = useCallback(
    async (safe: string, found: PiiEntity[], ac: AbortController) => {
      const { signal } = ac
      try {
        setReplyRaw('')
        setReplyFull('')
        setRestored(false)
        setError('')
        setPhase('sending')
        await wait(960, signal)
        setPhase('thinking')
        let raw: string
        if (send) raw = await send(safe, signal)
        else {
          await wait(800, signal)
          raw = found.some((e) => e.type === 'name') ? SAMPLE_REPLY.replace(/\[(NAME|EMAIL|PHONE|CARD)_\d+\]/g, (t) => (found.some((e) => e.token === t) ? t : 'you')) : GENERIC_REPLY
        }
        setReplyFull(raw)
        setPhase('streaming')
        const words = raw.split(/(\s+)/)
        let shown = ''
        for (let i = 0; i < words.length; i += 5) {
          shown += words.slice(i, i + 5).join('')
          setReplyRaw(shown)
          await wait(70, signal)
        }
        setReplyRaw(raw)
        await wait(480, signal)
        setPhase('restoring')
        await wait(160, signal)
        setRestored(true)
        await wait(260, signal)
        setPhase('done')
        onReply?.({ raw, restored: restorePii(raw, found) })
      } catch (err) {
        if (signal.aborted) return
        setError(err instanceof Error ? err.message : 'The request failed')
        setPhase('error')
      }
    },
    [onReply, send],
  )

  const scan = useCallback(
    async (chain: boolean) => {
      control.current?.abort()
      const ac = new AbortController()
      control.current = ac
      const { signal } = ac
      try {
        setPhase('scanning')
        setScanned(0)
        setEntities([])
        setPrompt('')
        setReplyRaw('')
        setReplyFull('')
        setRestored(false)
        setError('')
        const matches = await Promise.resolve(detect ? detect(message, signal) : detectPii(message, { names }))
        const result = redactPii(message, matches)
        setEntities(result.entities)
        setPrompt(result.prompt)
        for (let i = 1; i <= result.entities.length; i++) {
          await wait(reduced ? 0 : 120, signal)
          setScanned(i)
        }
        await wait(reduced ? 0 : 220, signal)
        setPhase('redacted')
        onRedact?.(result)
        if (chain) {
          await wait(900, signal)
          await sendFlow(result.prompt, result.entities, ac)
        }
      } catch (err) {
        if (signal.aborted) return
        setError(err instanceof Error ? err.message : 'The scan failed')
        setPhase('error')
      }
    },
    [detect, message, names, onRedact, reduced, sendFlow],
  )

  const stop = () => {
    control.current?.abort()
    if (phase === 'scanning') {
      setPhase('idle')
      setScanned(0)
      setEntities([])
    } else {
      setPhase('redacted')
      setReplyRaw('')
      setReplyFull('')
      setRestored(false)
    }
  }
  const reset = () => {
    control.current?.abort()
    setPhase('idle')
    setScanned(0)
    setEntities([])
    setPrompt('')
    setReplyRaw('')
    setReplyFull('')
    setRestored(false)
    setError('')
    requestAnimationFrame(() => field.current?.focus())
  }
  const primary = () => {
    if (phase === 'idle') void scan(false)
    else if (phase === 'redacted') {
      const ac = new AbortController()
      control.current = ac
      void sendFlow(prompt, entities, ac)
    } else if (phase === 'done') void scan(true)
    else if (phase === 'error') {
      if (entities.length || prompt) {
        const ac = new AbortController()
        control.current = ac
        void sendFlow(prompt, entities, ac)
      } else void scan(false)
    } else stop()
  }

  // The loop: replay the conversation while on screen, until someone touches the card.
  const replay = useRef(scan)
  useEffect(() => {
    replay.current = scan
  })
  useEffect(() => {
    if (!auto || !onScreen) return
    if (phase === 'done') loop(() => void replay.current(true), 4200)
    else if (phase === 'idle') loop(() => void replay.current(true), 900)
  }, [auto, onScreen, phase, loop])

  const busy = phase === 'scanning' || phase === 'sending' || phase === 'thinking' || phase === 'streaming' || phase === 'restoring'
  const hasSafe = prompt !== '' && phase !== 'idle' && phase !== 'scanning'
  const safeVisible = hasSafe && !show
  const label = phase === 'idle' ? 'Check message' : busy ? 'Stop' : phase === 'redacted' ? 'Send safely' : phase === 'done' ? 'Run again' : 'Retry'
  const PrimaryIcon: LucideIcon = busy ? Square : phase === 'redacted' ? Send : phase === 'done' || phase === 'error' ? RotateCcw : Shield
  const statusText: Record<PiiRedactionPhase, string> = {
    idle: 'Waiting to check the message',
    scanning: 'Looking for personal details',
    redacted: `${entities.length} ${entities.length === 1 ? 'detail' : 'details'} replaced`,
    sending: 'Sending the prompt without personal details',
    thinking: `${model.name} is reading`,
    streaming: 'Reply arriving',
    restoring: 'Putting the original details back',
    done: 'Reply ready with details restored',
    error: error || 'The run stopped with an error',
  }
  const shownEntities = entities.filter((e, i) => i < scanned && entities.findIndex((x) => x.token === e.token) === i)
  const repeats = (token: string) => entities.filter((e) => e.token === token).length
  const marks: { entity: PiiEntity; index: number }[] = entities.map((entity, index) => ({ entity, index }))
  const originalSegments: ReactNode[] = []
  {
    let cursor = 0
    marks.forEach(({ entity, index }) => {
      originalSegments.push(<span key={`t${index}`}>{message.slice(cursor, entity.start)}</span>)
      const on = index < scanned
      originalSegments.push(
        <mark key={`m${index}`} className={styles.mark} data-type={entity.type} data-on={on || undefined} aria-label={on && phase !== 'scanning' ? `${typeMeta.find((m) => m.type === entity.type)?.label}, redacted as ${entity.token.slice(1, -1)}` : undefined}>
          {message.slice(entity.start, entity.end)}
        </mark>,
      )
      cursor = entity.end
    })
    originalSegments.push(<span key="tail">{message.slice(cursor)}</span>)
  }
  const fade = { duration: reduced ? duration.instant : duration.standard, ease: easing.standard }
  const touch = () => setAuto(false)

  return (
    <div ref={root} className={[styles.card, className].filter(Boolean).join(' ')} data-house="" onPointerDownCapture={touch} onKeyDownCapture={touch} onFocusCapture={touch}>
      <div className={styles.head}>
        <h3 className={styles.heading}>{safeVisible ? 'Safe prompt' : 'Your message'}</h3>
        <span className={styles.original}>
          <Switch
            label="Show original"
            checked={show}
            disabled={!hasSafe}
            onCheckedChange={(next) => {
              setInnerShow(next)
              onShowOriginalChange?.(next)
            }}
          />
        </span>
      </div>

        <div className={styles.message}>
        <div className={styles.layer} data-visible={!safeVisible || undefined} aria-hidden={safeVisible || undefined} inert={safeVisible || undefined}>
          <div className={styles.text} data-hidden={(phase === 'idle' && editable) || undefined} aria-hidden={(phase === 'idle' && editable) || undefined}>
            {originalSegments}
          </div>
          {/* The field wraps plain text, the highlighted copy wraps padded marks. This mirror sizes the box for the field, so no line is cut off. */}
          {phase === 'idle' && editable && <div className={styles.mirror} aria-hidden="true">{message + ' '}</div>}
          {phase === 'idle' && editable && (
            <textarea
              ref={field}
              className={styles.edit}
              aria-label="Customer message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault()
                  void scan(false)
                }
              }}
            />
          )}
        </div>
        <div className={styles.layer} data-visible={safeVisible || undefined} aria-hidden={!safeVisible || undefined} inert={!safeVisible || undefined}>
          <div className={styles.text}>
            <Parts text={prompt} entities={entities} restored={false} />
          </div>
        </div>
        </div>

      <AnimatePresence initial={false}>
        {shownEntities.length > 0 && (
          <motion.ul key="list" className={styles.found} aria-label="Details replaced by placeholders" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
            {shownEntities.map((e) => {
              const meta = typeMeta.find((m) => m.type === e.type)
              const Icon = meta?.icon ?? User
              const times = repeats(e.token)
              return (
                <motion.li key={e.token} data-type={e.type} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={fade}>
                  <Icon size={iconSize.md} aria-hidden="true" />
                  <span>{meta?.label}{times > 1 && <span className={styles.times}> ×{times}</span>}</span>
                  <span className={styles.code}>{e.token}</span>
                </motion.li>
              )
            })}
          </motion.ul>
        )}
      </AnimatePresence>

      <Track phase={phase} model={model.name} reduced={reduced} />

      <div className={styles.answer} data-empty={replyRaw === '' || undefined}>
        <div className={styles.who}>
          {model.mark ?? <Sparkles size={iconSize.md} className={styles.mark16} aria-hidden="true" />}
          <span>{model.name}</span>
          <AnimatePresence initial={false}>
            {phase === 'done' && (
              <motion.span key="restored" className={styles.restored} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
                <Check size={iconSize.sm} aria-hidden="true" />
                Details restored
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <div className={styles.reply}>
        {replyRaw === '' && <span className={styles.placeholder}>The reply appears here</span>}
        {replyFull && (
          <div className={styles.sizer} aria-hidden="true">
            <Parts text={replyFull} entities={entities} restored />
          </div>
        )}
        {replyRaw !== '' && (
          <div className={styles.replyLayer} data-visible={!restored || undefined} aria-hidden={restored || undefined}>
            <Parts text={replyRaw} entities={entities} restored={false} />
          </div>
        )}
        {replyRaw !== '' && (
          <div className={styles.replyLayer} data-visible={restored || undefined} aria-hidden={!restored || undefined}>
            <Parts text={replyRaw} entities={entities} restored />
          </div>
        )}
      </div>
      </div>

      <div className={styles.foot}>
        <span className={styles.status}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={phase} className={styles.statusInner} data-phase={phase} {...morphFade(reduced)}>
              {phase === 'error' ? <AlertCircle size={iconSize.sm} aria-hidden="true" /> : busy ? <span className={styles.spin} aria-hidden="true" /> : phase === 'idle' ? <Shield size={iconSize.sm} aria-hidden="true" /> : <Check size={iconSize.sm} aria-hidden="true" />}
              <span>{statusText[phase]}{simulated && phase === 'done' ? ' (sample run)' : ''}</span>
            </motion.span>
          </AnimatePresence>
        </span>
        <div className={styles.buttons}>
          {phase !== 'idle' && <Button variant="ghost" onClick={reset}>Reset</Button>}
          <Button variant={phase === 'done' || busy ? 'secondary' : 'primary'} onClick={primary} disabled={phase === 'idle' && !message.trim()}>
            <PrimaryIcon size={iconSize.sm} aria-hidden="true" />
            {label}
          </Button>
        </div>
      </div>
      <span className={styles.srOnly} role="status" aria-live="polite">
        {statusText[phase]}
        {phase === 'done' && simulated ? '. Sample run, nothing was sent' : ''}
      </span>
    </div>
  )
}

export { RedactionPreviewDemo } from './redaction-preview-demo'
