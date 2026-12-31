'use client'
/* Simulated test replies for the model picker: nothing is sent anywhere, and every number follows from the model, the effort and the reply length. */
import { AnimatePresence, motion } from 'motion/react'
import { RotateCcw, Square } from 'lucide-react'
import { useRef, useState } from 'react'
import { iconSize } from '../../design-system/tokens/tokens'
import { collapse, transitions } from '../../design-system/motion/presets'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { Button } from '../../components/actions/button/button'
import type { Effort, PickerModel } from './model-picker'
import s from './model-picker.module.css'

const question = 'Why did last night\u2019s invoice export stop halfway?'
const answers = {
  short: 'The export hit the 10 minute job limit after 4,120 of 9,800 invoices. Split it by month and run it again.',
  medium: 'The export hit the 10 minute job limit after 4,120 of 9,800 invoices. The job fetches each PDF one at a time, so it slows down as attachments grow. Split the run by month, or fetch files in batches of 20.',
  long: 'The export hit the 10 minute job limit after 4,120 of 9,800 invoices. Two things add up. The job fetches each PDF one at a time, and March invoices carry scanned receipts that are about six times larger than usual. Split the run by month, or fetch files in batches of 20 and save a checkpoint after each batch so a retry starts where it stopped.',
}
/** Words per simulated second, and seconds before the first word at the lowest effort. */
const pace: Record<string, { rate: number; wait: number }> = {
  'atlas-large': { rate: 38, wait: 0.9 },
  'atlas-medium': { rate: 62, wait: 0.5 },
  'atlas-mini': { rate: 110, wait: 0.2 },
  'meridian-code': { rate: 45, wait: 0.7 },
  'meridian-flash': { rate: 140, wait: 0.15 },
  'northwind-long': { rate: 34, wait: 1.1 },
  'northwind-voice': { rate: 70, wait: 0.4 },
}
const thought: Record<Effort, { tokens: number; seconds: number }> = {
  low: { tokens: 120, seconds: 0.3 },
  medium: { tokens: 400, seconds: 1.2 },
  high: { tokens: 1100, seconds: 3.1 },
  xhigh: { tokens: 2400, seconds: 6.4 },
  max: { tokens: 4800, seconds: 11.8 },
}
const INPUT_TOKENS = 1850
const TICK_MS = 45
/** Ticks before the first word appears, per simulated second of waiting, capped so a slow model never stalls the demo. */
const waitTicks = (seconds: number) => Math.min(24, Math.max(4, Math.round(seconds * 6)))

interface Trial {
  id: number
  model: string
  effort?: Effort
  words: string[]
  shown: number
  wait: number
  state: 'running' | 'done' | 'stopped'
  first: number
  rate: number
  thinking: number
  price: PickerModel['price']
}

const secondsOf = (t: Trial) => t.first + t.shown / t.rate
const costOf = (t: Trial) => (INPUT_TOKENS * t.price.input + (t.thinking + Math.round(t.shown * 1.35)) * t.price.output) / 1_000_000
const money = (n: number) => `$${n < 0.01 ? n.toFixed(4) : n.toFixed(3)}`

export function ModelTry({ model, effort, effortText }: { model: PickerModel; effort?: Effort; effortText: (e: Effort) => string }) {
  const reduced = useReducedMotion()
  const [trials, setTrials] = useState<Trial[]>([])
  const [shownId, setShownId] = useState<number>()
  const [announce, setAnnounce] = useState('')
  const serial = useRef(0)
  const main = useRef<HTMLButtonElement>(null)
  const running = trials.find((t) => t.state === 'running')
  const open = trials.find((t) => t.id === shownId) ?? trials[0]
  const label = (t: Trial) => `${t.model}${t.effort ? `, ${effortText(t.effort).toLowerCase()}` : ''}`

  useInterval(() => {
    setTrials((list) => list.map((t) => {
      if (t.state !== 'running') return t
      if (t.wait > 0) return { ...t, wait: t.wait - 1 }
      const shown = Math.min(t.words.length, t.shown + Math.max(1, Math.round(t.rate / 24)))
      return { ...t, shown, state: shown === t.words.length ? 'done' : 'running' }
    }))
  }, running ? TICK_MS : null)

  // Announced once per finished reply; reading the stream word by word would be noise.
  const [spoken, setSpoken] = useState(0)
  if (open?.state === 'done' && spoken !== open.id) {
    setSpoken(open.id)
    setAnnounce(`Reply from ${label(open)} finished in ${secondsOf(open).toFixed(1)} seconds, ${money(costOf(open))}.`)
  }

  const send = () => {
    const depth = !effort ? 'short' : effort === 'low' ? 'short' : effort === 'medium' ? 'medium' : 'long'
    const speed = pace[model.id] ?? { rate: 60, wait: 0.5 }
    const think = effort ? thought[effort] : { tokens: 0, seconds: 0 }
    const id = ++serial.current
    const trial: Trial = { id, model: model.name, effort, words: answers[depth].split(' '), shown: 0, wait: waitTicks(speed.wait + think.seconds), state: 'running', first: speed.wait + think.seconds, rate: speed.rate, thinking: think.tokens, price: model.price }
    // The newest three stay, so two models can be compared without the list growing forever.
    setTrials((list) => [trial, ...list.filter((t) => t.state !== 'running')].slice(0, 3))
    setShownId(id)
    setAnnounce(`Asking ${label(trial)}. The reply is simulated.`)
  }
  const stop = () => {
    setTrials((list) => list.map((t) => (t.state === 'running' ? { ...t, state: 'stopped' } : t)))
    setAnnounce('Reply stopped.')
    main.current?.focus()
  }
  const reset = () => {
    setTrials([])
    setShownId(undefined)
    setAnnounce('Test replies cleared.')
    main.current?.focus()
  }
  const grow = { ...collapse, transition: reduced ? transitions.instant : collapse.transition }
  const asked = open && open.model === model.name && open.effort === effort

  return (
    <section className={s.try} aria-label="Test reply">
      <p className={s.question}>{question}</p>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="reply" className={s.clip} {...grow}>
            <p className={s.reply} data-state={open.state} data-reserve={open.words.join(' ')} aria-busy={open.state === 'running'}>
              <span>{open.shown === 0 ? <span className={s.waiting}>{open.state === 'stopped' ? 'Stopped before the first word.' : open.effort ? 'Thinking' : 'Waiting for the first word'}</span> : open.words.slice(0, open.shown).join(' ')}
              {open.state === 'running' && <span className={s.caret} aria-hidden="true" />}</span>
            </p>
          </motion.div>
        )}
      </AnimatePresence>
      <div className={s.tryActions}>
        <Button ref={main} type="button" variant={running || asked ? 'secondary' : 'primary'} onClick={running ? stop : send}>
          {running ? <><Square size={iconSize.xs} fill="currentColor" aria-hidden />Stop</> : asked ? <><RotateCcw size={iconSize.sm} aria-hidden />Ask again</> : `Ask ${model.name}`}
        </Button>
        {trials.length > 0 && !running && <Button type="button" variant="ghost" onClick={reset}>Clear</Button>}
      </div>
      <AnimatePresence initial={false}>
        {trials.length > 0 && (
          <motion.div key="runs" className={s.clip} {...grow}>
            <ul className={s.runs} aria-label="Test replies, newest first">
              <GlideHighlight hover="li" className={s.highlight} />
              <AnimatePresence initial={false} mode="popLayout">
                {trials.map((t) => (
                  <motion.li key={t.id} layout={reduced ? false : 'position'} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.layout}>
                    {/* reuse-ok: the whole row chooses which reply is shown */}
                    <button type="button" className={s.runRow} aria-pressed={open?.id === t.id} onClick={() => setShownId(t.id)}>
                      <span className={s.runName}>{label(t)}</span>
                      <span className={s.runFact}>{t.state === 'running' ? 'Replying' : t.state === 'stopped' ? 'Stopped' : `${secondsOf(t).toFixed(1)} s`}</span>
                      <span className={s.runFact}>{money(costOf(t))}</span>
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
      <p className={s.note}>Simulated replies from sample prices. Nothing is sent to a model.</p>
      <p className={s.sr} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}
