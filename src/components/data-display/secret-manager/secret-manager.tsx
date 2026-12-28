'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Copy, Eye, EyeOff, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Collapse } from '../../kit/kit'
import { ProviderMark } from './provider-marks'
import styles from './secret-manager.module.css'

/** The services a wildlife centre connects: weather, tag tracking, lab results, volunteer texts and donations. All invented. */
export type ProviderId = 'tideline' | 'hollowmap' | 'pawprint' | 'larkpost' | 'sedgepay'
export type KeyStatus = 'connected' | 'invalid' | 'unset'
/** One service's key. `lastUsedAt` and `checkedAt` are short human readable phrases such as "2 min ago". */
export interface ProviderKey {
  provider: ProviderId
  status: KeyStatus
  /** The full key. Pass it to enable reveal and copy. */
  value?: string
  /** Last four characters, when your server never returns full keys. */
  last4?: string
  lastUsedAt?: string
  checkedAt?: string
  error?: string
}
export type KeyTestResult = { ok: true; detail?: string } | { ok: false; error: string }

interface Meta {
  name: string
  use: string
  mask: string
  placeholder: string
  pattern: RegExp
  rule: string
  console: string
  sample: string
}
const providerMeta: Record<ProviderId, Meta> = {
  tideline: { name: 'Tideline Weather', use: 'Release day forecasts', mask: 'tl-', placeholder: 'tl-…', pattern: /^tl-[\w-]{16,}$/, rule: 'Tideline keys start with tl- and have at least 16 more characters', console: 'keys.tideline.example', sample: 'tl-sample0000000000000000' },
  hollowmap: { name: 'Hollowmap Tags', use: 'Tracking tags on released animals', mask: 'hm_live_', placeholder: 'hm_live_…', pattern: /^hm_live_[A-Za-z0-9]{20,}$/, rule: 'Hollowmap keys start with hm_live_ and have at least 20 letters or digits after it', console: 'portal.hollowmap.example', sample: 'hm_live_sample00000000000000' },
  pawprint: { name: 'Pawprint Labs', use: 'Blood and swab results', mask: 'pp.', placeholder: 'pp.…', pattern: /^pp\.[\w-]{20,}$/, rule: 'Pawprint keys start with pp. and have at least 20 more characters', console: 'desk.pawprint.example', sample: 'pp.sample000000000000000' },
  larkpost: { name: 'Larkpost Texts', use: 'Shift calls to volunteers', mask: '', placeholder: '32 letters and digits', pattern: /^[A-Za-z0-9]{32}$/, rule: 'Larkpost keys are 32 letters and digits', console: 'app.larkpost.example', sample: 'lark1234567890ABCDEFGHIJKLMNOP12' },
  sedgepay: { name: 'Sedgepay Gifts', use: 'Donation receipts', mask: 'sg_', placeholder: 'sg_…', pattern: /^sg_[A-Za-z0-9]{24,}$/, rule: 'Sedgepay keys start with sg_ and have at least 24 letters or digits after it', console: 'office.sedgepay.example', sample: 'sg_sample000000000000000000' },
}
const allProviders: ProviderId[] = ['tideline', 'hollowmap', 'pawprint', 'larkpost', 'sedgepay']

/** Sample keys for the centre. None of them work anywhere. */
export const providerKeysSample: ProviderKey[] = [
  { provider: 'tideline', status: 'connected', value: 'tl-demo0000000000004f2a', lastUsedAt: '2 min ago' },
  { provider: 'hollowmap', status: 'connected', value: 'hm_live_demo0000000000009c1e', lastUsedAt: '14 min ago' },
  { provider: 'pawprint', status: 'connected', value: 'pp.demo0000000000000000Qk7w', lastUsedAt: 'yesterday' },
  { provider: 'larkpost', status: 'invalid', value: 'demo000000000000000000000000h7Qd', checkedAt: '3 days ago' },
  { provider: 'sedgepay', status: 'unset' },
]

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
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

const tail = (key: ProviderKey) => key.last4 ?? key.value?.slice(-4) ?? ''
const masked = (key: ProviderKey) => `${providerMeta[key.provider].mask}••••${tail(key)}`
const check = (provider: ProviderId, draft: string): 'empty' | 'invalid' | 'valid' => (!draft ? 'empty' : providerMeta[provider].pattern.test(draft) ? 'valid' : 'invalid')

export interface SecretManagerProps {
  /** Controlled keys. Services without an entry read Not set. */
  keys?: ProviderKey[]
  /** Starting keys when uncontrolled. Pass an empty list for the empty state. */
  defaultKeys?: ProviderKey[]
  /** Every change: added, rotated, removed, restored with undo, or retested. */
  onKeysChange?: (keys: ProviderKey[]) => void
  /** Which services get a row, in order. */
  providers?: ProviderId[]
  /** Tests a key. `key` is missing when retesting a stored key. Leave it out to simulate. */
  testKey?: (request: { provider: ProviderId; key?: string; signal: AbortSignal }) => Promise<KeyTestResult>
  /** A new key passed its test. Persist it here. */
  onSave?: (provider: ProviderId, key: string, mode: 'add' | 'rotate') => void
  /** Fires when the undo window closes, so a removal only reaches your server once it sticks. */
  onRemove?: (provider: ProviderId) => void
  /** A key was copied, for an audit log. */
  onCopy?: (provider: ProviderId) => void
  /** Milliseconds a revealed key stays visible. */
  revealDuration?: number
  /** Milliseconds Undo stays after a removal. */
  undoDuration?: number
  /** Placeholder rows while keys load. */
  loading?: boolean
  /** Title in the header band. */
  title?: ReactNode
  /** Line under the rows' header, beside the title. */
  description?: ReactNode
  /** Quiet line under the list. */
  footer?: ReactNode
  /** Extra class on the panel. */
  className?: string
}

/**
 * A keys panel for the services a wildlife centre connects. Each service is a ledger entry: its name and connection status sit in a left
 * margin column, the masked key, its last use and a row of text actions sit to the right. Reveal a key while a thin track drains, copy it,
 * rotate it, or remove it with undo. Adding or rotating opens a form under the entry that checks the format as you type, then tests the
 * connection before saving. Without testKey every test is simulated and nothing is sent.
 */
export function SecretManager({
  keys: controlled,
  defaultKeys = providerKeysSample,
  onKeysChange,
  providers = allProviders,
  testKey,
  onSave,
  onRemove,
  onCopy,
  revealDuration = 5000,
  undoDuration = 5000,
  loading = false,
  title = 'Service keys',
  description = 'Sample keys only',
  footer,
  className,
}: SecretManagerProps) {
  const reduced = useReducedMotion()
  const [inner, setInner] = useState(defaultKeys)
  const keys = controlled ?? inner
  const [form, setForm] = useState<{ provider: ProviderId; mode: 'add' | 'rotate' } | null>(null)
  const [draft, setDraft] = useState('')
  const [phase, setPhase] = useState<'idle' | 'testing' | 'connected' | 'error'>('idle')
  const [formError, setFormError] = useState('')
  const [revealed, setRevealed] = useState<ProviderId | null>(null)
  const [copied, setCopied] = useState<ProviderId | null>(null)
  const [testing, setTesting] = useState<ProviderId | null>(null)
  const [pending, setPending] = useState<ProviderKey | null>(null)
  const [live, setLive] = useState('')
  const root = useRef<HTMLElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const formAbort = useRef<AbortController | null>(null)
  const testAbort = useRef<AbortController | null>(null)
  const revealTimer = useRef<number | undefined>(undefined)
  const copyTimer = useRef<number | undefined>(undefined)
  const undoTimer = useRef<number | undefined>(undefined)
  const pendingRef = useRef<ProviderKey | null>(null)
  const helpId = useId()
  const simulated = !testKey

  useEffect(
    () => () => {
      formAbort.current?.abort()
      testAbort.current?.abort()
      window.clearTimeout(revealTimer.current)
      window.clearTimeout(copyTimer.current)
      window.clearTimeout(undoTimer.current)
    },
    [],
  )
  useEffect(() => {
    pendingRef.current = pending
  })

  const keyFor = (provider: ProviderId): ProviderKey => keys.find((k) => k.provider === provider) ?? { provider, status: 'unset' }
  const commitKeys = useCallback(
    (next: ProviderKey[]) => {
      if (controlled === undefined) setInner(next)
      onKeysChange?.(next)
    },
    [controlled, onKeysChange],
  )
  const upsert = (entry: ProviderKey) => commitKeys(keys.some((k) => k.provider === entry.provider) ? keys.map((k) => (k.provider === entry.provider ? entry : k)) : [...keys, entry])
  const focusTrigger = (provider: ProviderId) => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-trigger="${provider}"]`)?.focus())

  const runTest = async (provider: ProviderId, key: string | undefined, signal: AbortSignal): Promise<KeyTestResult> => {
    if (testKey) return testKey({ provider, key, signal })
    await sleep(key ? 900 : 700, signal)
    const stored = keyFor(provider)
    if (!key && stored.status === 'invalid') return { ok: false, error: 'The service turned this key down' }
    if (key && /invalid/i.test(key)) return { ok: false, error: 'The service turned this key down' }
    return { ok: true }
  }

  const openForm = (provider: ProviderId, mode: 'add' | 'rotate') => {
    formAbort.current?.abort()
    setForm({ provider, mode })
    setDraft('')
    setPhase('idle')
    setFormError('')
    requestAnimationFrame(() => input.current?.focus())
  }
  const closeForm = (returnFocus = true) => {
    formAbort.current?.abort()
    const provider = form?.provider
    setForm(null)
    setPhase('idle')
    if (provider && returnFocus) focusTrigger(provider)
  }

  const save = async () => {
    if (!form || check(form.provider, draft) !== 'valid' || phase === 'testing' || phase === 'connected') return
    const { provider, mode } = form
    formAbort.current?.abort()
    const ac = new AbortController()
    formAbort.current = ac
    setPhase('testing')
    setFormError('')
    setLive('Checking the connection')
    try {
      const result = await runTest(provider, draft, ac.signal)
      if (ac.signal.aborted) return
      if (!result.ok) {
        setPhase('error')
        setFormError(result.error)
        setLive(`${providerMeta[provider].name} turned the key down. ${result.error}`)
        return
      }
      setPhase('connected')
      setLive(`${providerMeta[provider].name} is connected${simulated ? '. Simulated, nothing was sent' : ''}`)
      await sleep(650, ac.signal)
      upsert({ provider, status: 'connected', value: draft, last4: draft.slice(-4), lastUsedAt: 'never' })
      onSave?.(provider, draft, mode)
      setForm(null)
      setPhase('idle')
      focusTrigger(provider)
    } catch {
      if (ac.signal.aborted) return
      setPhase('error')
      setFormError('The check did not finish. Try again')
    }
  }

  const retest = async (provider: ProviderId) => {
    if (testing) return
    testAbort.current?.abort()
    const ac = new AbortController()
    testAbort.current = ac
    setTesting(provider)
    setLive(`Checking the ${providerMeta[provider].name} key`)
    try {
      const result = await runTest(provider, undefined, ac.signal)
      if (ac.signal.aborted) return
      const current = keyFor(provider)
      upsert(result.ok ? { ...current, status: 'connected', checkedAt: 'just now', error: undefined } : { ...current, status: 'invalid', checkedAt: 'just now', error: result.error })
      setLive(result.ok ? `${providerMeta[provider].name} is connected` : `${providerMeta[provider].name} turned the key down. ${result.error}`)
    } catch {
      if (!ac.signal.aborted) setLive('The check did not finish')
    } finally {
      if (!ac.signal.aborted) setTesting(null)
    }
  }

  const reveal = (key: ProviderKey) => {
    window.clearTimeout(revealTimer.current)
    if (revealed === key.provider) {
      setRevealed(null)
      return
    }
    setRevealed(key.provider)
    setLive(`The ${providerMeta[key.provider].name} key stays visible for ${Math.round(revealDuration / 1000)} seconds`)
    revealTimer.current = window.setTimeout(() => setRevealed(null), revealDuration)
  }
  const copy = (key: ProviderKey) => {
    if (!key.value) return
    void navigator.clipboard?.writeText(key.value).catch(() => undefined)
    onCopy?.(key.provider)
    setCopied(key.provider)
    setLive(`Copied the ${providerMeta[key.provider].name} key`)
    window.clearTimeout(copyTimer.current)
    copyTimer.current = window.setTimeout(() => setCopied(null), 1400)
  }

  const finishRemoval = useCallback(() => {
    window.clearTimeout(undoTimer.current)
    const done = pendingRef.current
    if (done) onRemove?.(done.provider)
    setPending(null)
  }, [onRemove])
  const remove = (key: ProviderKey) => {
    if (pendingRef.current) finishRemoval()
    setPending(key)
    setRevealed(null)
    if (form?.provider === key.provider) closeForm(false)
    commitKeys(keys.filter((k) => k.provider !== key.provider))
    setLive(`Removed the ${providerMeta[key.provider].name} key. Undo is available`)
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('[data-undo]')?.focus())
    window.clearTimeout(undoTimer.current)
    undoTimer.current = window.setTimeout(finishRemoval, undoDuration)
  }
  const undo = () => {
    const back = pending
    if (!back) return
    window.clearTimeout(undoTimer.current)
    setPending(null)
    upsert(back)
    setLive(`Restored the ${providerMeta[back.provider].name} key`)
    focusTrigger(back.provider)
  }

  const firstFree = providers.find((p) => keyFor(p).status === 'unset' && pending?.provider !== p)
  const fade = { duration: reduced ? duration.instant : duration.standard, ease: easing.standard }

  const renderForm = (provider: ProviderId) => {
    const meta = providerMeta[provider]
    const verdict = check(provider, draft)
    const busy = phase === 'testing' || phase === 'connected'
    const help =
      phase === 'testing' ? 'Checking the connection' : phase === 'connected' ? 'Connected' : phase === 'error' ? formError : verdict === 'invalid' ? meta.rule : verdict === 'valid' ? 'The format is right' : `Issued from ${meta.console}`
    const problem = phase === 'error' || verdict === 'invalid'
    return (
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            closeForm()
          }
        }}
      >
        <div className={styles.formRow}>
          <input ref={input} className={styles.input} aria-label={`${meta.name} key`} aria-describedby={helpId} aria-invalid={problem || undefined} autoComplete="off" spellCheck={false} placeholder={meta.placeholder} value={draft} disabled={busy} onChange={(event) => { setDraft(event.target.value.trim()); if (phase === 'error') setPhase('idle') }} />
          <button type="button" className={styles.cancel} onClick={() => closeForm()}>
            Cancel
          </button>
          <button type="submit" className={styles.save} disabled={verdict !== 'valid' || busy}>
            {busy && <span className={styles.spin} aria-hidden="true" />}
            <span>{phase === 'testing' ? 'Checking' : phase === 'connected' ? 'Connected' : 'Save key'}</span>
          </button>
        </div>
        <div className={styles.formMeta}>
          <span id={helpId} className={styles.help} data-tone={problem ? 'danger' : verdict === 'valid' || phase === 'connected' ? 'success' : undefined}>
            {help}
          </span>
          <button type="button" className={styles.sample} disabled={busy} onClick={() => { setDraft(meta.sample); setPhase('idle'); input.current?.focus() }}>
            Fill sample key
          </button>
        </div>
      </form>
    )
  }

  const renderRow = (provider: ProviderId) => {
    const meta = providerMeta[provider]
    const key = keyFor(provider)
    if (pending?.provider === provider) {
      return (
        <div className={styles.undoRow}>
          <span role="status">Removed the {meta.name} key</span>
          <button type="button" className={styles.action} data-undo="" onClick={undo}>
            Undo
          </button>
        </div>
      )
    }
    const unset = key.status === 'unset'
    const isOpen = form?.provider === provider
    const shown = revealed === provider && key.value
    const state = testing === provider ? 'testing' : key.status
    const stateLabel = state === 'testing' ? 'Checking' : state === 'connected' ? 'Connected' : 'Rejected'
    return (
      <div className={styles.row}>
        <div className={styles.margin}>
          <span className={styles.who}>
            <ProviderMark id={provider} />
            <span className={styles.name}>{meta.name}</span>
          </span>
          {unset ? (
            <span className={styles.status} data-tone="unset">
              <span className={styles.dot} aria-hidden="true" />
              Not set
            </span>
          ) : (
            <button type="button" className={styles.status} data-tone={state} disabled={!!testing} aria-label={`${stateLabel}${state === 'invalid' ? `. ${key.error ?? 'The service turned this key down'}` : ''}. Check the ${meta.name} key again`} onClick={() => void retest(provider)}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={state} className={styles.statusInner} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={fade}>
                  {state === 'testing' ? <span className={styles.spin} aria-hidden="true" /> : <span className={styles.dot} aria-hidden="true" />}
                  {stateLabel}
                </motion.span>
              </AnimatePresence>
            </button>
          )}
        </div>
        <div className={styles.detail}>
          <span className={styles.use}>{meta.use}</span>
          <span className={styles.key}>
            {unset ? (
              <span className={styles.muted}>Issued from {meta.console}</span>
            ) : (
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={shown ? 'clear' : 'mask'} className={styles.mono} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={fade}>
                  {shown ? key.value : masked(key)}
                </motion.span>
              </AnimatePresence>
            )}
          </span>
          {shown && !reduced && <span key={`${provider}-drain`} className={styles.drain} aria-hidden="true" style={{ animationDuration: `${revealDuration}ms` }} />}
          {!unset && <span className={styles.meta}>{state === 'testing' ? 'Checking the connection' : key.status === 'invalid' ? `Turned down ${key.checkedAt ?? 'recently'}` : `Last used ${key.lastUsedAt ?? 'never'}`}</span>}
          <span className={styles.actions}>
            {unset ? (
              <button type="button" className={styles.tool} data-trigger={provider} aria-label={`Add key for ${meta.name}`} aria-expanded={isOpen} onClick={() => (isOpen ? closeForm() : openForm(provider, 'add'))}>
                <Plus size={iconSize.md} aria-hidden="true" />
                Add key
              </button>
            ) : (
              <>
                <button type="button" className={styles.tool} aria-label={`${shown ? 'Hide' : 'Reveal'} the ${meta.name} key`} aria-pressed={!!shown} disabled={!key.value} onClick={() => reveal(key)}>
                  {shown ? <EyeOff size={iconSize.md} aria-hidden="true" /> : <Eye size={iconSize.md} aria-hidden="true" />}
                  {shown ? 'Hide' : 'Reveal'}
                </button>
                <button type="button" className={styles.tool} aria-label={`${copied === provider ? 'Copied' : 'Copy'} the ${meta.name} key`} disabled={!key.value} onClick={() => copy(key)}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={copied === provider ? 'done' : 'copy'} className={styles.swap} initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.fast, ease: easing.standard }}>
                      {copied === provider ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
                      {copied === provider ? 'Copied' : 'Copy'}
                    </motion.span>
                  </AnimatePresence>
                </button>
                <button type="button" className={styles.tool} data-trigger={provider} aria-label={`Rotate the ${meta.name} key`} aria-expanded={isOpen} onClick={() => (isOpen ? closeForm() : openForm(provider, 'rotate'))}>
                  <RefreshCw size={iconSize.md} aria-hidden="true" />
                  Rotate
                </button>
                <button type="button" className={styles.tool} data-danger="" aria-label={`Remove the ${meta.name} key`} onClick={() => remove(key)}>
                  <Trash2 size={iconSize.md} aria-hidden="true" />
                  Remove
                </button>
              </>
            )}
          </span>
        </div>
        <div className={styles.formSlot}>
          <Collapse open={isOpen}>{isOpen && renderForm(provider)}</Collapse>
        </div>
      </div>
    )
  }

  return (
    <section ref={root} className={cx(styles.card, className)} aria-label={typeof title === 'string' ? title : 'Service keys'} aria-busy={loading || undefined} data-house="">
      <header className={styles.head}>
        <div className={styles.titles}>
          <h3 className={styles.title}>{title}</h3>
          {description && <p className={styles.muted}>{description}</p>}
        </div>
        <button type="button" className={styles.add} disabled={!firstFree || loading} onClick={() => firstFree && openForm(firstFree, 'add')}>
          <Plus size={iconSize.md} aria-hidden="true" />
          Add key
        </button>
      </header>
      <ul className={styles.list}>
        {loading
          ? providers.map((p) => (
              <li key={p} className={styles.item}>
                <div className={styles.row} data-skeleton="">
                  <div className={styles.margin}>
                    <span className={styles.bone} />
                    <span className={cx(styles.bone, styles.boneWide)} />
                  </div>
                  <div className={styles.detail}>
                    <span className={cx(styles.bone, styles.boneKey)} />
                  </div>
                </div>
              </li>
            ))
          : providers.map((p) => (
              <li key={p} className={styles.item}>
                {renderRow(p)}
              </li>
            ))}
      </ul>
      {footer && <p className={cx(styles.muted, styles.footer)}>{footer}</p>}
      <span className={styles.srOnly} role="status" aria-live="polite">
        {live}
      </span>
    </section>
  )
}

export { SecretManagerDemo } from './secret-manager-demo'
