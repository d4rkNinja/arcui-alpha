'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, CircleDashed, Copy, Eye, EyeOff, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Collapse } from '../../kit/kit'
import { ProviderMark } from './provider-marks'
import styles from './secret-manager.module.css'

export type ProviderId = 'anthropic' | 'openai' | 'google' | 'mistral' | 'xai'
export type KeyStatus = 'connected' | 'invalid' | 'unset'
/** One provider's key. `lastUsedAt` and `checkedAt` are short human readable phrases such as "2 min ago". */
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
  mask: string
  placeholder: string
  pattern: RegExp
  rule: string
  console: string
  sample: string
}
const providerMeta: Record<ProviderId, Meta> = {
  anthropic: { name: 'Anthropic', mask: 'sk-ant-', placeholder: 'sk-ant-…', pattern: /^sk-ant-[\w-]{16,}$/, rule: 'Anthropic keys start with sk-ant- and have at least 16 more characters', console: 'console.anthropic.com', sample: 'sk-ant-api03-sample0000000000' },
  openai: { name: 'OpenAI', mask: 'sk-proj-', placeholder: 'sk-proj-…', pattern: /^sk-(?:proj-)?[\w-]{20,}$/, rule: 'OpenAI keys start with sk- and have at least 20 more characters', console: 'platform.openai.com', sample: 'sk-proj-sample00000000000000' },
  google: { name: 'Google AI', mask: 'AIza', placeholder: 'AIza…', pattern: /^AIza[\w-]{20,}$/, rule: 'Google AI keys start with AIza and have at least 20 more characters', console: 'aistudio.google.com', sample: 'AIzaSample000000000000000000' },
  mistral: { name: 'Mistral', mask: '', placeholder: '32 letters and digits', pattern: /^[A-Za-z0-9]{32}$/, rule: 'Mistral keys are 32 letters and digits', console: 'console.mistral.ai', sample: 'abcdefghij0123456789ABCDEFGHIJ01' },
  xai: { name: 'xAI', mask: 'xai-', placeholder: 'xai-…', pattern: /^xai-\w{20,}$/, rule: 'xAI keys start with xai- and have at least 20 more characters', console: 'console.x.ai', sample: 'xai-sample0000000000000000' },
}
const allProviders: ProviderId[] = ['anthropic', 'openai', 'google', 'mistral', 'xai']

export const providerKeysSample: ProviderKey[] = [
  { provider: 'anthropic', status: 'connected', value: 'sk-ant-api03-demo0000000000004f2a', lastUsedAt: '2 min ago' },
  { provider: 'openai', status: 'connected', value: 'sk-proj-demo0000000000000009c1e', lastUsedAt: '14 min ago' },
  { provider: 'google', status: 'connected', value: 'AIzaDemo0000000000000000Qk7w', lastUsedAt: 'yesterday' },
  { provider: 'mistral', status: 'invalid', value: 'demo000000000000000000000000h7Qd', checkedAt: '3 days ago' },
  { provider: 'xai', status: 'unset' },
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
  /** Controlled keys. Providers without an entry read Not set. */
  keys?: ProviderKey[]
  /** Starting keys when uncontrolled. Pass an empty list for the empty state. */
  defaultKeys?: ProviderKey[]
  /** Every change: added, rotated, removed, restored with undo, or retested. */
  onKeysChange?: (keys: ProviderKey[]) => void
  /** Which providers get a row, in order. */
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
  /** Card title. */
  title?: ReactNode
  /** Line under the title. */
  description?: ReactNode
  /** Quiet line under the list. */
  footer?: ReactNode
  /** Extra class on the card. */
  className?: string
}

/**
 * A settings card for bring your own key AI products. Each provider row shows a mark, the masked key, a status and when it was last used.
 * Reveal a key for five seconds, copy, rotate, or remove with undo. Adding or rotating opens an inline form that checks the format as you
 * type, then tests the connection before saving. Without testKey every test is simulated and nothing is sent.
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
  title = 'Provider keys',
  description = 'Demo keys only',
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
    if (!key && stored.status === 'invalid') return { ok: false, error: 'The provider rejected this key' }
    if (key && /invalid/i.test(key)) return { ok: false, error: 'The provider rejected this key' }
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
    setLive('Testing connection')
    try {
      const result = await runTest(provider, draft, ac.signal)
      if (ac.signal.aborted) return
      if (!result.ok) {
        setPhase('error')
        setFormError(result.error)
        setLive(`The ${providerMeta[provider].name} key was rejected. ${result.error}`)
        return
      }
      setPhase('connected')
      setLive(`${providerMeta[provider].name} connected${simulated ? '. Simulated, nothing was sent' : ''}`)
      await sleep(650, ac.signal)
      upsert({ provider, status: 'connected', value: draft, last4: draft.slice(-4), lastUsedAt: 'never' })
      onSave?.(provider, draft, mode)
      setForm(null)
      setPhase('idle')
      focusTrigger(provider)
    } catch {
      if (ac.signal.aborted) return
      setPhase('error')
      setFormError('The connection test failed. Try again')
    }
  }

  const retest = async (provider: ProviderId) => {
    if (testing) return
    testAbort.current?.abort()
    const ac = new AbortController()
    testAbort.current = ac
    setTesting(provider)
    setLive(`Testing the ${providerMeta[provider].name} key`)
    try {
      const result = await runTest(provider, undefined, ac.signal)
      if (ac.signal.aborted) return
      const current = keyFor(provider)
      upsert(result.ok ? { ...current, status: 'connected', checkedAt: 'just now', error: undefined } : { ...current, status: 'invalid', checkedAt: 'just now', error: result.error })
      setLive(result.ok ? `${providerMeta[provider].name} connected` : `${providerMeta[provider].name} key rejected. ${result.error}`)
    } catch {
      if (!ac.signal.aborted) setLive('The connection test failed')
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
    setLive(`The ${providerMeta[key.provider].name} key is visible for ${Math.round(revealDuration / 1000)} seconds`)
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
      phase === 'testing' ? 'Testing connection' : phase === 'connected' ? 'Connected' : phase === 'error' ? formError : verdict === 'invalid' ? meta.rule : verdict === 'valid' ? 'Format looks right' : `Create one at ${meta.console}`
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
          <input ref={input} className={styles.input} aria-label={`${meta.name} API key`} aria-describedby={helpId} aria-invalid={problem || undefined} autoComplete="off" spellCheck={false} placeholder={meta.placeholder} value={draft} disabled={busy} onChange={(event) => { setDraft(event.target.value.trim()); if (phase === 'error') setPhase('idle') }} />
          <button type="button" className={styles.cancel} onClick={() => closeForm()}>
            Cancel
          </button>
          <button type="submit" className={styles.save} disabled={verdict !== 'valid' || busy}>
            {busy && <span className={styles.spin} aria-hidden="true" />}
            <span>{phase === 'testing' ? 'Testing' : phase === 'connected' ? 'Connected' : 'Save key'}</span>
          </button>
        </div>
        <div className={styles.formMeta}>
          <span id={helpId} className={styles.help} data-tone={problem ? 'danger' : verdict === 'valid' || phase === 'connected' ? 'success' : undefined}>
            {help}
          </span>
          <button type="button" className={styles.sample} disabled={busy} onClick={() => { setDraft(meta.sample); setPhase('idle'); input.current?.focus() }}>
            Use sample key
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
    return (
      <>
        <div className={styles.row}>
          <span className={styles.mark}>
            <ProviderMark id={provider} />
          </span>
          <span className={styles.name}>{meta.name}</span>
          <span className={styles.key}>
            {unset ? (
              <span className={styles.muted}>Get one at {meta.console}</span>
            ) : (
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={shown ? 'clear' : 'mask'} className={styles.mono} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={fade}>
                  {shown ? key.value : masked(key)}
                </motion.span>
              </AnimatePresence>
            )}
          </span>
          <span className={styles.status}>
            {unset ? (
              <span className={styles.pill} data-tone="unset">
                <CircleDashed size={14} aria-hidden="true" />
                Not set
              </span>
            ) : (
              <button type="button" className={styles.pill} data-tone={state} disabled={!!testing} aria-label={`${state === 'testing' ? 'Testing' : state === 'connected' ? 'Connected' : `Invalid. ${key.error ?? 'The provider rejected this key'}`}. Test the ${meta.name} key again`} onClick={() => void retest(provider)}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={state} className={styles.pillInner} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={fade}>
                    {state === 'testing' ? <span className={styles.spin} aria-hidden="true" /> : state === 'connected' ? <Check size={14} aria-hidden="true" /> : <AlertCircle size={14} aria-hidden="true" />}
                    {state === 'testing' ? 'Testing' : state === 'connected' ? 'Connected' : 'Invalid'}
                  </motion.span>
                </AnimatePresence>
              </button>
            )}
          </span>
          <span className={styles.meta}>{unset ? '' : state === 'testing' ? 'Testing connection' : key.status === 'invalid' ? `Rejected ${key.checkedAt ?? 'recently'}` : `Used ${key.lastUsedAt ?? 'never'}`}</span>
          <span className={styles.actions}>
            {unset ? (
              <button type="button" className={styles.add} data-trigger={provider} aria-label={`Add key for ${meta.name}`} aria-expanded={isOpen} onClick={() => (isOpen ? closeForm() : openForm(provider, 'add'))}>
                <Plus size={16} aria-hidden="true" />
                Add key
              </button>
            ) : (
              <>
                <button type="button" className={styles.icon} aria-label={`${shown ? 'Hide' : 'Reveal'} the ${meta.name} key`} aria-pressed={!!shown} disabled={!key.value} onClick={() => reveal(key)}>
                  {shown && !reduced && (
                    <svg key={`${provider}-ring`} className={styles.ring} viewBox="0 0 32 32" aria-hidden="true">
                      <circle cx="16" cy="16" r="14" style={{ animationDuration: `${revealDuration}ms` }} />
                    </svg>
                  )}
                  {shown ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
                <button type="button" className={styles.icon} aria-label={`Copy the ${meta.name} key`} disabled={!key.value} onClick={() => copy(key)}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={copied === provider ? 'done' : 'copy'} className={styles.swap} initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.fast, ease: easing.standard }}>
                      {copied === provider ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                    </motion.span>
                  </AnimatePresence>
                </button>
                <button type="button" className={styles.icon} data-trigger={provider} aria-label={`Rotate the ${meta.name} key`} aria-expanded={isOpen} onClick={() => (isOpen ? closeForm() : openForm(provider, 'rotate'))}>
                  <RefreshCw size={16} aria-hidden="true" />
                </button>
                <button type="button" className={styles.icon} aria-label={`Remove the ${meta.name} key`} onClick={() => remove(key)}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </>
            )}
          </span>
        </div>
        <Collapse open={isOpen}>{isOpen && renderForm(provider)}</Collapse>
      </>
    )
  }

  return (
    <section ref={root} className={[styles.card, className].filter(Boolean).join(' ')} aria-label={typeof title === 'string' ? title : 'Provider keys'} aria-busy={loading || undefined}>
      <header className={styles.head}>
        <div className={styles.titles}>
          <h3 className={styles.title}>{title}</h3>
          {description && <p className={styles.muted}>{description}</p>}
        </div>
        <button type="button" className={styles.add} disabled={!firstFree || loading} onClick={() => firstFree && openForm(firstFree, 'add')}>
          <Plus size={16} aria-hidden="true" />
          Add key
        </button>
      </header>
      <ul className={styles.list}>
        {loading
          ? providers.map((p) => (
              <li key={p} className={styles.item}>
                <div className={styles.row} data-skeleton="">
                  <span className={styles.bone} />
                  <span className={`${styles.bone} ${styles.boneWide}`} />
                  <span className={`${styles.bone} ${styles.boneKey}`} />
                </div>
              </li>
            ))
          : providers.map((p) => (
              <li key={p} className={styles.item}>
                {renderRow(p)}
              </li>
            ))}
      </ul>
      {footer && <p className={`${styles.muted} ${styles.footer}`}>{footer}</p>}
      <span className={styles.srOnly} role="status" aria-live="polite">
        {live}
      </span>
    </section>
  )
}
