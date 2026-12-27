'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { ArrowLeftRight, Check, Copy, Eye, EyeOff, Plus, Rocket, Search, Trash2, TriangleAlert, Upload } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, draw, enter, fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { envNames, fingerprint, isEnvKey, parseEnvLines, SAMPLE_DOTENV, VARIABLES, type EnvName, type EnvVariable } from './env-variables-data'
import { Select } from '../../components/inputs/select/select'
import { Button } from '../../components/actions/button/button'
import s from './env-variables.module.css'

export { parseEnv, envNames, VARIABLES, SAMPLE_DOTENV } from './env-variables-data'
export type { EnvName, EnvVariable } from './env-variables-data'

export type EnvVariablesProps = {
  /** Rows in any order. A key can appear on several rows as long as each environment is covered at most once. */
  variables?: EnvVariable[]
  /** Name of the app the settings belong to, shown in the header. */
  project?: string
  /** Text the paste area starts with when Paste .env opens. Pass an empty string for a blank area. */
  sampleDotenv?: string
  /** Heading text. */
  title?: string
  /** Called with every row after each add, import, edit, removal, scope change or copy between environments. */
  onChange?: (variables: EnvVariable[]) => void
  /** Called when Redeploy is pressed with the environments that changed. Return a promise to keep the bar pending. */
  onRedeploy?: (environments: EnvName[]) => void | Promise<void>
  /** Class on the root section. */
  className?: string
}

const MASK = '••••••••••••'
const VIEWS = [{ value: 'variables', label: 'Matrix' }, { value: 'compare', label: 'Differences' }]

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

/** One toggle per environment. With `grid` the names are hidden on wide layouts because the column heads carry them. */
function EnvScopes({ value, onToggle, label, grid }: { value: EnvName[]; onToggle: (e: EnvName) => void; label: (e: EnvName) => string; grid?: boolean }) {
  const reduced = useReducedMotion()
  return (
    <div className={s.scopes} data-grid={grid || undefined}>
      {envNames.map((e) => {
        const on = value.includes(e)
        return (
          <button key={e} type="button" className={s.scope} aria-pressed={on} aria-label={label(e)} onClick={() => onToggle(e)}>
            <span className={s.scopeBox} data-on={on || undefined} aria-hidden="true">
              <AnimatePresence initial={false}>
                {on && (
                  <motion.span key="c" className={s.scopeFill} initial={reduced ? false : { scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press}>
                    <svg viewBox="0 0 24 24" className={s.scopeTick}><motion.path d="M6 12.500l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="3.500" strokeLinecap="round" strokeLinejoin="round" {...(reduced ? {} : draw)} /></svg>
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            <span className={s.scopeText}>{e}</span>
          </button>
        )
      })}
    </div>
  )
}

function Note({ show, tone = 'neutral', children, id }: { show: boolean; tone?: 'neutral' | 'danger'; children: ReactNode; id?: string }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div id={id} className={s.noteWrap} style={{ overflow: 'hidden' }} {...(reduced ? fade : collapse)}>
          <div className={s.note} data-tone={tone} role={tone === 'danger' ? 'alert' : 'status'}>{children}</div>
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
  const [revealed, setRevealed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState<EnvName | null>(null)
  const [copied, setCopied] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const later = useTimeout()
  const uid = useId()

  const copy = async () => {
    try { await navigator.clipboard?.writeText(row.value) } catch { /* clipboard unavailable: the label still confirms the action */ }
    setCopied(true)
    later(() => setCopied(false), 1500)
    say(`${row.key} copied`)
  }
  const open = () => { setDraft(row.sensitive ? '' : row.value); setError(''); setEditing(true) }
  const close = () => { setEditing(false); setError(''); editButton.current?.focus() }
  const commit = () => {
    if (!draft.trim()) { setError('Enter a value'); return }
    save(row, draft)
    setEditing(false)
    setRevealed(false)
    editButton.current?.focus()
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
    <motion.div role="presentation" layout="position" className={s.item} data-glow={glow || undefined} {...(reduced ? fade : collapse)} transition={reduced ? undefined : transitions.collapse} style={{ overflow: 'hidden' }}>
      <div role="row" className={s.rowGrid}>
        <div role="rowheader" className={s.keyCell}><span className={s.key}>{row.key}</span></div>
        <div role="cell" className={s.valueCell}>
          <span className={s.valueSlot}>
            <AnimatePresence mode="popLayout" initial={false}>
              {revealed && !row.sensitive
                ? <motion.span key="v" className={s.valueText} {...(reduced ? fade : enter)}>{row.value}</motion.span>
                : <motion.span key="m" className={s.masked} {...(reduced ? fade : enter)}><span aria-hidden="true">{MASK}</span><span className={s.srOnly}>{row.sensitive ? 'Secret value, cannot be read back' : 'Concealed value'}</span></motion.span>}
            </AnimatePresence>
          </span>
          <span className={s.valueActions}>
            {row.sensitive ? (
              <span className={s.writeOnly}>Write only</span>
            ) : (
              <>
                {revealed && <Button type="button" variant="ghost" size="sm" iconOnly className={s.icon} aria-label={`Copy ${row.key}`} onClick={copy}>{copied ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}</Button>}
                <Button type="button" variant="ghost" size="sm" iconOnly className={s.icon} aria-pressed={revealed} aria-label={`${revealed ? 'Conceal' : 'Show'} ${row.key}`} onClick={() => setRevealed(!revealed)}>{revealed ? <EyeOff size={iconSize.md} aria-hidden="true" /> : <Eye size={iconSize.md} aria-hidden="true" />}</Button>
              </>
            )}
          </span>
        </div>
        <div role="cell" className={s.envCell}><EnvScopes grid value={row.environments} onToggle={flip} label={(e) => `${row.key} in ${e}`} /></div>
        <div role="cell" className={s.editCell}><Button variant="ghost" size="xs" ref={editButton} type="button" className={s.textButton} aria-label={`${editing ? 'Close' : 'Change'} ${row.key}`} aria-expanded={editing} aria-controls={`${uid}-edit`} onClick={() => (editing ? close() : open())}>{editing ? 'Close' : 'Change'}</Button></div>
      </div>
      <Note show={!!conflict} tone="danger">
        <span>{row.key} already has another value in {conflict}.</span>
        <span className={s.noteActions}>
          <Button type="button" variant="ghost" size="xs" className={s.link} onClick={() => { if (conflict) reassign(row, conflict); setConflict(null) }}>Use this value in {conflict}</Button>
          <Button type="button" variant="ghost" size="xs" className={s.link} onClick={() => setConflict(null)}>Keep the other</Button>
        </span>
      </Note>
      <Note show={!!error && !editing} tone="danger">{error}</Note>
      <AnimatePresence initial={false}>
        {editing && (
          <motion.div id={`${uid}-edit`} role="presentation" className={s.editor} style={{ overflow: 'hidden' }} {...(reduced ? fade : collapse)}>
            <div className={s.editorInner}>
              <p className={s.meta}>Last changed {row.updated} by {row.updatedBy}</p>
              <label className={s.field}>
                <span className={s.fieldLabel}>{row.sensitive ? `New value for ${row.key}` : `Value for ${row.key}`}</span>
                <input className={s.input} value={draft} autoFocus aria-invalid={!!error} aria-describedby={error ? `${uid}-err` : undefined} placeholder={row.sensitive ? 'Write-only, the saved value stays hidden' : ''} onChange={(e) => { setDraft(e.target.value); setError('') }} onKeyDown={editKey} />
              </label>
              {error && <p id={`${uid}-err`} className={s.error}>{error}</p>}
              <div className={s.formActions}>
                <Button type="button" variant="primary" size="sm" className={s.primary} onClick={commit}>Save</Button>
                <Button type="button" variant="secondary" size="sm" className={s.outline} onClick={close}>Cancel</Button>
                <Button type="button" variant="danger" size="sm" className={s.danger} onClick={() => remove(row)}><Trash2 size={iconSize.sm} aria-hidden="true" />Remove variable</Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/** Settings for a callout dispatch board, drawn as a matrix: one row per key with the value masked inline and one toggle per environment under its column head. View tabs switch to a side by side comparison. A bottom bar lists environments waiting for a redeploy. Pasting a .env file and adding a key open panels above the matrix. Sample values are fictional. */
export function EnvVariables({ variables = VARIABLES, project = 'dispatch-board', sampleDotenv = SAMPLE_DOTENV, title = 'Dispatch board settings', onChange, onRedeploy, className }: EnvVariablesProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [rows, setRows] = useState<EnvVariable[]>(() => normalize(variables.map((v) => ({ ...v }))))
  const [query, setQuery] = useState('')
  const [view, setView] = useState('variables')
  const [panel, setPanel] = useState<'add' | 'import' | null>(null)
  const [pending, setPending] = useState<EnvName[]>([])
  const [deploy, setDeploy] = useState<'idle' | 'pending' | 'done' | 'error'>('idle')
  const [glow, setGlow] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [addKey, setAddKey] = useState('')
  const [addValue, setAddValue] = useState('')
  const [addSensitive, setAddSensitive] = useState(false)
  const [addEnvs, setAddEnvs] = useState<EnvName[]>(['Local', 'Staging'])
  const [tried, setTried] = useState(false)
  const [paste, setPaste] = useState(sampleDotenv)
  const [importEnvs, setImportEnvs] = useState<EnvName[]>([...envNames])
  const [importSensitive, setImportSensitive] = useState(false)
  const [a, setA] = useState<EnvName>('Local')
  const [b, setB] = useState<EnvName>('Live')
  const seq = useRef(100)
  const latest = useRef(rows)
  const later = useTimeout()
  const clearGlow = useTimeout()
  const finish = useTimeout()
  const addButton = useRef<HTMLButtonElement>(null)
  const importButton = useRef<HTMLButtonElement>(null)
  const viewButtons = useRef<Array<HTMLButtonElement | null>>([])
  useEffect(() => { latest.current = rows })

  const say = (text: string) => setNote(text)
  const apply = (next: EnvVariable[], envs: EnvName[], glowIds: string[], text: string) => {
    const clean = normalize(next)
    setRows(clean)
    latest.current = clean
    onChange?.(clean)
    setPending((p) => envNames.filter((e) => p.includes(e) || envs.includes(e)))
    if (deploy === 'done') setDeploy('idle')
    if (glowIds.length) {
      // Glow follows rows by key because merging can change ids.
      setGlow(glowIds)
      clearGlow(() => setGlow([]), 1800)
    }
    say(text)
  }
  const newId = () => { seq.current += 1; return `env-${seq.current}` }
  const stamp = { updated: 'just now', updatedBy: 'Orla Fenwick' }

  const toggle: RowProps['toggle'] = (row, env) => {
    if (row.environments.includes(env)) {
      if (row.environments.length === 1) return 'last'
      apply(rows.map((r) => (r.id === row.id ? { ...r, environments: r.environments.filter((e) => e !== env), ...stamp } : r)), [env], [row.key], `${row.key} turned off for ${env}`)
      return 'ok'
    }
    if (rows.some((r) => r.id !== row.id && r.key === row.key && r.environments.includes(env))) return 'conflict'
    apply(rows.map((r) => (r.id === row.id ? { ...r, environments: [...r.environments, env], ...stamp } : r)), [env], [row.key], `${row.key} turned on for ${env}`)
    return 'ok'
  }
  const reassign: RowProps['reassign'] = (row, env) =>
    apply(rows.map((r) => (r.id === row.id ? { ...r, environments: [...r.environments, env], ...stamp } : r.key === row.key ? { ...r, environments: r.environments.filter((e) => e !== env) } : r)), [env], [row.key], `${row.key} in ${env} now uses this value`)
  const save: RowProps['save'] = (row, value) => apply(rows.map((r) => (r.id === row.id ? { ...r, value, ...stamp } : r)), row.environments, [row.key], `${row.key} saved`)
  const remove: RowProps['remove'] = (row) => apply(rows.filter((r) => r.id !== row.id), row.environments, [], `${row.key} removed`)

  const keyError = !addKey ? 'Enter a key' : !isEnvKey(addKey) ? 'Use letters, numbers and underscores, and do not start with a number' : ''
  const taken = addEnvs.filter((e) => rows.some((r) => r.key === addKey && r.environments.includes(e)))
  const envError = !addEnvs.length ? 'Pick at least one environment' : taken.length ? `${addKey} already exists in ${taken.join(' and ')}` : ''
  const valueError = !addValue ? 'Enter a value' : ''
  const submitAdd = () => {
    setTried(true)
    if (keyError || envError || valueError) return
    apply([...rows, { id: newId(), key: addKey, value: addValue, environments: addEnvs, sensitive: addSensitive, ...stamp }], addEnvs, [addKey], `${addKey} added`)
    setAddKey(''); setAddValue(''); setAddSensitive(false); setTried(false); setPanel(null)
    addButton.current?.focus()
  }

  const parsed = useMemo(() => parseEnvLines(paste), [paste])
  const overwrites = parsed.ok.filter(([k]) => rows.some((r) => r.key === k && r.environments.some((e) => importEnvs.includes(e)))).length
  const submitImport = () => {
    if (!parsed.ok.length || !importEnvs.length) return
    let next = rows.map((r) => ({ ...r, environments: [...r.environments] }))
    for (const [key, value] of parsed.ok) {
      next = next.map((r) => (r.key === key ? { ...r, environments: r.environments.filter((e) => !importEnvs.includes(e)) } : r))
      next.push({ id: newId(), key, value, environments: [...importEnvs], sensitive: importSensitive, ...stamp })
    }
    apply(next, importEnvs, parsed.ok.map(([k]) => k), `${parsed.ok.length} variables imported`)
    setPanel(null)
    importButton.current?.focus()
  }

  const redeploy = async () => {
    const envs = pending
    setDeploy('pending')
    say(`Redeploying ${envs.join(' and ')}`)
    try {
      if (onRedeploy) await onRedeploy(envs)
      else await new Promise<void>((resolve) => later(resolve, 900))
      setDeploy('done')
      say(`Redeployed ${envs.join(' and ')}`)
      finish(() => { setPending([]); setDeploy('idle') }, 2400)
    } catch {
      setDeploy('error')
      say('Redeploy failed. Your changes are still waiting.')
    }
  }

  const needle = query.trim().toLowerCase()
  const visible = rows.filter((r) => r.key.toLowerCase().includes(needle))
  const keys = new Set(rows.map((r) => r.key)).size
  const compareKeys = [...new Set(rows.map((r) => r.key))].sort()
  const find = (key: string, env: EnvName) => rows.find((r) => r.key === key && r.environments.includes(env))
  const copyAcross = (key: string) => {
    const from = find(key, a)
    if (!from) return
    apply(rows.map((r) => (r.key === key ? { ...r, environments: r.environments.filter((e) => e !== b) } : r)).concat({ id: newId(), key, value: from.value, environments: [b], sensitive: from.sensitive, ...stamp }), [b], [key], `${key} copied from ${a} to ${b}`)
  }
  const counts = envNames.map((e) => rows.filter((r) => r.environments.includes(e)).length)
  const viewKey = (e: KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (index + step + VIEWS.length) % VIEWS.length
    setView(VIEWS[next].value)
    viewButtons.current[next]?.focus()
  }
  const waiting = pending.length > 0

  return (
    <section data-house="" className={`${s.root} ${className ?? ''}`} aria-labelledby={`${uid}-t`}>
      <header className={s.header}>
        <div className={s.headText}>
          <h2 id={`${uid}-t`} className={s.title}>{title}</h2>
          <p className={s.sub}><code className={s.project}>{project}</code><span className={s.dot} aria-hidden="true" /><span>{keys} keys across {envNames.length} environments</span></p>
        </div>
        <Button variant="primary" size="sm" ref={addButton} type="button" className={s.primary} aria-expanded={panel === 'add'} onClick={() => setPanel(panel === 'add' ? null : 'add')}><Plus size={iconSize.md} aria-hidden="true" />New key</Button>
      </header>

      <div className={s.tabs}>
        <div className={s.tabList} role="tablist" aria-label="View">
          {VIEWS.map((o, i) => (
            <button key={o.value} ref={(el) => { viewButtons.current[i] = el }} id={`${uid}-tab-${o.value}`} type="button" role="tab" aria-selected={view === o.value} aria-controls={`${uid}-panel`} tabIndex={view === o.value ? 0 : -1} className={s.tab} onClick={() => setView(o.value)} onKeyDown={(e) => viewKey(e, i)}>{o.label}</button>
          ))}
        </div>
        <span className={s.tabSpace} />
        <label className={s.search}>
          <Search size={iconSize.md} aria-hidden="true" />
          <span className={s.srOnly}>Find a key</span>
          <input className={s.searchInput} type="search" value={query} placeholder="Find a key" autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
        </label>
        <Button variant="secondary" size="sm" ref={importButton} type="button" className={s.outline} aria-expanded={panel === 'import'} onClick={() => setPanel(panel === 'import' ? null : 'import')}><Upload size={iconSize.md} aria-hidden="true" />Paste .env</Button>
      </div>

      <AnimatePresence initial={false} mode="wait">
        {panel === 'add' && (
          <motion.form key="add" className={s.panel} style={{ overflow: 'hidden' }} noValidate onSubmit={(e) => { e.preventDefault(); submitAdd() }} onKeyDown={(e) => { if (e.key === 'Escape') { setPanel(null); addButton.current?.focus() } }} {...(reduced ? fade : collapse)}>
            <div className={s.panelInner}>
              <h3 className={s.panelTitle}>New variable</h3>
              <label className={s.field}><span className={s.fieldLabel}>Key</span><input className={`${s.input} ${s.mono}`} value={addKey} placeholder="PAGER_GATEWAY_KEY" autoComplete="off" spellCheck={false} aria-invalid={tried && !!keyError} aria-describedby={`${uid}-ke`} onChange={(e) => setAddKey(e.target.value)} /></label>
              <p id={`${uid}-ke`} className={s.error}>{tried ? keyError : ''}</p>
              <label className={s.field}><span className={s.fieldLabel}>Value</span><input className={`${s.input} ${s.mono}`} type={addSensitive ? 'password' : 'text'} value={addValue} autoComplete="off" aria-invalid={tried && !!valueError} aria-describedby={`${uid}-ve`} onChange={(e) => setAddValue(e.target.value)} /></label>
              <p id={`${uid}-ve`} className={s.error}>{tried ? valueError : ''}</p>
              <label className={s.check}><input type="checkbox" checked={addSensitive} onChange={(e) => setAddSensitive(e.target.checked)} />Secret, cannot be read back after saving</label>
              <div className={s.fieldLabel} id={`${uid}-ae`}>Applies to</div>
              <div role="group" aria-labelledby={`${uid}-ae`}><EnvScopes value={addEnvs} onToggle={(e) => setAddEnvs(addEnvs.includes(e) ? addEnvs.filter((x) => x !== e) : [...addEnvs, e])} label={(e) => `${e} for the new variable`} /></div>
              <p className={s.error} role={tried && envError ? 'alert' : undefined}>{tried || taken.length ? envError : ''}</p>
              <div className={s.formActions}><Button variant="primary" size="sm" type="submit" className={s.primary}>Save variable</Button><Button type="button" variant="secondary" size="sm" className={s.outline} onClick={() => { setPanel(null); addButton.current?.focus() }}>Cancel</Button></div>
            </div>
          </motion.form>
        )}
        {panel === 'import' && (
          <motion.div key="import" className={s.panel} style={{ overflow: 'hidden' }} onKeyDown={(e) => { if (e.key === 'Escape') { setPanel(null); importButton.current?.focus() } }} {...(reduced ? fade : collapse)}>
            <div className={s.panelInner}>
              <h3 className={s.panelTitle}>Bring in a .env file</h3>
              <label className={s.field}><span className={s.fieldLabel}>Paste KEY=value lines</span><textarea className={`${s.input} ${s.area} ${s.mono}`} value={paste} spellCheck={false} rows={6} onChange={(e) => setPaste(e.target.value)} /></label>
              <div className={s.fieldLabel} id={`${uid}-ie`}>Add to</div>
              <div role="group" aria-labelledby={`${uid}-ie`}><EnvScopes value={importEnvs} onToggle={(e) => setImportEnvs(importEnvs.includes(e) ? importEnvs.filter((x) => x !== e) : [...importEnvs, e])} label={(e) => `${e} for imported variables`} /></div>
              <label className={s.check}><input type="checkbox" checked={importSensitive} onChange={(e) => setImportSensitive(e.target.checked)} />Mark imported values as secret</label>
              <p className={s.summary} role="status">
                <span className={s.good}>{parsed.ok.length} valid</span>
                {overwrites > 0 && <span className={s.warn}>{overwrites} will overwrite</span>}
                {parsed.skipped > 0 && <span>{parsed.skipped} earlier duplicates skipped</span>}
                {parsed.bad.length > 0 && <span className={s.bad}>{parsed.bad.length} invalid</span>}
              </p>
              {parsed.ok.length > 0 && (
                <ul className={s.preview} aria-label="Parsed variables">
                  {parsed.ok.slice(0, 6).map(([k]) => <li key={k} className={s.previewRow}><span className={s.mono}>{k}</span><span className={s.previewMask} aria-hidden="true">{MASK}</span></li>)}
                  {parsed.ok.length > 6 && <li className={s.previewMore}>and {parsed.ok.length - 6} more</li>}
                </ul>
              )}
              <div className={s.formActions}>
                <Button type="button" variant="primary" size="sm" className={s.primary} disabled={!parsed.ok.length || !importEnvs.length} onClick={submitImport}>Import {parsed.ok.length} {parsed.ok.length === 1 ? 'variable' : 'variables'}</Button>
                <Button type="button" variant="secondary" size="sm" className={s.outline} onClick={() => { setPanel(null); importButton.current?.focus() }}>Cancel</Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait" initial={false}>
        {view === 'variables' ? (
          <motion.div key="variables" id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-variables`} className={s.body} {...(reduced ? fade : enter)}>
            <div role="table" aria-label="Settings by environment" className={s.table}>
              <div role="row" className={s.matrixHead}>
                <span role="columnheader">Key</span>
                <span role="columnheader">Value</span>
                <span role="columnheader" className={s.envHeads}>{envNames.map((e, i) => <span key={e} className={s.envHead}>{e}<span className={s.headCount}>{counts[i]}</span></span>)}</span>
                <span role="columnheader" className={s.srOnly}>Change</span>
              </div>
              <div role="rowgroup" className={s.list}>
                <AnimatePresence initial={false}>
                  {visible.map((r) => <Row key={r.id} row={r} glow={glow.includes(r.key)} toggle={toggle} reassign={reassign} save={save} remove={remove} say={say} />)}
                </AnimatePresence>
              </div>
            </div>
            {!visible.length && <p className={s.empty}>{query ? `No keys match "${query}".` : 'No variables yet. Add a key or paste a .env file.'}</p>}
          </motion.div>
        ) : (
          <motion.div key="compare" id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-compare`} className={s.body} {...(reduced ? fade : enter)}>
            <div className={s.compareBar}>
              <div className={s.selectField}><Select label="From" value={a} onValueChange={(next) => setA(next as EnvName)} options={envNames.map((e) => ({ value: e, label: e }))} /></div>
              <Button type="button" variant="ghost" size="sm" iconOnly className={s.icon} aria-label="Swap environments" onClick={() => { setA(b); setB(a) }}><ArrowLeftRight size={iconSize.md} aria-hidden="true" /></Button>
              <div className={s.selectField}><Select label="To" value={b} onValueChange={(next) => setB(next as EnvName)} options={envNames.map((e) => ({ value: e, label: e }))} /></div>
            </div>
            <p className={s.hint}>A short code stands in for each value, so two codes match when the values match.</p>
            {a === b ? <p className={s.empty}>Pick two different environments to compare.</p> : (
              <div className={s.compareScroll}>
                <table className={s.compare}>
                  <thead><tr><th scope="col">Key</th><th scope="col">{a}</th><th scope="col">{b}</th><th scope="col"><span className={s.srOnly}>Status</span></th></tr></thead>
                  <tbody>
                    {compareKeys.filter((k) => k.toLowerCase().includes(needle)).map((k) => {
                      const va = find(k, a), vb = find(k, b)
                      const same = va && vb && va.value === vb.value
                      const status = same ? 'Same' : va && vb ? 'Different' : va ? `Only in ${a}` : `Only in ${b}`
                      return (
                        <tr key={k}>
                          <th scope="row" className={s.mono}>{k}</th>
                          <td className={s.mono}>{va ? fingerprint(va.value) : <span className={s.hint}>Not set</span>}</td>
                          <td className={s.mono}>{vb ? fingerprint(vb.value) : <span className={s.hint}>Not set</span>}</td>
                          <td className={s.compareStatus}>
                            <span className={s.status} data-same={!!same || undefined}>{status}</span>
                            {va && !same && <Button type="button" variant="ghost" size="xs" className={s.link} aria-label={`Copy to ${b}: ${k} from ${a}`} onClick={() => copyAcross(k)}>Copy to {b}</Button>}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <footer className={s.deployBar}>
        <AnimatePresence initial={false} mode="wait">
          {waiting ? (
            <motion.div key="waiting" className={s.banner} role="status" data-state={deploy} {...(reduced ? fade : enter)}>
              <span className={s.bannerText}>
                {deploy === 'done' ? <><Check size={iconSize.md} aria-hidden="true" />Redeployed {pending.join(' and ')}</> : deploy === 'error' ? <><TriangleAlert size={iconSize.md} aria-hidden="true" />Redeploy failed. Your changes are still waiting.</> : <><Rocket size={iconSize.md} aria-hidden="true" />Changes to {pending.join(' and ')} are not live yet.</>}
              </span>
              {deploy !== 'done' && <Button type="button" variant="primary" size="sm" className={s.primary} disabled={deploy === 'pending'} onClick={redeploy}>{deploy === 'pending' ? 'Redeploying' : deploy === 'error' ? 'Try again' : 'Redeploy'}</Button>}
            </motion.div>
          ) : (
            <motion.p key="idle" className={s.railEmpty} {...(reduced ? fade : enter)}>Nothing is waiting. Edited environments appear here until you redeploy.</motion.p>
          )}
        </AnimatePresence>
      </footer>
      <p className={s.srOnly} role="status" aria-live="polite">{note}</p>
    </section>
  )
}
