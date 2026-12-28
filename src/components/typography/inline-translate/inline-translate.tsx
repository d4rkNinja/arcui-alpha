'use client'
import { AnimatePresence, motion } from 'motion/react'
import { CircleAlert, LoaderCircle } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { Switch } from '../../inputs/switch/switch'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { FEATHER_ART } from './inline-translate-art'
import styles from './inline-translate.module.css'

export type TranslateLanguage = 'en' | 'de' | 'fr' | 'es' | 'ja' | 'pt'

const names: Record<TranslateLanguage, string> = { en: 'English (UK)', de: 'German (Germany)', fr: 'French', es: 'Spanish', ja: 'Japanese', pt: 'Portuguese' }
const labels: Record<TranslateLanguage, string> = { en: 'English (UK)', de: 'Deutsch (DE)', fr: 'Français', es: 'Español', ja: '日本語', pt: 'Português' }

/** A shift note about a barn owl getting ready for release, in six languages. */
const sample: Partial<Record<TranslateLanguage, string>> = {
  es: '¡La lechuza pasó anoche su prueba de vuelo! La soltaremos el jueves al anochecer. ¿Puedes traer los guantes gruesos y revisar el cierre dos veces?',
  en: 'The barn owl passed its flight test last night! We will release it on Thursday at dusk. Can you bring the thick gloves and check the latch twice?',
  de: 'Die Schleiereule hat gestern Nacht ihren Flugtest bestanden! Wir lassen sie am Donnerstag in der Dämmerung frei. Kannst du die dicken Handschuhe mitbringen und den Riegel zweimal prüfen?',
  fr: 'La chouette effraie a réussi son test de vol cette nuit ! Nous la relâcherons jeudi au crépuscule. Peux-tu apporter les gants épais et vérifier deux fois le loquet ?',
  ja: 'メンフクロウが昨夜の飛行テストに合格しました！木曜日の夕暮れに放鳥します。厚手の手袋を持ってきて、掛け金を二回確認してもらえますか？',
  pt: 'A coruja-das-torres passou no teste de voo ontem à noite! Vamos soltá-la na quinta ao entardecer. Você pode trazer as luvas grossas e conferir o trinco duas vezes?',
}

const sentences = (text: string) => text.match(/[^.!?。！？]+[.!?。！？]+\s*|[^.!?。！？]+$/g) ?? [text]
const TOUR: TranslateLanguage[] = ['fr', 'ja', 'de', 'pt', 'en']
const ALL: TranslateLanguage[] = ['en', 'de', 'fr', 'es', 'ja', 'pt']

export type InlineTranslateProps = {
  /** The message in each language. The source language holds the original. */
  translations?: Partial<Record<TranslateLanguage, string>>
  /** Language the message was written in. */
  sourceLanguage?: TranslateLanguage
  /** Language on screen at first. Another language than the source translates on mount. */
  defaultValue?: TranslateLanguage
  /** Language the first translation goes to when auto play starts. */
  defaultTarget?: TranslateLanguage
  /** Who wrote the message. Pass null to hide the byline. */
  author?: { name: string; role?: string } | null
  /** Shown after the role in the byline. */
  timestamp?: string
  /** The translator credited in the status band. */
  model?: { name: string; mark?: ReactNode }
  /** Tours a few languages and stops on the first pointer or key press. Reduced motion translates once. */
  autoPlay?: boolean
  /** Makes every translation fail, to show the error state. */
  simulateFailure?: boolean
  /** Called when the reader picks a language or the original. */
  onValueChange?: (language: TranslateLanguage) => void
  /** Class on the root section. */
  className?: string
}

/** Animates its height to fit the content. */
function AutoHeight({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()
  const inner = useRef<HTMLDivElement>(null)
  const [h, setH] = useState<number | null>(null)
  useEffect(() => {
    const el = inner.current
    if (!el) return
    const ro = new ResizeObserver(() => setH(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <motion.div className={styles.fit} initial={false} animate={h === null ? undefined : { height: h }} transition={reduced ? transitions.instant : transitions.collapse}>
      <div ref={inner}>{children}</div>
    </motion.div>
  )
}

/** The owl feather used as the default translator mark. */
function Feather() {
  return (
    <svg className={styles.mark} width={16} height={16} viewBox="0 0 24 24" aria-hidden="true" focusable={false} fill="none" stroke={FEATHER_ART.tone} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={FEATHER_ART.vane} fill={FEATHER_ART.tone} fillOpacity="0.2" />
      {FEATHER_ART.lines.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

/**
 * A shift note with a language index beside it. Picking a language streams the translation into the note in place, sentence by
 * sentence over the dimmed original. The index lists the original first. A status band under the note says what is happening and offers
 * Retry when a translation fails. Simulated, nothing is sent.
 */
export function InlineTranslate({
  translations = sample,
  sourceLanguage = 'es',
  defaultValue = 'en',
  defaultTarget = 'de',
  author = { name: 'Inés Valdarra', role: 'Night shift lead' },
  timestamp = 'Tue 21:40',
  model = { name: 'Curlew 2 Mini' },
  autoPlay = true,
  simulateFailure = false,
  onValueChange,
  className,
}: InlineTranslateProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const root = useRef<HTMLElement>(null)
  const groupName = useId()
  const [shown, setShown] = useState<TranslateLanguage>(defaultValue)
  const [target, setTarget] = useState<TranslateLanguage | null>(autoPlay && defaultTarget !== defaultValue ? defaultTarget : null)
  const [pick, setPick] = useState<TranslateLanguage>(autoPlay ? defaultTarget : defaultValue)
  const [progress, setProgress] = useState(-6)
  const [failed, setFailed] = useState(false)
  const [swap, setSwap] = useState(0)
  const [auto, setAuto] = useState(autoPlay)
  const [visible, setVisible] = useState(true)
  const [tour, setTour] = useState(1)
  const cache = useRef(new Set<TranslateLanguage>([sourceLanguage, defaultValue]))

  const get = (l: TranslateLanguage) => translations[l] ?? ''

  const go = (lang: TranslateLanguage) => {
    setPick(lang)
    setFailed(false)
    if (cache.current.has(lang) || lang === sourceLanguage) {
      setTarget(null)
      setShown(lang)
      setSwap((n) => n + 1)
    } else {
      setProgress(-6)
      setTarget(lang)
    }
    onValueChange?.(lang)
  }

  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const text = target ? get(target) : ''
  const chunk = target === 'ja' ? 9 : 14
  useInterval(() => {
    if (!target) return
    if (reduced) {
      cache.current.add(target)
      setShown(target)
      setTarget(null)
      return
    }
    if (progress >= -3 && simulateFailure) {
      setTarget(null)
      setFailed(true)
      return
    }
    const next = progress + (progress < 0 ? 1 : chunk)
    if (next >= text.length) {
      cache.current.add(target)
      setShown(target)
      setTarget(null)
      setProgress(-6)
    } else setProgress(next)
  }, target && visible ? 90 : null)

  const idle = !target && !failed
  useEffect(() => {
    if (!auto || !idle || !visible || (reduced && tour > 0)) {
      later(() => undefined, 0)
      return
    }
    later(() => {
      const next = TOUR[tour % TOUR.length]
      setTour((n) => n + 1)
      go(next)
    }, 2200)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, idle, visible, tour, reduced])

  const stopAuto = () => setAuto(false)
  const showingOriginal = shown === sourceLanguage && !target

  const old = sentences(get(shown))
  let body: ReactNode
  if (target) {
    const next = sentences(text)
    let at = 0
    let startedCount = 0
    for (const s of next) {
      if (at < progress) startedCount++
      at += s.length
    }
    body = (
      <>
        <span>{progress > 0 ? text.slice(0, progress) : ''}</span>
        <span className={styles.dim}>{old.slice(startedCount).join('')}</span>
      </>
    )
  } else body = get(shown)

  const live = target ?? shown
  const checked = target ?? (failed ? pick : shown)
  let statusText = model.name
  let statusIcon: ReactNode = model.mark ?? <Feather />
  if (target) statusText = `Rendering into ${names[target]}`
  else if (failed) statusText = "Couldn't translate"
  else if (showingOriginal) statusText = 'Showing the text as written'
  else if (shown !== sourceLanguage) statusText = `Translated from ${names[sourceLanguage]} by ${model.name}`
  if (failed) statusIcon = <CircleAlert size={iconSize.md} className={styles.err} aria-hidden="true" />
  const order = [sourceLanguage, ...ALL.filter((l) => l !== sourceLanguage)]

  return (
    <section ref={root} className={cx(styles.root, className)} aria-label={author ? `Message from ${author.name}` : 'Message'} onPointerDownCapture={stopAuto} onKeyDownCapture={stopAuto} data-house="">
      <header className={styles.head}>
        {author && (
          <>
            <img className={styles.avatar} src={v2Avatar(author.name)} alt="" width={36} height={36} />
            <div className={styles.who}>
              <span className={styles.name}>{author.name}</span>
              <span className={styles.role}>{[author.role, timestamp].filter(Boolean).join(' · ')}</span>
            </div>
          </>
        )}
        <span className={styles.detected}>Written in <b>{names[sourceLanguage]}</b></span>
      </header>
      <div className={styles.layout}>
        <fieldset className={styles.index}>
          <legend className={styles.legend}>Read it in</legend>
          {order.map((l) => (
            <label key={l} className={styles.choice}>
              <input type="radio" name={groupName} className={styles.radio} checked={checked === l} onChange={() => go(l)} />
              <span className={styles.choiceName}>{l === sourceLanguage ? 'As written' : labels[l]}</span>
              {l === sourceLanguage && <span className={styles.choiceNote}>{labels[l]}</span>}
            </label>
          ))}
        </fieldset>
        <AutoHeight>
          <motion.p key={swap} className={styles.text} lang={live} aria-busy={Boolean(target)} initial={swap && !reduced ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: duration.standard, ease: easing.standard }}>
            {body}
          </motion.p>
        </AutoHeight>
      </div>
      <div className={styles.status} role="status">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={statusText} className={styles.statusInner} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: duration.fast, ease: easing.standard }}>
            {statusIcon}
            <span>{statusText}</span>
          </motion.span>
        </AnimatePresence>
        {failed && (
          <button type="button" className={styles.retry} onClick={() => go(pick)}>
            <LoaderCircle size={iconSize.sm} aria-hidden="true" className={styles.dots} />
            Retry
          </button>
        )}
      </div>
    </section>
  )
}

/** The reference state: the shift note as it arrives, already translated. Picking a language in the index streams it into the note; the switch makes every translation fail. */
export function InlineTranslateDemo() {
  const [fail, setFail] = useState(false)
  return (
    <div className={styles.demo} data-house="">
      <InlineTranslate autoPlay={false} simulateFailure={fail} />
      <div className={styles.demoFoot}>
        <span className={styles.demoNote}>Sample note. Translations are simulated, nothing is sent.</span>
        <label className={styles.demoSwitch}><Switch checked={fail} onCheckedChange={setFail} aria-label="Force an error" />Force an error</label>
      </div>
    </div>
  )
}
