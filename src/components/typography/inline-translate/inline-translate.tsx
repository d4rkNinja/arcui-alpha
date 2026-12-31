'use client'
import { AnimatePresence, motion } from 'motion/react'
import { CircleAlert, Languages, LoaderCircle, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { defocus, swap, transitions } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { Select } from '../../inputs/select/select'
import { Switch } from '../../inputs/switch/switch'
import styles from './inline-translate.module.css'

export type TranslateLanguage = 'en' | 'de' | 'fr' | 'es' | 'ja' | 'pt'

const names: Record<TranslateLanguage, string> = { en: 'English', de: 'German', fr: 'French', es: 'Spanish', ja: 'Japanese', pt: 'Portuguese' }
const ALL: TranslateLanguage[] = ['en', 'de', 'fr', 'es', 'ja', 'pt']

/** A sample message about a billing export, written in Spanish. */
const sample: Partial<Record<TranslateLanguage, string>> = {
  es: '¡La nueva exportación de facturación está lista para revisar! Ahora incluye reembolsos y notas de crédito. ¿Puedes comprobar los totales antes del viernes?',
  en: 'The new billing export is ready for review! It now includes refunds and credit notes. Can you check the totals before Friday?',
  de: 'Der neue Rechnungsexport ist bereit zur Prüfung! Er enthält jetzt Erstattungen und Gutschriften. Kannst du die Summen vor Freitag kontrollieren?',
  fr: 'Le nouvel export de facturation est prêt à être relu ! Il inclut désormais les remboursements et les avoirs. Peux-tu vérifier les totaux avant vendredi ?',
  ja: '新しい請求データのエクスポートを確認できます。返金とクレジットノートも含まれるようになりました。金曜日までに合計を確認してもらえますか？',
  pt: 'A nova exportação de faturamento está pronta para revisão! Agora ela inclui reembolsos e notas de crédito. Você pode conferir os totais antes de sexta?',
}

const sentences = (text: string) => text.match(/[^.!?。！？]+[.!?。！？]+\s*|[^.!?。！？]+$/g) ?? [text]

export type InlineTranslateProps = {
  /** The message in each language. The source language holds the original. */
  translations?: Partial<Record<TranslateLanguage, string>>
  /** Language the message was written in. */
  sourceLanguage?: TranslateLanguage
  /** Language on screen at first. */
  defaultValue?: TranslateLanguage
  /** Language auto play translates into first. */
  defaultTarget?: TranslateLanguage
  /** Who wrote the message. Pass null to hide the byline. */
  author?: { name: string; role?: string } | null
  /** Shown after the role in the byline. */
  timestamp?: string
  /** The translator credited in the status line. */
  model?: { name: string; mark?: ReactNode } | null
  /** Translates into defaultTarget once on mount. */
  autoPlay?: boolean
  /** Makes every new translation fail, to show the error state. */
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
    if (!el || typeof ResizeObserver === 'undefined') return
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

/** A message with translation in place: pick a language and it streams in sentence by sentence over the dimmed original, which stays one press away. Translations are supplied by the caller. */
export function InlineTranslate({
  translations = sample,
  sourceLanguage = 'es',
  defaultValue = 'en',
  defaultTarget = 'de',
  author = { name: 'Lucía Ortega', role: 'Billing lead' },
  timestamp = 'Oct 27, 09:14',
  model = null,
  autoPlay = false,
  simulateFailure = false,
  onValueChange,
  className,
}: InlineTranslateProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const [shown, setShown] = useState<TranslateLanguage>(defaultValue)
  const [target, setTarget] = useState<TranslateLanguage | null>(null)
  const [last, setLast] = useState<TranslateLanguage>(defaultValue === sourceLanguage ? defaultTarget : defaultValue)
  const [progress, setProgress] = useState(-3)
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  const cache = useRef(new Set<TranslateLanguage>([sourceLanguage, defaultValue]))

  const get = (l: TranslateLanguage) => translations[l] ?? ''

  const go = (lang: TranslateLanguage) => {
    if (lang !== sourceLanguage) setLast(lang)
    setFailed(false)
    if (cache.current.has(lang)) {
      setTarget(null)
      setShown(lang)
      setRevision((n) => n + 1)
    } else {
      setProgress(-3)
      setTarget(lang)
    }
    onValueChange?.(lang)
  }

  useEffect(() => {
    if (autoPlay) later(() => go(defaultTarget), 800)
    // Runs once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay])

  const text = target ? get(target) : ''
  const finish = (lang: TranslateLanguage) => {
    cache.current.add(lang)
    setShown(lang)
    setTarget(null)
    setProgress(-3)
  }
  useInterval(() => {
    if (!target) return
    if (progress >= 0 && simulateFailure) {
      setTarget(null)
      setFailed(true)
      return
    }
    if (reduced && !simulateFailure) return finish(target)
    const next = progress + (progress < 0 ? 1 : target === 'ja' ? 5 : 9)
    if (next >= text.length) finish(target)
    else setProgress(next)
  }, target ? 90 : null)

  const original = shown === sourceLanguage && !target
  let body: ReactNode = get(shown)
  if (target) {
    let at = 0
    let started = 0
    for (const sentence of sentences(text)) {
      if (at < progress) started++
      at += sentence.length
    }
    body = (
      <>
        <span>{progress > 0 ? `${text.slice(0, progress).trimEnd()} ` : ''}</span>
        <span className={styles.dim}>{sentences(get(shown)).slice(started).join('')}</span>
      </>
    )
  }

  const status = target
    ? `Translating into ${names[target]}`
    : failed
      ? 'Translation failed'
      : original
        ? 'Showing the original'
        : `Translated from ${names[sourceLanguage]}${model ? ` by ${model.name}` : ''}`
  const value = target ?? (failed ? last : original ? '' : shown)

  return (
    <section className={cx(styles.root, className)} aria-label={author ? `Message from ${author.name}` : 'Message'}>
      <header className={styles.head}>
        {author && (
          <>
            <img className={styles.avatar} src={v2Avatar(author.name)} alt="" width={40} height={40} />
            <div className={styles.who}>
              <span className={styles.name}>{author.name}</span>
              <span className={styles.role}>{[author.role, timestamp].filter(Boolean).join(' · ')}</span>
            </div>
          </>
        )}
        <span className={styles.detected}>Written in <b>{names[sourceLanguage]}</b></span>
      </header>

      <AutoHeight>
        <motion.p key={revision} className={styles.text} lang={target ?? shown} aria-busy={Boolean(target)} initial={revision && !reduced ? { opacity: 0.4, filter: defocus() } : false} animate={{ opacity: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }} transition={transitions.enter}>
          {body}
        </motion.p>
      </AutoHeight>

      <div className={styles.tools}>
        <div className={styles.language}>
          <Languages size={iconSize.md} aria-hidden="true" />
          <Select
            variant="inline"
            label="Translate into"
            placeholder="Translate"
            value={value}
            onValueChange={(next) => go(next as TranslateLanguage)}
            options={ALL.filter((l) => l !== sourceLanguage).map((l) => ({ value: l, label: names[l] }))}
            className={styles.trigger}
          />
        </div>
        <Button size="sm" variant={original ? 'soft' : 'ghost'} aria-pressed={original} onClick={() => go(original ? last : sourceLanguage)}>
          Original
        </Button>
      </div>

      <div className={styles.status}>
        <span className={styles.statusSlot} role="status">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={status} className={cx(styles.statusInner, failed && styles.failed)} {...swap(1)}>
              {target ? <LoaderCircle size={iconSize.md} className={styles.spin} aria-hidden="true" /> : failed ? <CircleAlert size={iconSize.md} aria-hidden="true" /> : (model?.mark ?? <Sparkles size={iconSize.md} aria-hidden="true" />)}
              <span>{status}</span>
            </motion.span>
          </AnimatePresence>
        </span>
        {failed && <Button size="sm" variant="secondary" onClick={() => go(last)}>Retry</Button>}
      </div>
    </section>
  )
}

/** The message as it arrives, already translated. Picking another language streams it in; the switch makes new translations fail. */
export function InlineTranslateDemo() {
  const [fail, setFail] = useState(false)
  return (
    <div className={styles.demo}>
      <InlineTranslate simulateFailure={fail} />
      <label className={styles.demoSwitch}><Switch checked={fail} onCheckedChange={setFail} aria-label="Simulate failure" />Simulate failure</label>
      <p className={styles.demoNote}>Sample message. Translation is simulated and nothing is sent.</p>
    </div>
  )
}
