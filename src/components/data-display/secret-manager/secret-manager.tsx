'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Copy, Eye, EyeOff, Plus, RefreshCw, Trash2, CircleAlert, CircleDashed } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { distance, duration, easing, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { Input } from '../../inputs/input/input'
import { Collapse } from '../../kit/kit'
import { ProviderMark } from './provider-marks'
import styles from './secret-manager.module.css'

/** The built in services. Any other id works when it is described in `providerDetails`. */
export type ProviderId = 'payments' | 'email' | 'storage' | 'sms' | 'monitoring' | (string & {})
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

/** How a service reads and how its keys are checked. */
export interface ProviderDetails {
  /** Name on the row. */
  name: string
  /** What the key is used for. */
  use: string
  /** Prefix shown before the masked tail. */
  mask: string
  placeholder: string
  /** A key must match this before it can be saved. */
  pattern: RegExp
  /** Shown while the draft does not match the pattern. */
  rule: string
  /** Where keys are issued. */
  console: string
  /** A working-format key for the "Use sample key" button. */
  sample: string
}
const providerMeta: Record<string, ProviderDetails> = {
  payments: { name: 'Payments', use: 'Checkout and invoices', mask: 'pay_live_', placeholder: 'pay_live_…', pattern: /^pay_live_[A-Za-z0-9]{16,}$/, rule: 'Starts with pay_live_ and has at least 16 more characters', console: 'the payments dashboard', sample: 'pay_live_sample000000004f2a' },
  email: { name: 'Email delivery', use: 'Receipts and invites', mask: 'em_', placeholder: 'em_…', pattern: /^em_[A-Za-z0-9]{20,}$/, rule: 'Starts with em_ and has at least 20 more characters', console: 'the mail console', sample: 'em_sample000000000000009c1e' },
  storage: { name: 'Object storage', use: 'Uploads and exports', mask: 'st_', placeholder: 'st_…', pattern: /^st_[A-Za-z0-9]{20,}$/, rule: 'Starts with st_ and has at least 20 more characters', console: 'the storage console', sample: 'st_sample00000000000000Qk7w' },
  monitoring: { name: 'Error tracking', use: 'Crash reports from the web app', mask: 'mon.', placeholder: 'mon.…', pattern: /^mon\.[A-Za-z0-9]{20,}$/, rule: 'Starts with mon. and has at least 20 more characters', console: 'project settings', sample: 'mon.sample000000000000h7Qd' },
  sms: { name: 'Text messages', use: 'Sign in codes', mask: '', placeholder: '32 letters and digits', pattern: /^[A-Za-z0-9]{32}$/, rule: 'Exactly 32 letters and digits', console: 'the messaging console', sample: 'sms1234567890ABCDEFGHIJKLMNOP12x' },
}
const fallbackMeta = (id: string): ProviderDetails => ({ name: id, use: 'API access', mask: '', placeholder: 'Paste the key', pattern: /^\S{8,}$/, rule: 'At least 8 characters without spaces', console: 'the service console', sample: 'sample-key-000000' })
const allProviders: ProviderId[] = ['payments', 'email', 'storage', 'monitoring', 'sms']

/** Sample keys. None of them work anywhere. */
export const providerKeysSample: ProviderKey[] = [
  { provider: 'payments', status: 'connected', value: 'pay_live_demo00000000004f2a', lastUsedAt: '2 min ago' },
  { provider: 'email', status: 'connected', value: 'em_demo0000000000000009c1e', lastUsedAt: '14 min ago' },
  { provider: 'storage', status: 'connected', value: 'st_demo000000000000000Qk7w', lastUsedAt: 'yesterday' },
  { provider: 'monitoring', status: 'invalid', value: 'mon.demo0000000000000000h7Qd', checkedAt: '3 days ago' },
  { provider: 'sms', status: 'unset' },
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

export interface SecretManagerProps {
  /** Controlled keys. Services without an entry read Not set. */
  keys?: ProviderKey[]
  /** Starting keys when uncontrolled. Pass an empty list for the empty state. */
  defaultKeys?: ProviderKey[]
  /** Every change: added, rotated, removed, restored with undo, or retested. */
  onKeysChange?: (keys: ProviderKey[]) => void
  /** Which services get a row, in order. */
  providers?: ProviderId[]
  /** Describes your own services, or renames the built in ones. */
  providerDetails?: Record<string, Partial<ProviderDetails>>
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
 * A keys panel for the services an app connects to. Each row shows the service, its masked key, health and last use. Reveal a key
 * while a thin track drains, copy it, rotate it, or remove it with undo. Adding or rotating opens a form under the row that checks
 * the format as you type, then tests the connection before saving. Without testKey every test is simulated and nothing is sent.
 */
export function SecretManager({
  keys: controlled,
  defaultKeys = providerKeysSample,
  onKeysChange,
  providers = allProviders,
  providerDetails,
  testKey,
  onSave,
  onRemove,
  onCopy,
  revealDuration = 5000,
  undoDuration = 5000,
  loading = false,
  title = 'API keys',
  description = 'Sample keys for the services this app calls',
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
  const simulated = !testKey
  const metaFor = (id: ProviderId): ProviderDetails => ({ ...(providerMeta[id] ?? fallbackMeta(id)), ...providerDetails?.[id] })
  const masked = (key: ProviderKey) => `${metaFor(key.provider).mask}••••${tail(key)}`
  const check = (provider: ProviderId, draft: string): 'empty' | 'invalid' | 'valid' => (!draft ? 'empty' : metaFor(provider).pattern.test(draft) ? 'valid' : 'invalid')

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
        setLive(`${metaFor(provider).name} turned the key down. ${result.error}`)
        return
      }
      setPhase('connected')
      setLive(`${metaFor(provider).name} is connected${simulated ? '. Simulated, nothing was sent' : ''}`)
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
    setLive(`Checking the ${metaFor(provider).name} key`)
    try {
      const result = await runTest(provider, undefined, ac.signal)
      if (ac.signal.aborted) return
      const current = keyFor(provider)
      upsert(result.ok ? { ...current, status: 'connected', checkedAt: 'just now', error: undefined } : { ...current, status: 'invalid', checkedAt: 'just now', error: result.error })
      setLive(result.ok ? `${metaFor(provider).name} is connected` : `${metaFor(provider).name} turned the key down. ${result.error}`)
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
    setLive(`The ${metaFor(key.provider).name} key stays visible for ${Math.round(revealDuration / 1000)} seconds`)
    revealTimer.current = window.setTimeout(() => setRevealed(null), revealDuration)
  }
  const copy = (key: ProviderKey) => {
    if (!key.value) return
    void navigator.clipboard?.writeText(key.value).catch(() => undefined)
    onCopy?.(key.provider)
    setCopied(key.provider)
    setLive(`Copied the ${metaFor(key.provider).name} key`)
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
    setLive(`Removed the ${metaFor(key.provider).name} key. Undo is available`)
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
    setLive(`Restored the ${metaFor(back.provider).name} key`)
    focusTrigger(back.provider)
  }

  const firstFree = providers.find((p) => keyFor(p).status === 'unset' && pending?.provider !== p)
  const fade = { duration: reduced ? duration.instant : duration.standard, ease: easing.standard }

  const renderForm = (provider: ProviderId) => {
    const meta = metaFor(provider)
    const verdict = check(provider, draft)
    const busy = phase === 'testing' || phase === 'connected'
    const problem = phase === 'error' ? formError : verdict === 'invalid' ? meta.rule : undefined
    const help = phase === 'testing' ? 'Checking the connection' : phase === 'connected' ? 'Connected' : verdict === 'valid' ? 'The format looks right' : `Create one in ${meta.console}`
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
        <Input
          ref={input}
          label={`${meta.name} key`}
          description={help}
          error={problem}
          success={verdict === 'valid' && phase !== 'error'}
          autoComplete="off"
          spellCheck={false}
          placeholder={meta.placeholder}
          value={draft}
          readOnly={busy}
          onChange={(event) => {
            setDraft(event.target.value.trim())
            if (phase === 'error') setPhase('idle')
          }}
        />
        <div className={styles.formRow}>
          <Button type="button" variant="ghost" size="sm" className={styles.sample} disabled={busy} onClick={() => { setDraft(meta.sample); setPhase('idle'); input.current?.focus() }}>
            Use sample key
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => closeForm()}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={verdict !== 'valid'} status={phase === 'testing' ? 'loading' : phase === 'connected' ? 'success' : 'idle'} successLabel="Connected">
            Save key
          </Button>
        </div>
      </form>
    )
  }

  const renderRow = (provider: ProviderId) => {
    const meta = metaFor(provider)
    const key = keyFor(provider)
    if (pending?.provider === provider) {
      return (
        <motion.div key="undo" className={styles.undoRow} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={fade}>
          <span role="status">Removed the {meta.name} key</span>
          <Button type="button" variant="secondary" size="sm" data-undo="" onClick={undo}>
            Undo
          </Button>
          {!reduced && <span className={styles.drain} aria-hidden="true" style={{ animationDuration: `${undoDuration}ms` }} />}
        </motion.div>
      )
    }
    const unset = key.status === 'unset'
    const isOpen = form?.provider === provider
    const shown = revealed === provider && key.value
    const state = testing === provider ? 'testing' : key.status
    const stateLabel = state === 'testing' ? 'Checking' : state === 'connected' ? 'Connected' : 'Rejected'
    return (
      <>
        <div className={styles.row} data-open={isOpen || undefined}>
          <span className={styles.mark} aria-hidden="true"><ProviderMark id={provider} /></span>
          <div className={styles.who}>
            <span className={styles.nameLine}>
              <span className={styles.name}>{meta.name}</span>
              {unset ? (
                <span className={styles.status} data-tone="unset">
                  <CircleDashed size={iconSize.sm} aria-hidden="true" />
                  Not set
                </span>
              ) : (
                <button type="button" className={styles.status} data-tone={state} disabled={!!testing} title="Test again" aria-label={`${stateLabel}${state === 'invalid' ? `. ${key.error ?? 'The service turned this key down'}` : ''}. Check the ${meta.name} key again`} onClick={() => void retest(provider)}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={state} className={styles.statusInner} initial={{ opacity: 0, y: reduced ? 0 : distance.nudge }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={fade}>
                      {state === 'testing' ? <span className={styles.spin} aria-hidden="true" /> : state === 'connected' ? <Check size={iconSize.sm} aria-hidden="true" /> : <CircleAlert size={iconSize.sm} aria-hidden="true" />}
                      {stateLabel}
                    </motion.span>
                  </AnimatePresence>
                </button>
              )}
            </span>
            {unset ? (
              <span className={styles.meta}>{meta.use}. Create a key in {meta.console}.</span>
            ) : (
              <>
                <span className={styles.key}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={shown ? 'clear' : 'mask'} className={styles.mono} initial={{ opacity: 0, y: reduced ? 0 : distance.nudge }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={fade}>
                      {shown ? key.value : masked(key)}
                    </motion.span>
                  </AnimatePresence>
                  {shown && !reduced && <span key={`${provider}-drain`} className={styles.drain} aria-hidden="true" style={{ animationDuration: `${revealDuration}ms` }} />}
                </span>
                <span className={styles.meta}>{state === 'testing' ? 'Checking the connection' : key.status === 'invalid' ? `Turned down ${key.checkedAt ?? 'recently'}` : key.lastUsedAt && key.lastUsedAt !== 'never' ? `${meta.use}, used ${key.lastUsedAt}` : `${meta.use}, not used yet`}</span>
              </>
            )}
          </div>
          <span className={styles.actions}>
            {unset ? (
              <Button type="button" variant="soft" size="sm" data-trigger={provider} aria-label={`Add key for ${meta.name}`} aria-expanded={isOpen} onClick={() => (isOpen ? closeForm() : openForm(provider, 'add'))}>
                <Plus size={iconSize.md} aria-hidden="true" />
                Add key
              </Button>
            ) : (
              <>
                <Button type="button" variant="ghost" size="sm" iconOnly className={styles.tool} title={shown ? 'Hide' : 'Reveal'} aria-label={`${shown ? 'Hide' : 'Reveal'} the ${meta.name} key`} aria-pressed={!!shown} disabled={!key.value} onClick={() => reveal(key)}>
                  {shown ? <EyeOff size={iconSize.md} aria-hidden="true" /> : <Eye size={iconSize.md} aria-hidden="true" />}
                </Button>
                <Button type="button" variant="ghost" size="sm" iconOnly className={styles.tool} title={copied === provider ? 'Copied' : 'Copy'} data-done={copied === provider || undefined} aria-label={`${copied === provider ? 'Copied' : 'Copy'} the ${meta.name} key`} disabled={!key.value} onClick={() => copy(key)}>
                  {copied === provider ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
                </Button>
                <Button type="button" variant="ghost" size="sm" iconOnly className={styles.tool} title="Rotate" data-trigger={provider} aria-label={`Rotate the ${meta.name} key`} aria-expanded={isOpen} onClick={() => (isOpen ? closeForm() : openForm(provider, 'rotate'))}>
                  <RefreshCw size={iconSize.md} aria-hidden="true" />
                </Button>
                <Button type="button" variant="ghost" size="sm" iconOnly className={styles.tool} title="Remove" data-danger="" aria-label={`Remove the ${meta.name} key`} onClick={() => remove(key)}>
                  <Trash2 size={iconSize.md} aria-hidden="true" />
                </Button>
              </>
            )}
          </span>
        </div>
        <Collapse open={isOpen}>{isOpen && renderForm(provider)}</Collapse>
      </>
    )
  }

  return (
    <section ref={root} className={cx(styles.card, className)} aria-label={typeof title === 'string' ? title : 'API keys'} aria-busy={loading || undefined}>
      <header className={styles.head}>
        <div className={styles.titles}>
          <h3 className={styles.title}>{title}</h3>
          {description && <p className={styles.muted}>{description}</p>}
        </div>
        <Button type="button" variant="secondary" disabled={!firstFree || loading} onClick={() => firstFree && openForm(firstFree, 'add')}>
          <Plus size={iconSize.md} aria-hidden="true" />
          Add key
        </Button>
      </header>
      <ul className={styles.list}>
        {loading
          ? providers.map((p) => (
              <li key={p} className={styles.item}>
                <div className={styles.row} data-skeleton="">
                  <span className={cx(styles.bone, styles.mark)} />
                  <div className={styles.who}>
                    <span className={cx(styles.bone, styles.boneName)} />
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
      {!loading && providers.length === 0 && <p className={cx(styles.muted, styles.empty)}>No services are set up to take a key.</p>}
      {footer && <p className={cx(styles.muted, styles.footer)}>{footer}</p>}
      <span className={styles.srOnly} role="status" aria-live="polite">
        {live}
      </span>
    </section>
  )
}

export { SecretManagerDemo } from './secret-manager-demo'
