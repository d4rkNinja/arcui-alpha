'use client'
import { ArrowLeftRight, Check, Eye, EyeOff, KeyRound, Lock, Pencil, Plus, Rocket, Search, Trash2, TriangleAlert, Upload } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { Input } from '../../components/inputs/input/input'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { Switch } from '../../components/inputs/switch/switch'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { describeEnvLines, envNames, fingerprint, isEnvKey, parseEnvLines, SAMPLE_DOTENV, VARIABLES, type EnvLine, type EnvName, type EnvVariable } from './env-variables-data'
import s from './env-variables.module.css'

export { parseEnv, envNames, VARIABLES, SAMPLE_DOTENV } from './env-variables-data'
export type { EnvName, EnvVariable } from './env-variables-data'

export type EnvVariablesProps = {
  /** Rows in any order. A key can appear on several rows as long as each environment is covered at most once. */
  variables?: EnvVariable[]
  /** Name of the app the settings belong to, shown in the header. */
  project?: string
  /** Text the paste area starts with when Import .env opens. Pass an empty string for a blank area. */
  sampleDotenv?: string
  /** Heading text. */
  title?: string
  /** Called with every row after each add, import, edit, removal, scope change or copy between environments. */
  onChange?: (variables: EnvVariable[]) => void
  /** Called when Redeploy is pressed with the environments that changed. Return a promise to keep the button pending. */
  onRedeploy?: (environments: EnvName[]) => void | Promise<void>
  /** Name stamped on rows changed here. */
  currentUser?: string
  /** Class on the root section. */
  className?: string
}

const MASK = '••••••••••••'
const listNames = (names: string[]) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** Merge rows that hold the same key and value, drop rows with no environment, and keep a stable order. */
function normalize(rows: EnvVariable[]): EnvVariable[] {
  const out: EnvVariable[] = []
  for (const row of rows) {
    if (!row.environments.length) continue
    const twin = out.find((o) => o.key === row.key && o.value === row.value && o.sensitive === row.sensitive)
    if (twin) twin.environments = envNames.filter((e) => twin.environments.includes(e) || row.environments.includes(e))
    else out.push({ ...row, environments: envNames.filter((e) => row.environments.includes(e)) })
  }
  const first = new Map<string, number>()
  out.forEach((o, i) => { if (!first.has(o.key)) first.set(o.key, i) })
  return out.sort((a, b) => (first.get(a.key) ?? 0) - (first.get(b.key) ?? 0) || envNames.indexOf(a.environments[0]) - envNames.indexOf(b.environments[0]))
}

/** Height and fade for anything that opens or closes; reduced motion lands at once. */
function useUnfold() {
  const reduced = useReducedMotion()
  return reduced ? { ...collapse, transition: transitions.instant } : collapse
}

/** One checkbox per environment, each in a pill. In the table the names are carried by the column heads. */
function EnvScopes({ value, onToggle, label, grid }: { value: EnvName[]; onToggle: (e: EnvName) => void; label: (e: EnvName) => string; grid?: boolean }) {
  const uid = useId()
  return (
    <div className={s.scopes} data-grid={grid || undefined}>
      {envNames.map((e) => (
        <label key={e} className={s.scope} data-on={value.includes(e) || undefined} htmlFor={`${uid}-${e}`}>
          <Checkbox id={`${uid}-${e}`} aria-label={label(e)} checked={value.includes(e)} onCheckedChange={() => onToggle(e)} />
          <span className={s.scopeText}>{e}</span>
        </label>
      ))}
    </div>
  )
}

function Note({ show, children }: { show: boolean; children: ReactNode }) {
  const unfold = useUnfold()
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div className={s.clip} {...unfold}>
          <div className={s.note} role="alert"><TriangleAlert size={iconSize.sm} aria-hidden="true" />{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

type RowProps = {
  row: EnvVariable
  glow: boolean
  toggle: (row: EnvVariable, env: EnvName) => 'ok' | 'conflict' | 'last'
  reassign: (row: EnvVariable, env: EnvName) => void
  save: (row: EnvVariable, value: string) => void
  remove: (row: EnvVariable) => void
  say: (text: string) => void
}

function Row({ row, glow, toggle, reassign, save, remove, say }: RowProps) {
  const reduced = useReducedMotion()
  const unfold = useUnfold()
  const uid = useId()
  const [revealed, setRevealed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState<EnvName | null>(null)
  const editButton = useRef<HTMLButtonElement>(null)

  const open = () => { setDraft(row.sensitive ? '' : row.value); setError(''); setEditing(true) }
  const close = () => { setEditing(false); setError(''); editButton.current?.focus() }
  const commit = () => {
    if (!draft.trim()) return setError('Enter a value.')
    save(row, draft)
    setRevealed(false)
    close()
  }
  const editKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); close() }
    else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit() }
  }
  const flip = (env: EnvName) => {
    const result = toggle(row, env)
    setConflict(result === 'conflict' ? env : null)
    setError(result === 'last' ? 'Keep at least one environment, or remove the variable.' : '')
  }

  return (
    <motion.div role="presentation" className={s.clip} data-row="" {...unfold}>
      <div className={s.item} data-glow={glow || undefined}>
        <div role="row" className={s.rowGrid}>
          <div role="rowheader" className={s.keyCell}>
            <span className={s.key}><KeyRound size={iconSize.sm} aria-hidden="true" />{row.key}</span>
            <span className={s.meta}>Updated {row.updated} by {row.updatedBy}</span>
          </div>
          <div role="cell" className={s.valueCell}>
            <span className={s.valueSlot}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={revealed ? 'value' : 'mask'} className={cx(s.value, !revealed && s.masked)} {...fade} transition={reduced ? transitions.instant : fade.transition}>
                  {revealed ? row.value : <><span aria-hidden="true">{MASK}</span><span className={s.srOnly}>{row.sensitive ? 'Secret value, cannot be read back' : 'Concealed value'}</span></>}
                </motion.span>
              </AnimatePresence>
            </span>
            {row.sensitive ? (
              <span className={s.sensitive}><Lock size={iconSize.xs} aria-hidden="true" />Sensitive</span>
            ) : (
              <span className={s.valueActions}>
                {revealed && <CopyButton iconOnly variant="plain" size="sm" value={row.value} label={`Copy ${row.key}`} onCopied={() => say(`${row.key} copied`)} />}
                <Button type="button" variant="ghost" size="sm" iconOnly aria-pressed={revealed} aria-label={`${revealed ? 'Conceal' : 'Show'} ${row.key}`} onClick={() => setRevealed(!revealed)}>
                  {revealed ? <EyeOff size={iconSize.md} aria-hidden="true" /> : <Eye size={iconSize.md} aria-hidden="true" />}
                </Button>
              </span>
            )}
          </div>
          <div role="cell" className={s.envCell}><EnvScopes grid value={row.environments} onToggle={flip} label={(e) => `${row.key} in ${e}`} /></div>
          <div role="cell" className={s.editCell}>
            <Button ref={editButton} type="button" variant="ghost" size="sm" iconOnly aria-label={`Edit ${row.key}`} aria-expanded={editing} aria-controls={`${uid}-edit`} onClick={() => (editing ? close() : open())}>
              <Pencil size={iconSize.md} aria-hidden="true" />
            </Button>
          </div>
        </div>
        <Note show={!!conflict}>
          <span>{row.key} already has another value in {conflict}.</span>
          <span className={s.noteActions}>
            <Button type="button" variant="secondary" size="xs" onClick={() => { if (conflict) reassign(row, conflict); setConflict(null) }}>Use this value</Button>
            <Button type="button" variant="ghost" size="xs" onClick={() => setConflict(null)}>Keep the other</Button>
          </span>
        </Note>
        <Note show={!!error && !editing}>{error}</Note>
        <div id={`${uid}-edit`}>
          <AnimatePresence initial={false}>
            {editing && (
              <motion.div className={s.clip} {...unfold}>
                <div className={s.editor}>
                  <Input label={row.sensitive ? `New value for ${row.key}` : `Value for ${row.key}`} value={draft} autoFocus autoComplete="off" spellCheck={false} error={error || undefined} placeholder={row.sensitive ? 'The saved value stays hidden' : ''} onChange={(e) => { setDraft(e.target.value); setError('') }} onKeyDown={editKey} />
                  <div className={s.editorActions}>
                    <Button type="button" variant="ghost" size="sm" className={s.removeButton} onClick={() => { remove(row) }}><span className={s.face}><Trash2 size={iconSize.sm} aria-hidden="true" />Remove</span></Button>
                    <span className={s.actionPair}>
                      <Button type="button" variant="ghost" size="sm" onClick={close}>Cancel</Button>
                      <Button type="button" variant="secondary" size="sm" onClick={commit}>Save</Button>
                    </span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  )
}

/** Environment variables and secrets: masked values, per-environment scope, .env import with a per-line preview, a comparison by fingerprint and a redeploy banner. */
export function EnvVariables({ variables = VARIABLES, project = 'northline-storefront', sampleDotenv = SAMPLE_DOTENV, title = 'Environment variables', currentUser = 'Maya Chen', onChange, onRedeploy, className }: EnvVariablesProps) {
  const reduced = useReducedMotion()
  const unfold = useUnfold()
  const uid = useId()
  const [rows, setRows] = useState<EnvVariable[]>(() => normalize(variables.map((v) => ({ ...v }))))
  const [query, setQuery] = useState('')
  const [view, setView] = useState('variables')
  const [panel, setPanel] = useState<'add' | 'import' | null>(null)
  const [pending, setPending] = useState<EnvName[]>([])
  const [deploy, setDeploy] = useState<ButtonStatus>('idle')
  const [glow, setGlow] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [addKey, setAddKey] = useState('')
  const [addValue, setAddValue] = useState('')
  const [addSensitive, setAddSensitive] = useState(false)
  const [addEnvs, setAddEnvs] = useState<EnvName[]>(['Local', 'Staging'])
  const [tried, setTried] = useState(false)
  const [paste, setPaste] = useState(sampleDotenv)
  const [importEnvs, setImportEnvs] = useState<EnvName[]>(['Local', 'Staging'])
  const [importSensitive, setImportSensitive] = useState(false)
  const [a, setA] = useState<EnvName>('Staging')
  const [b, setB] = useState<EnvName>('Live')
  const [matching, setMatching] = useState(false)
  const seq = useRef(100)
  const later = useTimeout()
  const clearGlow = useTimeout()
  const finish = useTimeout()
  const addButton = useRef<HTMLButtonElement>(null)
  const rootRef = useRef<HTMLElement>(null)
  const [removed, setRemoved] = useState<{ row: EnvVariable; index: number } | null>(null)
  const forgetRemoved = useTimeout()
  const importButton = useRef<HTMLButtonElement>(null)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const apply = (next: EnvVariable[], envs: EnvName[], glowKeys: string[], text: string) => {
    const clean = normalize(next)
    setRows(clean)
    onChange?.(clean)
    setPending((p) => envNames.filter((e) => p.includes(e) || envs.includes(e)))
    setDeploy('idle')
    // Glow follows rows by key because merging can change ids.
    if (glowKeys.length) { setGlow(glowKeys); clearGlow(() => setGlow([]), 1800) }
    setNote(text)
  }
  const newId = () => { seq.current += 1; return `env-${seq.current}` }
  const stamp = { updated: 'just now', updatedBy: currentUser }

  const toggle: RowProps['toggle'] = (row, env) => {
    if (row.environments.includes(env)) {
      if (row.environments.length === 1) return 'last'
      apply(rows.map((r) => (r.id === row.id ? { ...r, environments: r.environments.filter((e) => e !== env), ...stamp } : r)), [env], [], `${row.key} turned off for ${env}`)
      return 'ok'
    }
    if (rows.some((r) => r.id !== row.id && r.key === row.key && r.environments.includes(env))) return 'conflict'
    apply(rows.map((r) => (r.id === row.id ? { ...r, environments: [...r.environments, env], ...stamp } : r)), [env], [], `${row.key} turned on for ${env}`)
    return 'ok'
  }
  const reassign: RowProps['reassign'] = (row, env) =>
    apply(rows.map((r) => (r.id === row.id ? { ...r, environments: [...r.environments, env], ...stamp } : r.key === row.key ? { ...r, environments: r.environments.filter((e) => e !== env) } : r)), [env], [row.key], `${row.key} in ${env} now uses this value`)
  const save: RowProps['save'] = (row, value) => apply(rows.map((r) => (r.id === row.id ? { ...r, value, ...stamp } : r)), row.environments, [row.key], `${row.key} saved`)
  const remove: RowProps['remove'] = (row) => {
    setRemoved({ row, index: rows.indexOf(row) })
    forgetRemoved(() => {
      // Move focus out before the Undo bar leaves.
      if (rootRef.current?.querySelector('[data-undo]')?.contains(document.activeElement)) searchField()?.focus({ preventScroll: true })
      setRemoved(null)
    }, 8000)
    apply(rows.filter((r) => r.id !== row.id), row.environments, [], `${row.key} removed`)
  }
  const undoRemove = () => {
    if (!removed) return
    const next = [...rows]
    next.splice(Math.min(removed.index, next.length), 0, removed.row)
    setRemoved(null)
    apply(next, removed.row.environments, [removed.row.key], `${removed.row.key} restored`)
    searchField()?.focus({ preventScroll: true })
  }
  const searchField = () => rootRef.current?.querySelector<HTMLInputElement>('input[type="search"]')

  const closePanel = () => {
    const opener = panel === 'add' ? addButton : importButton
    setPanel(null)
    setTried(false)
    opener.current?.focus()
  }
  const keyError = !addKey ? 'Enter a key.' : !isEnvKey(addKey) ? 'Use letters, numbers and underscores. Do not start with a number.' : ''
  const taken = addEnvs.filter((e) => rows.some((r) => r.key === addKey && r.environments.includes(e)))
  const envError = !addEnvs.length ? 'Pick at least one environment.' : taken.length ? `${addKey} already exists in ${listNames(taken)}.` : ''
  const valueError = !addValue ? 'Enter a value.' : ''
  const submitAdd = () => {
    setTried(true)
    if (keyError || envError || valueError) {
      // The errors render first, then focus moves to the first field that has one.
      window.requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus())
      return
    }
    apply([...rows, { id: newId(), key: addKey, value: addValue, environments: addEnvs, sensitive: addSensitive, ...stamp }], addEnvs, [addKey], `${addKey} added`)
    setAddKey(''); setAddValue(''); setAddSensitive(false)
    closePanel()
  }

  const parsed = useMemo(() => parseEnvLines(paste), [paste])
  const lines = useMemo(() => describeEnvLines(paste), [paste])
  const skipped = parsed.skipped + parsed.bad.length
  const replaces = (key: string) => importEnvs.filter((e) => rows.some((r) => r.key === key && r.environments.includes(e)))
  const describe = (line: EnvLine) => {
    if (line.state === 'invalid') return { tone: 'danger', text: /^\d/.test(line.key) ? 'Keys cannot start with a number, skipped' : 'Not a KEY=value line, skipped' }
    if (line.state === 'duplicate') return { tone: 'warning', text: `Line ${line.winner} sets it again, skipped` }
    const over = replaces(line.key)
    return over.length ? { tone: 'warning', text: `Replaces the ${listNames(over)} value` } : { tone: 'new', text: 'New' }
  }
  const submitImport = () => {
    if (!parsed.ok.length || !importEnvs.length) return
    let next = rows.map((r) => ({ ...r, environments: [...r.environments] }))
    for (const [key, value] of parsed.ok) {
      next = next.map((r) => (r.key === key ? { ...r, environments: r.environments.filter((e) => !importEnvs.includes(e)) } : r))
      next.push({ id: newId(), key, value, environments: [...importEnvs], sensitive: importSensitive, ...stamp })
    }
    apply(next, importEnvs, parsed.ok.map(([k]) => k), `${parsed.ok.length} variables imported`)
    closePanel()
  }

  const redeploy = async () => {
    const envs = pending
    setDeploy('loading')
    setNote(`Redeploying ${listNames(envs)}`)
    try {
      if (onRedeploy) await onRedeploy(envs)
      else await new Promise<void>((resolve) => later(resolve, 1100))
      if (!alive.current) return
      setDeploy('success')
      setNote(`Redeployed ${listNames(envs)}`)
      finish(() => {
        // The banner is about to leave, so focus moves out of it first.
        if (rootRef.current?.querySelector(`.${s.banner}`)?.contains(document.activeElement)) searchField()?.focus({ preventScroll: true })
        setPending([])
        setDeploy('idle')
      }, 1800)
    } catch {
      if (!alive.current) return
      setDeploy('error')
      setNote('Redeploy failed. Your changes are still waiting.')
    }
  }

  const needle = query.trim().toLowerCase()
  const visible = rows.filter((r) => r.key.toLowerCase().includes(needle))
  const keys = [...new Set(rows.map((r) => r.key))]
  const find = (key: string, env: EnvName) => rows.find((r) => r.key === key && r.environments.includes(env))
  const compared = [...keys].sort().map((key) => {
    const from = find(key, a), to = find(key, b)
    const state = from && to ? (from.value === to.value ? 'same' : 'different') : from ? 'missing' : to ? 'extra' : 'none'
    return { key, from, to, state }
  }).filter((r) => r.state !== 'none')
  const count = (state: string) => compared.filter((r) => r.state === state).length
  const shown = compared.filter((r) => r.key.toLowerCase().includes(needle) && (matching || r.state !== 'same'))
  const copyAcross = (key: string) => {
    const from = find(key, a)
    if (!from) return
    apply(rows.map((r) => (r.key === key ? { ...r, environments: r.environments.filter((e) => e !== b) } : r)).concat({ id: newId(), key, value: from.value, environments: [b], sensitive: from.sensitive, ...stamp }), [b], [key], `${key} copied from ${a} to ${b}`)
  }
  const fingerprintCell = (env: EnvName, row?: EnvVariable) => (
    <span role="cell" className={s.print}>
      <span className={s.printEnv}>{env}</span>
      {row ? <code>{fingerprint(row.value)}</code> : <span className={s.unset}>Not set</span>}
    </span>
  )
  const options = envNames.map((e) => ({ value: e, label: e }))

  return (
    <section ref={rootRef} data-house="" className={cx(s.root, className)} aria-labelledby={`${uid}-title`}>
      <header className={s.header}>
        <div className={s.headText}>
          <h2 id={`${uid}-title`} className={s.title}>{title}</h2>
          <p className={s.sub}><code>{project}</code><span>{keys.length} keys across {envNames.length} environments</span></p>
        </div>
        <div className={s.headActions}>
          <Button ref={importButton} type="button" variant="secondary" aria-expanded={panel === 'import'} aria-controls={`${uid}-panel`} onClick={() => setPanel(panel === 'import' ? null : 'import')}>
            <span className={s.face}><Upload size={iconSize.md} aria-hidden="true" />Import .env</span>
          </Button>
          <Button ref={addButton} type="button" variant={panel ? 'secondary' : 'primary'} aria-expanded={panel === 'add'} aria-controls={`${uid}-panel`} onClick={() => setPanel(panel === 'add' ? null : 'add')}>
            <span className={s.face}><Plus size={iconSize.md} aria-hidden="true" />Add variable</span>
          </Button>
        </div>
      </header>

      <div id={`${uid}-panel`}>
        <AnimatePresence initial={false}>
          {panel && (
            <motion.div key={panel} className={s.clip} {...unfold}>
              {panel === 'add' ? (
                <form className={s.panel} noValidate onSubmit={(e) => { e.preventDefault(); submitAdd() }} onKeyDown={(e) => { if (e.key === 'Escape') closePanel() }}>
                  <h3 className={s.panelTitle}>New variable</h3>
                  <div className={s.pair}>
                    <Input label="Key" value={addKey} autoFocus placeholder="SEARCH_API_KEY" autoComplete="off" spellCheck={false} error={(tried && keyError) || undefined} onChange={(e) => setAddKey(e.target.value)} />
                    <Input label="Value" type={addSensitive ? 'password' : 'text'} value={addValue} autoComplete="off" spellCheck={false} error={(tried && valueError) || undefined} onChange={(e) => setAddValue(e.target.value)} />
                  </div>
                  <div className={s.field}>
                    <span className={s.fieldLabel} id={`${uid}-ae`}>Applies to</span>
                    <div role="group" aria-labelledby={`${uid}-ae`}><EnvScopes value={addEnvs} onToggle={(e) => setAddEnvs(addEnvs.includes(e) ? addEnvs.filter((x) => x !== e) : [...addEnvs, e])} label={(e) => `${e} for the new variable`} /></div>
                  </div>
                  <Checkbox label="Sensitive" description="The value cannot be read back after saving." checked={addSensitive} onCheckedChange={(v) => setAddSensitive(v === true)} />
                  <Note show={!!envError && (tried || taken.length > 0)}>{envError}</Note>
                  <div className={s.panelActions}>
                    <Button type="button" variant="ghost" onClick={closePanel}>Cancel</Button>
                    <Button type="submit">Save variable</Button>
                  </div>
                </form>
              ) : (
                <div className={s.panel} onKeyDown={(e) => { if (e.key === 'Escape') closePanel() }}>
                  <h3 className={s.panelTitle}>Import a .env file</h3>
                  <Textarea className={s.code} label="Paste KEY=value lines" value={paste} autoFocus spellCheck={false} rows={6} onChange={(e) => setPaste(e.target.value)} />
                  <div className={s.field}>
                    <span className={s.fieldLabel} id={`${uid}-ie`}>Import into</span>
                    <div role="group" aria-labelledby={`${uid}-ie`}><EnvScopes value={importEnvs} onToggle={(e) => setImportEnvs(importEnvs.includes(e) ? importEnvs.filter((x) => x !== e) : [...importEnvs, e])} label={(e) => `${e} for imported variables`} /></div>
                  </div>
                  <Checkbox label="Mark imported values as sensitive" checked={importSensitive} onCheckedChange={(v) => setImportSensitive(v === true)} />
                  <p className={s.summary} role="status">{parsed.ok.length} to import{skipped ? `, ${skipped} skipped` : ''}</p>
                  {lines.length > 0 && (
                    <ul className={s.preview} aria-label="Parsed lines">
                      {lines.map((line) => {
                        const { tone, text } = describe(line)
                        return (
                          <li key={line.line} data-skipped={line.state !== 'ok' || undefined}>
                            <span className={s.lineNo}>{line.line}</span>
                            <code className={s.lineKey}>{line.key}</code>
                            <span className={s.lineState} data-tone={tone}>{text}</span>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                  <div className={s.panelActions}>
                    <Button type="button" variant="ghost" onClick={closePanel}>Cancel</Button>
                    <Button type="button" disabled={!parsed.ok.length || !importEnvs.length} onClick={submitImport}>Import {parsed.ok.length} {parsed.ok.length === 1 ? 'variable' : 'variables'}</Button>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence initial={false}>
        {pending.length > 0 && (
          <motion.div key="redeploy" className={s.clip} {...unfold}>
            <div className={s.banner} data-state={deploy}>
              {deploy === 'success' ? <Check size={iconSize.lg} aria-hidden="true" /> : <Rocket size={iconSize.lg} aria-hidden="true" />}
              <p>
                {deploy === 'success' ? `Redeployed ${listNames(pending)}.` : deploy === 'error' ? 'Redeploy failed. Your changes are still waiting.' : `Redeploy ${listNames(pending)} to apply your changes.`}
              </p>
              <Button type="button" variant="secondary" size="sm" status={deploy} successLabel="Redeployed" errorLabel="Try again" onClick={() => { if (deploy !== 'loading' && deploy !== 'success') void redeploy() }}>Redeploy</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {removed && (
          <motion.div key="removed" className={s.clip} {...unfold}>
            <div className={s.banner} data-undo="">
              <Trash2 size={iconSize.lg} aria-hidden="true" />
              <p>Removed {removed.row.key}.</p>
              <Button type="button" variant="secondary" size="sm" autoFocus onClick={undoRemove}>Undo</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={s.toolbar}>
        <div className={s.search}>
          <Input aria-label="Search keys" label="Search keys" type="search" placeholder="Search keys" autoComplete="off" leading={<Search size={iconSize.md} aria-hidden="true" />} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <SegmentedControl label="View" value={view} onValueChange={setView} options={[{ value: 'variables', label: 'Variables' }, { value: 'compare', label: 'Compare' }]} />
      </div>

      <AnimatePresence initial={false} mode="popLayout">
        <motion.div key={view} className={s.view} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0 } }} transition={reduced ? transitions.instant : transitions.enter}>
          {view === 'variables' ? (
            <>
              <div role="table" aria-label="Variables by environment">
                <div role="row" className={s.tableHead}>
                  <span role="columnheader">Key</span>
                  <span role="columnheader">Value</span>
                  <span role="columnheader" className={s.envHeads}>{envNames.map((e) => <span key={e}>{e}<span className={s.headCount}>{rows.filter((r) => r.environments.includes(e)).length} set</span></span>)}</span>
                  <span role="columnheader"><span className={s.srOnly}>Edit</span></span>
                </div>
                <div role="rowgroup">
                  <AnimatePresence initial={false}>
                    {visible.map((r) => <Row key={r.id} row={r} glow={glow.includes(r.key)} toggle={toggle} reassign={reassign} save={save} remove={remove} say={setNote} />)}
                  </AnimatePresence>
                </div>
              </div>
              {!visible.length && <p className={s.empty}>{query ? `No keys match “${query}”.` : 'No variables yet. Add one or import a .env file.'}</p>}
            </>
          ) : (
            <div className={s.compare}>
              <div className={s.compareBar}>
                <div className={s.selectField}><Select label="Environment" value={a} onValueChange={(next) => setA(next as EnvName)} options={options} /></div>
                <Button type="button" variant="ghost" iconOnly aria-label="Swap environments" onClick={() => { setA(b); setB(a) }}><ArrowLeftRight size={iconSize.md} aria-hidden="true" /></Button>
                <div className={s.selectField}><Select label="Compared with" value={b} onValueChange={(next) => setB(next as EnvName)} options={options} /></div>
              </div>
              {a === b ? <p className={s.empty}>Pick two different environments to compare.</p> : (
                <>
                  <div className={s.compareSummary}>
                    <p>
                      <span data-tone="warning">{count('missing') + count('extra')} missing</span>
                      <span data-tone="accent">{count('different')} different</span>
                      <span>{count('same')} matching</span>
                    </p>
                    <Switch label="Show matching" checked={matching} onCheckedChange={setMatching} />
                  </div>
                  <div role="table" aria-label={`Values in ${a} and ${b}`}>
                    <div role="row" className={s.compareHead}>
                      <span role="columnheader">Key</span>
                      <span role="columnheader">{a}</span>
                      <span role="columnheader">{b}</span>
                      <span role="columnheader">Result</span>
                    </div>
                    <div role="rowgroup">
                      {shown.map((r) => (
                        <div role="row" key={r.key} className={s.compareRow}>
                          <code role="rowheader" className={s.lineKey}>{r.key}</code>
                          {fingerprintCell(a, r.from)}
                          {fingerprintCell(b, r.to)}
                          <span role="cell" className={s.result}>
                            <span data-state={r.state}>{r.state === 'same' ? 'Matching' : r.state === 'different' ? 'Different values' : `Missing in ${r.state === 'missing' ? b : a}`}</span>
                            {r.from && r.state !== 'same' && <Button type="button" variant="secondary" size="xs" aria-label={`Copy to ${b}: ${r.key} from ${a}`} onClick={() => copyAcross(r.key)}>Copy to {b}</Button>}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {!shown.length && <p className={s.empty}>{query ? `No keys match “${query}”.` : `${a} and ${b} match.`}</p>}
                  <p className={s.hint}>Each code is a fingerprint of the value, so matching codes mean matching values.</p>
                </>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      <p className={s.srOnly} role="status" aria-live="polite">{note}</p>
    </section>
  )
}
