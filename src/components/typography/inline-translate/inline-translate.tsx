'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Asterisk, ChevronDown, CircleAlert, Languages, LoaderCircle } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { duration } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import styles from './inline-translate.module.css'

export type TranslateLanguage = 'en' | 'de' | 'fr' | 'es' | 'ja' | 'pt'

const names: Record<TranslateLanguage, string> = { en: 'English', de: 'German', fr: 'French', es: 'Spanish', ja: 'Japanese', pt: 'Portuguese' }
const labels: Record<TranslateLanguage, string> = { en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', ja: '日本語', pt: 'Português' }

const sample: Partial<Record<TranslateLanguage, string>> = {
  fr: 'Le mode hors ligne est prêt ! La synchronisation prend désormais trois secondes. Pouvez-vous vérifier les traductions avant jeudi ?',
  en: 'Offline mode is ready! Sync now takes three seconds. Can you check the translations before Thursday?',
  de: 'Der Offline-Modus ist bereit! Die Synchronisierung dauert jetzt drei Sekunden. Kannst du die Übersetzungen vor Donnerstag prüfen?',
  es: '¡El modo sin conexión está listo! La sincronización ahora tarda tres segundos. ¿Puedes revisar las traducciones antes del jueves?',
  ja: 'オフラインモードの準備ができました！同期は今では3秒で終わります。木曜日までに翻訳を確認していただけますか？',
  pt: 'O modo offline está pronto! A sincronização agora leva três segundos. Você pode conferir as traduções antes de quinta-feira?',
}

const sentences = (text: string) => text.match(/[^.!?。！？]+[.!?。！？]+\s*|[^.!?。！？]+$/g) ?? [text]
const TOUR: TranslateLanguage[] = ['de', 'ja', 'pt', 'fr', 'en']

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
  /** The model credited in the status line. */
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
    <motion.div className={styles.fit} initial={false} animate={h === null ? undefined : { height: h }} transition={reduced ? { duration: 0 } : transitions.collapse}>
      <div ref={inner}>{children}</div>
    </motion.div>
  )
}

/** A message card where picking a language streams the translation in place, sentence by sentence over the dimmed original. Simulated, nothing is sent. */
export function InlineTranslate({
  translations = sample,
  sourceLanguage = 'fr',
  defaultValue = 'en',
  defaultTarget = 'de',
  author = { name: 'Chloé Nguyen', role: 'Mobile lead' },
  timestamp = 'Oct 27, 09:14',
  model = { name: 'Claude Haiku 5.5' },
  autoPlay = true,
  simulateFailure = false,
  onValueChange,
  className,
}: InlineTranslateProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const root = useRef<HTMLElement>(null)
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
  let statusText = model.name
  let statusIcon: ReactNode = model.mark ?? <Asterisk size={16} className={styles.mark} aria-hidden="true" />
  if (target) statusText = `Translating to ${names[target]}`
  else if (failed) statusText = "Couldn't translate"
  else if (showingOriginal) statusText = 'Showing original'
  else if (shown !== sourceLanguage) statusText = `Translated from ${names[sourceLanguage]}`
  if (failed) statusIcon = <CircleAlert size={16} className={styles.err} aria-hidden="true" />

  return (
    <section ref={root} className={cx(styles.root, className)} aria-label={author ? `Message from ${author.name}` : 'Message'} onPointerDownCapture={stopAuto} onKeyDownCapture={stopAuto}>
      <header className={styles.byline}>
        {author && (
          <>
            <img className={styles.avatar} src={v2Avatar(author.name)} alt="" width={36} height={36} />
            <div className={styles.who}>
              <span className={styles.name}>{author.name}</span>
              <span className={styles.role}>{[author.role, timestamp].filter(Boolean).join(' · ')}</span>
            </div>
          </>
        )}
        <span className={styles.detected}>Detected <b>{names[sourceLanguage]}</b></span>
      </header>
      <AutoHeight>
        <motion.p key={swap} className={styles.text} lang={live} aria-busy={Boolean(target)} initial={swap && !reduced ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: duration.standard }}>
          {body}
        </motion.p>
      </AutoHeight>
      <div className={styles.controls}>
        <label className={styles.select}>
          <Languages size={16} aria-hidden="true" />
          <span className={styles.sr}>Translate to</span>
          <select value={pick} onChange={(e) => go(e.target.value as TranslateLanguage)}>
            {(Object.keys(labels) as TranslateLanguage[]).filter((l) => l !== sourceLanguage).map((l) => <option key={l} value={l}>{labels[l]}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden="true" className={styles.caret} />
        </label>
        <button type="button" className={styles.original} aria-pressed={showingOriginal} onClick={() => (showingOriginal ? go(pick) : go(sourceLanguage))}>Original</button>
        <div className={styles.status} role="status">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={statusText} className={styles.statusInner} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: duration.fast }}>
              {statusIcon}
              <span>{statusText}</span>
            </motion.span>
          </AnimatePresence>
          {failed && (
            <button type="button" className={styles.retry} onClick={() => go(pick)}>
              <LoaderCircle size={14} aria-hidden="true" className={styles.dots} />
              Retry
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

/** Preview with a Simulate failure switch. */
export function InlineTranslateDemo() {
  const [fail, setFail] = useState(false)
  return (
    <div className={styles.demo}>
      <InlineTranslate simulateFailure={fail} />
      <button type="button" role="switch" aria-checked={fail} className={styles.switch} onClick={() => setFail(!fail)}>
        <span className={styles.track}><span className={styles.thumb} /></span>
        Simulate failure
      </button>
    </div>
  )
}
