'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AlertTriangle, ChevronDown, Plus } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { collapse, transitions } from '../../design-system/motion/presets'
import { duration } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { seeded } from '../../utilities/cx'
import s from './api-keys.module.css'

type Env = 'live' | 'test'
interface ApiKey { id: string; name: string; env: Env; tail: string; scopes: string[]; used: string; created: string; stale?: boolean }

const allScopes = ['payments:write', 'customers:read', 'invoices:write', 'reports:read']
const initial: ApiKey[] = [
  { id: 'k1', name: 'Production server', env: 'live', tail: '4f2a', scopes: ['payments:write', 'customers:read', 'invoices:write'], used: 'Used 2 min ago', created: 'Created Mar 4, 2026' },
  { id: 'k2', name: 'Billing worker', env: 'live', tail: '9c01', scopes: ['invoices:write', 'reports:read'], used: 'Used 3 hours ago', created: 'Created Jan 18, 2026' },
  { id: 'k3', name: 'Staging', env: 'test', tail: 'd7e3', scopes: ['payments:write', 'customers:read'], used: 'Used yesterday', created: 'Created Aug 30, 2026' },
  { id: 'k4', name: 'Analytics export', env: 'live', tail: '2b8a', scopes: ['reports:read'], used: 'Used 41 days ago', created: 'Created Nov 2, 2025', stale: true },
  { id: 'k5', name: 'Local development', env: 'test', tail: '6a55', scopes: allScopes, used: 'Never used', created: 'Created Sep 9, 2026' },
]
const HOLD_MS = Math.round(duration.considered * 4000)

/** Press and hold (pointer, Enter or Space) for a moment to confirm. A stray click does nothing. */
function HoldToRevoke({ name, onConfirm }: { name: string; onConfirm: () => void }) {
  const reduced = useReducedMotion()
  const [holding, setHolding] = useState(false)
  const done = useRef(onConfirm)
  const hint = useId()
  useEffect(() => { done.current = onConfirm })
  useEffect(() => {
    if (!holding) return
    const id = window.setTimeout(() => { setHolding(false); done.current() }, HOLD_MS)
    return () => window.clearTimeout(id)
  }, [holding])
  const key = (e: KeyboardEvent<HTMLButtonElement>) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); setHolding(true) } }
  return (
    <>
      <button
        type="button"
        className={s.hold}
        aria-describedby={hint}
        aria-label={`Hold to revoke ${name}`}
        onPointerDown={(e) => { if (e.button === 0) setHolding(true) }}
        onPointerUp={() => setHolding(false)}
        onPointerLeave={() => setHolding(false)}
        onPointerCancel={() => setHolding(false)}
        onKeyDown={key}
        onKeyUp={() => setHolding(false)}
        onBlur={() => setHolding(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <motion.span className={s.holdFill} initial={false} animate={{ scaleX: holding ? 1 : 0 }} transition={reduced ? { duration: 0 } : holding ? { duration: HOLD_MS / 1000, ease: 'linear' } : { duration: duration.fast }} />
        <span className={s.holdLabel}>{holding ? 'Keep holding' : 'Hold to revoke'}</span>
      </button>
      <span id={hint} className={s.sr}>Hold for about a second to revoke. Requests using this key will fail.</span>
    </>
  )
}

/** API key management: create keys with scopes, see each secret once, and revoke with hold to confirm. All keys are simulated. */
export function ApiKeys() {
  const reduced = useReducedMotion()
  const uid = useId()
  const [keys, setKeys] = useState<ApiKey[]>(initial)
  const [open, setOpen] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [env, setEnv] = useState<Env>('live')
  const [scopes, setScopes] = useState<string[]>(['reports:read'])
  const [secret, setSecret] = useState('')
  const [status, setStatus] = useState('')
  const [serial, setSerial] = useState(1)
  const createRef = useRef<HTMLButtonElement>(null)
  const wasCreating = useRef(false)

  useEffect(() => {
    if (wasCreating.current && !creating) createRef.current?.focus({ preventScroll: true })
    wasCreating.current = creating
  }, [creating])

  const toggleScope = (scope: string) => setScopes((list) => (list.includes(scope) ? list.filter((x) => x !== scope) : [...list, scope]))
  const create = (e: FormEvent) => {
    e.preventDefault()
    const label = name.trim()
    if (!label || !scopes.length) return
    const rand = seeded(serial * 7919)
    const body = Array.from({ length: 24 }, () => Math.floor(rand() * 16).toString(16)).join('')
    const value = `sk_${env}_${body}`
    setSerial(serial + 1)
    setKeys((list) => [{ id: `n${serial}`, name: label, env, tail: value.slice(-4), scopes: allScopes.filter((x) => scopes.includes(x)), used: 'Never used', created: 'Created today' }, ...list])
    setSecret(value)
    setStatus(`Key ${label} created.`)
    setName('')
    setCreating(false)
  }
  const revoke = (k: ApiKey) => {
    setKeys((list) => list.filter((x) => x.id !== k.id))
    setOpen(null)
    setStatus(`${k.name} revoked.`)
  }
  return (
    <section className={s.root} aria-labelledby={`${uid}-t`}>
      <h3 id={`${uid}-t`} className={s.title}>API keys</h3>
      <p className={s.sub}>Keep secrets out of browsers and source control.</p>
      <div className={s.bar}>
        <span className={s.count}><strong><InlineCounter value={keys.length} /></strong> active {keys.length === 1 ? 'key' : 'keys'}</span>
        <Button ref={createRef} aria-expanded={creating} aria-controls={`${uid}-form`} onClick={() => { setCreating(!creating); setSecret('') }}>
          <Plus size={16} aria-hidden="true" />Create key
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {creating && (
          <motion.div id={`${uid}-form`} style={{ overflow: 'hidden' }} {...(reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } } : collapse)}>
            <form className={s.form} onSubmit={create} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setCreating(false) } }}>
              <div className={s.field}>
                <label className={s.legend} htmlFor={`${uid}-name`}>Name</label>
                <input id={`${uid}-name`} className={s.input} aria-label="Key name" placeholder="What is this key for?" value={name} onChange={(e) => setName(e.target.value)} autoFocus autoComplete="off" />
              </div>
              <div className={s.field}>
                <span className={s.legend}>Environment</span>
                <div><SegmentedControl label="Environment" value={env} onValueChange={(v) => setEnv(v as Env)} options={[{ value: 'live', label: 'Live' }, { value: 'test', label: 'Test' }]} /></div>
              </div>
              <fieldset className={s.field}>
                <legend className={s.legend}>Scopes</legend>
                <div className={s.scopes}>
                  {allScopes.map((scope) => <button key={scope} type="button" className={s.scopeBtn} aria-pressed={scopes.includes(scope)} onClick={() => toggleScope(scope)}>{scope}</button>)}
                </div>
              </fieldset>
              <div className={s.formActions}>
                <Button type="submit" disabled={!name.trim() || !scopes.length}>Create</Button>
                <Button type="button" variant="secondary" onClick={() => setCreating(false)}>Cancel</Button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
      {secret && !creating && (
        <motion.div key="secret" initial={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
          <div className={s.secret}>
            <span>Copy this key now. It is shown once.</span>
            <div className={s.secretRow}><code>{secret}</code><CopyButton value={secret} /></div>
            <div><Button size="sm" variant="secondary" onClick={() => setSecret('')}>Done</Button></div>
          </div>
        </motion.div>
      )}

      <ul className={s.list} aria-label="Keys">
        <AnimatePresence initial={false} mode="popLayout">
          {keys.map((k) => {
            const expanded = open === k.id
            return (
              <motion.li key={k.id} className={s.item} layout="position" initial={reduced ? { opacity: 0 } : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.layout}>
                <button type="button" className={s.rowBtn} aria-expanded={expanded} aria-controls={`${uid}-${k.id}`} onClick={() => setOpen(expanded ? null : k.id)}>
                  <span>
                    <span className={s.nameLine}><span className={s.name}>{k.name}</span><span className={s.env} data-env={k.env}>{k.env === 'live' ? 'Live' : 'Test'}</span></span>
                    <span className={s.prefix}>sk_{k.env}_••••{k.tail}</span>
                  </span>
                  <span className={s.chips}>{k.scopes.map((x) => <span key={x} className={s.chip}>{x}</span>)}</span>
                  <span className={s.meta}>
                    <span className={k.stale ? s.stale : undefined}>{k.stale && <AlertTriangle size={13} aria-hidden="true" />}{k.used}</span>
                    <span>{k.created}</span>
                  </span>
                  <ChevronDown className={s.chev} size={16} aria-hidden="true" />
                </button>
                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.div id={`${uid}-${k.id}`} role="region" aria-label={`${k.name} details`} style={{ overflow: 'hidden' }} {...(reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } } : collapse)}>
                      <div className={s.detail}>
                        <dl className={s.facts}>
                          <dt>Environment</dt><dd>{k.env === 'live' ? 'Live' : 'Test'}</dd>
                          <dt>Scopes</dt><dd>{k.scopes.length} of {allScopes.length}</dd>
                          <dt>Last activity</dt><dd>{k.used.replace('Used ', '') === 'Never used' ? 'None' : k.used.replace('Used ', '')}</dd>
                        </dl>
                        <HoldToRevoke name={k.name} onConfirm={() => revoke(k)} />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      {!keys.length && <p className={s.empty}>No keys yet. Create one to start making requests.</p>}
      <p className={s.sr} role="status" aria-live="polite">{status}</p>
    </section>
  )
}
