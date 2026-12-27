'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AlertTriangle, ChevronDown, Plus } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { iconSize, duration } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { seeded } from '../../utilities/cx'
import s from './api-keys.module.css'

type Env = 'live' | 'test'
interface ApiKey { id: string; name: string; env: Env; tail: string; scopes: string[]; lastCall: string; issued: string; stale?: string }

const allScopes = ['stock:read', 'orders:write', 'climate:read', 'labels:print']
const envName: Record<Env, string> = { live: 'Live', test: 'Trial' }
const envHint: Record<Env, string> = { live: 'Real orders and stock levels', test: 'Practice data only' }
const envs: Env[] = ['live', 'test']
const initial: ApiKey[] = [
  { id: 'k1', name: 'Potting shed tablet', env: 'live', tail: '7c3e', scopes: ['stock:read', 'orders:write', 'labels:print'], lastCall: '4 minutes ago', issued: '9 Mar 2026' },
  { id: 'k2', name: 'Seed catalogue sync', env: 'live', tail: 'b410', scopes: ['stock:read', 'orders:write'], lastCall: '5 hours ago', issued: '21 Jan 2026' },
  { id: 'k3', name: 'Greenhouse climate logger', env: 'live', tail: '08fd', scopes: ['climate:read'], lastCall: 'this morning', issued: '2 Jun 2026' },
  { id: 'k4', name: 'Trial bench scanner', env: 'test', tail: 'e92a', scopes: ['stock:read', 'labels:print'], lastCall: 'yesterday', issued: '30 Aug 2026' },
  { id: 'k5', name: 'Plant label printer', env: 'live', tail: '15d6', scopes: ['labels:print'], lastCall: '52 days ago', issued: '14 Nov 2025', stale: 'Quiet for 52 days' },
]
const HOLD_MS = Math.round(duration.considered * 4000)

/** Press and hold (pointer, Enter or Space) for about a second to confirm. A stray click does nothing. The fill runs in CSS. */
function HoldToRevoke({ name, onConfirm }: { name: string; onConfirm: () => void }) {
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
        data-holding={holding || undefined}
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
        <span className={s.holdFill} aria-hidden="true" />
        <span className={s.holdLabel}>{holding ? 'Keep holding' : 'Hold to revoke'}</span>
      </button>
      <span id={hint} className={s.sr}>Hold for about a second to revoke. Anything using this key stops working.</span>
    </>
  )
}

/** Access keys for a nursery's stock service, sorted into one panel per environment. Each key is a cell with its scopes as a compact list and a Manage disclosure. Creating a key is a footer action, a new secret is shown once, and a key is revoked by holding. All keys are simulated. */
export function ApiKeys() {
  const reduced = useReducedMotion()
  const uid = useId()
  const [keys, setKeys] = useState<ApiKey[]>(initial)
  const [open, setOpen] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [env, setEnv] = useState<Env>('live')
  const [scopes, setScopes] = useState<string[]>(['stock:read'])
  const [secret, setSecret] = useState('')
  const [status, setStatus] = useState('')
  const [serial, setSerial] = useState(1)
  const createRef = useRef<HTMLButtonElement>(null)
  const wasCreating = useRef(false)
  const fold = reduced ? { ...fade, transition: transitions.instant, exit: { opacity: 0, transition: transitions.instant } } : collapse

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
    const value = `gk_${env}_${body}`
    setSerial(serial + 1)
    setKeys((list) => [{ id: `n${serial}`, name: label, env, tail: value.slice(-4), scopes: allScopes.filter((x) => scopes.includes(x)), lastCall: 'no calls yet', issued: 'today' }, ...list])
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
    <section className={s.root} data-house="" aria-labelledby={`${uid}-t`}>
      <header className={s.head}>
        <h3 id={`${uid}-t`} className={s.title}>Stock service keys</h3>
        <span className={s.count}><strong><InlineCounter value={keys.length} /></strong> active {keys.length === 1 ? 'key' : 'keys'}</span>
      </header>

      {envs.map((group) => {
        const mine = keys.filter((k) => k.env === group)
        return (
          <div key={group} className={s.group}>
            <div className={s.groupHead}>
              <h4 className={s.groupTitle}><span className={s.swatch} data-env={group} aria-hidden="true" />{envName[group]} keys</h4>
              <span className={s.groupHint}>{envHint[group]}</span>
              <span className={s.groupTally}>{mine.length}</span>
            </div>
            <ul className={s.cells} aria-label={`${envName[group]} keys`}>
              <AnimatePresence initial={false} mode="popLayout">
                {mine.map((k) => {
                  const expanded = open === k.id
                  return (
                    <motion.li key={k.id} className={s.cell} layout="position" initial={reduced ? { opacity: 0 } : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.layout}>
                      <div className={s.cellTop}>
                        <span className={s.name}>{k.name}</span>
                        <Button type="button" variant="ghost" size="sm" className={s.manage} aria-expanded={expanded} aria-controls={`${uid}-${k.id}`} aria-label={`Manage ${k.name}`} onClick={() => setOpen(expanded ? null : k.id)}>
                          <span>Manage</span><ChevronDown className={s.chev} size={iconSize.sm} aria-hidden="true" />
                        </Button>
                      </div>
                      <code className={s.prefix}>gk_{k.env}_••••{k.tail}</code>
                      <ul className={s.scopeList} aria-label="Scopes">
                        {k.scopes.map((sc) => <li key={sc}>{sc}</li>)}
                      </ul>
                      <p className={s.when}>Last call {k.lastCall}. Issued {k.issued}.</p>
                      {k.stale && <p className={s.stale}><AlertTriangle size={iconSize.sm} aria-hidden="true" />{k.stale}</p>}
                      <AnimatePresence initial={false}>
                        {expanded && (
                          <motion.div id={`${uid}-${k.id}`} role="region" aria-label={`${k.name} details`} className={s.clip} {...fold}>
                            <div className={s.detail}>
                              <dl className={s.facts}>
                                <div><dt>Environment</dt><dd>{envName[k.env]}</dd></div>
                                <div><dt>Scopes</dt><dd>{k.scopes.length} of {allScopes.length}</dd></div>
                                <div><dt>Last call</dt><dd>{k.lastCall}</dd></div>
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
            {!mine.length && <p className={s.empty}>No {envName[group].toLowerCase()} keys. {group === 'live' ? 'Create one so the first tool can read your stock.' : 'Create a trial key to try a tool safely.'}</p>}
          </div>
        )
      })}

      {secret && !creating && (
        <motion.div key="secret" className={s.secretWrap} initial={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
          <div className={s.secret}>
            <span>Copy this key now. It is shown once.</span>
            <div className={s.secretRow}><code>{secret}</code><CopyButton value={secret} /></div>
            <div><Button size="sm" variant="secondary" onClick={() => setSecret('')}>Done</Button></div>
          </div>
        </motion.div>
      )}

      <AnimatePresence initial={false}>
        {creating && (
          <motion.div id={`${uid}-form`} className={s.clip} {...fold}>
            <form className={s.form} onSubmit={create} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setCreating(false) } }}>
              <div className={s.field}>
                <label className={s.legend} htmlFor={`${uid}-name`}>Name</label>
                <input id={`${uid}-name`} className={s.input} aria-label="Key name" placeholder="Which tool will use it?" value={name} onChange={(e) => setName(e.target.value)} autoFocus autoComplete="off" />
              </div>
              <div className={s.field}>
                <span className={s.legend}>Environment</span>
                <div><SegmentedControl label="Environment" value={env} onValueChange={(v) => setEnv(v as Env)} options={[{ value: 'live', label: 'Live' }, { value: 'test', label: 'Trial' }]} /></div>
              </div>
              <div className={s.field} data-wide="" role="group" aria-labelledby={`${uid}-scopes`}>
                <span id={`${uid}-scopes`} className={s.legend}>Scopes</span>
                <div className={s.scopes}>
                  {allScopes.map((scope) => <button key={scope} type="button" className={s.scopeBtn} aria-pressed={scopes.includes(scope)} onClick={() => toggleScope(scope)}>{scope}</button>)}
                </div>
              </div>
              <div className={s.formActions}>
                <Button type="submit" size="sm" disabled={!name.trim() || !scopes.length}>Create</Button>
                <Button type="button" size="sm" variant="secondary" onClick={() => setCreating(false)}>Cancel</Button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className={s.foot}>
        <p className={s.note}>Store keys on the shed server only. Never paste one into a page or a shared sheet.</p>
        <Button ref={createRef} size="sm" aria-expanded={creating} aria-controls={`${uid}-form`} onClick={() => { setCreating(!creating); setSecret('') }}>
          <Plus size={iconSize.md} aria-hidden="true" />Create key
        </Button>
      </footer>
      <p className={s.sr} role="status" aria-live="polite">{status}</p>
    </section>
  )
}
