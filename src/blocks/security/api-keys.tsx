'use client'
import { AnimatePresence, motion, useIsPresent } from 'motion/react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { AlertTriangle, ChevronDown, KeyRound, Plus, X } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { HoldToConfirm } from '../../components/actions/hold-to-confirm/hold-to-confirm'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { Input } from '../../components/inputs/input/input'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { InlineCounter } from '../../components/kit/kit'
import { collapse, transitions } from '../../design-system/motion/presets'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { seeded } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import s from './api-keys.module.css'

export type ApiKeyEnvironment = 'live' | 'test'

export interface ApiKey {
  id: string
  name: string
  env: ApiKeyEnvironment
  /** Last four characters of the secret. */
  tail: string
  scopes: string[]
  /** Who made the key. */
  createdBy: string
  created: string
  /** Relative time of the last request, or null when the key has never been used. */
  lastUsed: string | null
  /** Requests in the last 30 days. */
  requests: number
  /** Marks a key that has been quiet long enough to question. */
  stale?: boolean
}

export interface ApiScope {
  value: string
  description: string
}

export interface NewApiKey {
  name: string
  env: ApiKeyEnvironment
  scopes: string[]
}

export interface ApiKeysProps {
  /** Keys shown when the block mounts. */
  keys?: ApiKey[]
  /** Permissions a new key can be given. */
  scopes?: ApiScope[]
  /** Creates the key on your server and resolves with the full secret, shown once. Simulated when omitted. */
  onCreate?: (input: NewApiKey) => Promise<string>
  /** Called after a key is revoked. */
  onRevoke?: (id: string) => void
  /** Name recorded as the creator of new keys. */
  currentUser?: string
}

const sampleScopes: ApiScope[] = [
  { value: 'projects:read', description: 'List projects and their status' },
  { value: 'deploys:write', description: 'Start and roll back deploys' },
  { value: 'invoices:read', description: 'Download invoices and usage' },
  { value: 'members:write', description: 'Invite and remove members' },
]

const sampleKeys: ApiKey[] = [
  { id: 'k1', name: 'Production server', env: 'live', tail: '4f2a', scopes: ['projects:read', 'deploys:write'], createdBy: 'Maya Chen', created: 'Mar 4, 2026', lastUsed: '2 min ago', requests: 1284902 },
  { id: 'k2', name: 'Billing worker', env: 'live', tail: '9c01', scopes: ['invoices:read'], createdBy: 'Sam Okafor', created: 'Jan 18, 2026', lastUsed: '3 hours ago', requests: 48213 },
  { id: 'k3', name: 'Staging', env: 'test', tail: 'd7e3', scopes: ['projects:read', 'deploys:write'], createdBy: 'Maya Chen', created: 'Aug 30, 2026', lastUsed: 'yesterday', requests: 9120 },
  { id: 'k4', name: 'Nightly export', env: 'live', tail: '2b8a', scopes: ['projects:read'], createdBy: 'Dana Reyes', created: 'Nov 2, 2025', lastUsed: '41 days ago', requests: 0, stale: true },
  { id: 'k5', name: 'Local development', env: 'test', tail: '6a55', scopes: ['projects:read', 'invoices:read'], createdBy: 'Priya Natarajan', created: 'Sep 9, 2026', lastUsed: null, requests: 0 },
]

const envLabel: Record<ApiKeyEnvironment, string> = { live: 'Live', test: 'Test' }
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'

/** The one view of a new secret. It is masked the moment the panel starts to leave, so it never lingers in the closing animation. */
function Reveal({ secret, onDone }: { secret: string; onDone: () => void }) {
  const present = useIsPresent()
  return (
    <div className={s.reveal}>
      <div className={s.secretRow}>
        <code className={s.secret} aria-label="Secret key">{present ? secret : '••••••••'}</code>
        {present && <CopyButton value={secret} label="Copy" />}
      </div>
      <div className={s.formFoot}>
        <p className={s.warning}><AlertTriangle size={iconSize.md} aria-hidden="true" /><span>{present ? 'Copy it to your secrets manager now. This secret is shown once.' : 'Secret hidden.'}</span></p>
        <Button type="button" autoFocus onClick={onDone}>Done</Button>
      </div>
    </div>
  )
}

/** API key management: a list of keys with details on demand, a form that unfolds to create one, the secret shown once, and revoke by holding. */
export function ApiKeys({ keys: initialKeys = sampleKeys, scopes = sampleScopes, onCreate, onRevoke, currentUser = 'Maya Chen' }: ApiKeysProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [keys, setKeys] = useState<ApiKey[]>(initialKeys)
  const [open, setOpen] = useState<string | null>(null)
  const [panel, setPanel] = useState<'closed' | 'form' | 'secret'>('closed')
  const [name, setName] = useState('')
  const [env, setEnv] = useState<ApiKeyEnvironment>('test')
  const [chosen, setChosen] = useState<string[]>([scopes[0]?.value ?? ''])
  const [secret, setSecret] = useState('')
  const [fresh, setFresh] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const serial = useRef(1)
  const createRef = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)

  useEffect(() => {
    if (wasOpen.current && panel === 'closed') createRef.current?.focus({ preventScroll: true })
    wasOpen.current = panel !== 'closed'
  }, [panel])

  const close = () => { setPanel('closed'); setSecret(''); setError(''); setName('') }

  const add = (input: NewApiKey, value: string) => {
    const id = `new-${serial.current++}`
    setKeys((list) => [{ id, ...input, tail: value.slice(-4), createdBy: currentUser, created: 'today', lastUsed: null, requests: 0 }, ...list])
    setFresh(id)
    setSecret(value)
    setPanel('secret')
    setStatus(`Key ${input.name} created.`)
  }

  const create = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const input: NewApiKey = { name: name.trim(), env, scopes: scopes.map((x) => x.value).filter((x) => chosen.includes(x)) }
    if (!input.name) return setError('Name the key after the service that will use it.')
    if (!input.scopes.length) return setStatus('Choose at least one scope.')
    setError('')
    if (!onCreate) {
      const random = seeded(serial.current * 7919 + input.name.length)
      return add(input, `sk_${input.env}_${Array.from({ length: 32 }, () => alphabet[Math.floor(random() * alphabet.length)]).join('')}`)
    }
    setBusy(true)
    try {
      add(input, await onCreate(input))
    } catch {
      setError('The key was not created. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const revoke = (key: ApiKey) => {
    setKeys((list) => list.filter((x) => x.id !== key.id))
    setOpen(null)
    setStatus(`${key.name} revoked.`)
    onRevoke?.(key.id)
    // The row and its hold button are gone, so focus goes to the next thing to do.
    window.requestAnimationFrame(() => createRef.current?.focus({ preventScroll: true }))
  }

  const unfold = reduced ? { ...collapse, transition: transitions.instant } : collapse

  return (
    <section className={s.root} data-house="" aria-labelledby={`${uid}-title`}>
      <header className={s.head}>
        <h3 id={`${uid}-title`} className={s.title}>API keys</h3>
        <p className={s.lede}>Keep secrets out of browsers and source control.</p>
      </header>

      <div className={s.bar}>
        <span className={s.count}><strong><InlineCounter value={keys.length} /></strong> active {keys.length === 1 ? 'key' : 'keys'}</span>
        <AnimatePresence initial={false}>
          {panel === 'closed' && (
            <motion.div key="create" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
              <Button ref={createRef} type="button" aria-controls={`${uid}-panel`} aria-expanded="false" onClick={() => setPanel('form')}>
                <span className={s.face}><Plus size={iconSize.md} aria-hidden="true" />Create key</span>
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div id={`${uid}-panel`}>
        <AnimatePresence initial={false}>
          {panel !== 'closed' && (
            <motion.div key="panel" className={s.clip} {...unfold}>
              <div className={s.panel} onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); close() } }}>
                <div className={s.panelHead}>
                  <h4 className={s.panelTitle}>{panel === 'form' ? 'New key' : 'Key created'}</h4>
                  <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Close" onClick={close}><X size={iconSize.md} aria-hidden="true" /></Button>
                </div>
                {panel === 'form' ? (
                  <form className={s.form} onSubmit={create} noValidate>
                    <div className={s.formRow}>
                      <Input label="Key name" placeholder="Billing sync" maxLength={60} readOnly={busy} value={name} autoFocus autoComplete="off" error={error || undefined} onChange={(event) => { setName(event.target.value); setError('') }} />
                      <div className={s.field}>
                        <span className={s.legend} aria-hidden="true">Environment</span>
                        <SegmentedControl label="Environment" value={env} onValueChange={(v) => setEnv(v as ApiKeyEnvironment)} options={[{ value: 'test', label: 'Test' }, { value: 'live', label: 'Live' }]} />
                      </div>
                    </div>
                    <fieldset className={s.scopes}>
                      <legend className={s.legend}>Scopes</legend>
                      {scopes.map((scope) => (
                        <Checkbox key={scope.value} label={scope.value} description={scope.description} checked={chosen.includes(scope.value)} onCheckedChange={(on) => setChosen((list) => (on === true ? [...list, scope.value] : list.filter((x) => x !== scope.value)))} />
                      ))}
                    </fieldset>
                    <div className={s.formFoot}>
                      <p className={s.hint} data-warn={!chosen.length || undefined}>{!chosen.length ? 'Choose at least one scope.' : env === 'test' ? 'Test keys only reach test data.' : 'Live keys act on real data.'}</p>
                      <div className={s.actions}>
                        <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
                        <Button type="submit" loading={busy} disabled={!chosen.length}>Generate key</Button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <Reveal secret={secret} onDone={close} />
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {keys.length ? (
        <ul className={s.list} aria-label="API keys">
          <GlideHighlight hover="[data-row]" className={s.glide} />
          <AnimatePresence initial={false}>
            {keys.map((key) => {
              const expanded = open === key.id
              return (
                <motion.li key={key.id} className={s.item} data-open={expanded || undefined} data-fresh={fresh === key.id || undefined} {...unfold}>
                  {/* reuse-ok: the whole key row is one disclosure hit area */}
                  <button type="button" className={s.row} data-row="" aria-expanded={expanded} aria-controls={`${uid}-${key.id}`} onClick={() => setOpen(expanded ? null : key.id)}>
                    <span className={s.identity}>
                      <span className={s.nameLine}>
                        <span className={s.name}>{key.name}</span>
                        <Badge size="sm" tone={key.env === 'live' ? 'success' : 'neutral'}>{envLabel[key.env]}</Badge>
                      </span>
                      <code className={s.prefix}>sk_{key.env}_••••{key.tail}</code>
                    </span>
                    <span className={s.scopeChips}>
                      {key.scopes.map((scope) => <code key={scope}>{scope}</code>)}
                    </span>
                    <span className={s.used}>
                      <span className={s.usedLine} data-stale={key.stale || undefined}>
                        {key.stale && <AlertTriangle size={iconSize.sm} aria-hidden="true" />}
                        {key.lastUsed ? `Used ${key.lastUsed}` : 'Never used'}
                      </span>
                      <span className={s.created}>Created {key.created}</span>
                    </span>
                    <ChevronDown className={s.chevron} size={iconSize.md} aria-hidden="true" />
                  </button>
                  <div id={`${uid}-${key.id}`}>
                    <AnimatePresence initial={false}>
                      {expanded && (
                        <motion.div className={s.clip} role="region" aria-label={`${key.name} details`} {...unfold}>
                          <div className={s.detail}>
                            <dl className={s.facts}>
                              <div>
                                <dt>Created by</dt>
                                <dd className={s.person}><Avatar size="sm" name={key.createdBy} src={v2Avatar(key.createdBy)} aria-hidden="true" />{key.createdBy}</dd>
                              </div>
                              <div>
                                <dt>Requests, 30 days</dt>
                                <dd>{key.requests.toLocaleString('en-US')}</dd>
                              </div>
                              <div>
                                <dt>Scopes</dt>
                                <dd className={s.scopeText}>{key.scopes.join(', ')}</dd>
                              </div>
                            </dl>
                            <div className={s.revoke}>
                              <p className={s.hint}>Requests signed with this key fail as soon as it is revoked.</p>
                              <HoldToConfirm tone="danger" size="sm" label="Hold to revoke" holdingLabel="Keep holding" confirmedLabel="Revoked" onConfirm={() => revoke(key)} />
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      ) : (
        <div className={s.empty}>
          <KeyRound size={iconSize.xl} aria-hidden="true" />
          <p className={s.emptyTitle}>No keys yet</p>
          <p className={s.hint}>Create a test key to make your first request.</p>
        </div>
      )}
      <p className={s.sr} role="status" aria-live="polite">{status}</p>
    </section>
  )
}
