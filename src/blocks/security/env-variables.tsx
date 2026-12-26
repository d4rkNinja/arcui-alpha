'use client'
import { ArrowLeftRight, Check, Copy, Eye, EyeOff, KeyRound, Lock, Pencil, Plus, Rocket, Search, Trash2, TriangleAlert, Upload } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, draw, enter, fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { envNames, fingerprint, isEnvKey, parseEnvLines, SAMPLE_DOTENV, VARIABLES, type EnvName, type EnvVariable } from './env-variables-data'
import s from './env-variables.module.css'

export { parseEnv, envNames, VARIABLES, SAMPLE_DOTENV } from './env-variables-data'
export type { EnvName, EnvVariable } from './env-variables-data'

export type EnvVariablesProps = {
  /** Rows in any order. A key can appear on several rows as long as each environment is covered at most once. */
  variables?: EnvVariable[]
  /** Project name shown under the heading. */
  project?: string
  /** Text the paste area starts with when Import .env opens. Pass an empty string for a blank area. */
  sampleDotenv?: string
  /** Heading text. */
  title?: string
  /** Called with every row after each add, import, edit, removal, scope toggle or copy between environments. */
  onChange?: (variables: EnvVariable[]) => void
  /** Called when Redeploy is pressed with the environments that changed. Return a promise to keep the banner pending. */
  onRedeploy?: (environments: EnvName[]) => void | Promise<void>
  /** Class on the root section. */
  className?: string
}

const MASK = '••••••••••••••••'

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

function EnvPills({ value, onToggle, label, disabled }: { value: EnvName[]; onToggle: (e: EnvName) => void; label: (e: EnvName) => string; disabled?: boolean }) {
  const reduced = useReducedMotion()
  return (
    <div className={s.pills}>
      {envNames.map((e) => {
        const on = value.includes(e)
        return (
          <button key={e} type="button" className={s.pill} aria-pressed={on} aria-label={label(e)} disabled={disabled} onClick={() => onToggle(e)}>
            <span className={s.pillBox} data-on={on || undefined} aria-hidden="true">
              <AnimatePresence initial={false}>
                {on && (
                  <motion.span key="c" className={s.pillFill} initial={reduced ? false : { scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press}>
                    <svg viewBox="0 0 24 24" className={s.pillTick}><motion.path d="M6 12.500l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="3.500" strokeLinecap="round" strokeLinejoin="round" {...(reduced ? {} : draw)} /></svg>
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            {e}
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
        <motion.div id={id} className={s.noteWrap} {...(reduced ? fade : collapse)}>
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
    <motion.li layout="position" className={s.item} data-glow={glow || undefined} {...(reduced ? fade : collapse)} transition={reduced ? undefined : transitions.collapse} style={{ overflow: 'hidden' }}>
      <div className={s.rowGrid}>
        <div className={s.keyCell}>
          <span className={s.keyLine}><KeyRound size={14} aria-hidden="true" /><span className={s.key}>{row.key}</span></span>
          <span className={s.meta}>Updated {row.updated} by {row.updatedBy}</span>
        </div>
        <div className={s.valueCell}>
          <span className={s.valueSlot}>
            <AnimatePresence mode="popLayout" initial={false}>
              {revealed && !row.sensitive
                ? <motion.span key="v" className={s.valueText} {...(reduced ? fade : enter)}>{row.value}</motion.span>
                : <motion.span key="m" className={s.masked} {...(reduced ? fade : enter)}><span aria-hidden="true">{MASK}</span><span className={s.srOnly}>{row.sensitive ? 'Sensitive value, write-only' : 'Hidden value'}</span></motion.span>}
            </AnimatePresence>
          </span>
          <span className={s.valueActions}>
            {row.sensitive ? (
              <span className={s.sensitive}><Lock size={14} aria-hidden="true" />Sensitive</span>
            ) : (
              <>
                {revealed && <button type="button" className={s.icon} aria-label={`Copy ${row.key}`} onClick={copy}>{copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}</button>}
                <button type="button" className={s.icon} aria-pressed={revealed} aria-label={`${revealed ? 'Hide' : 'Reveal'} ${row.key}`} onClick={() => setRevealed(!revealed)}>{revealed ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}</button>
              </>
            )}
          </span>
        </div>
        <div className={s.envCell}><EnvPills value={row.environments} onToggle={flip} label={(e) => `${e} for ${row.key}`} /></div>
        <div className={s.editCell}><button ref={editButton} type="button" className={s.icon} aria-label={`Edit ${row.key}`} aria-expanded={editing} aria-controls={`${uid}-edit`} onClick={() => (editing ? close() : open())}><Pencil size={16} aria-hidden="true" /></button></div>
      </div>
      <Note show={!!conflict} tone="danger">
        <span>{row.key} is already set in {conflict} with another value.</span>
        <span className={s.noteActions}>
          <button type="button" className={s.link} onClick={() => { if (conflict) reassign(row, conflict); setConflict(null) }}>Use this value in {conflict}</button>
          <button type="button" className={s.link} onClick={() => setConflict(null)}>Keep the other</button>
        </span>
      </Note>
      <Note show={!!error && !editing} tone="danger">{error}</Note>
      <AnimatePresence initial={false}>
        {editing && (
          <motion.div id={`${uid}-edit`} className={s.editor} style={{ overflow: 'hidden' }} {...(reduced ? fade : collapse)}>
            <div className={s.editorInner}>
              <label className={s.field}>
                <span className={s.fieldLabel}>{row.sensitive ? `New value for ${row.key}` : `Value for ${row.key}`}</span>
                <input className={s.input} value={draft} autoFocus aria-invalid={!!error} aria-describedby={error ? `${uid}-err` : undefined} placeholder={row.sensitive ? 'Write-only, the current value is not shown' : ''} onChange={(e) => { setDraft(e.target.value); setError('') }} onKeyDown={editKey} />
              </label>
              {error && <p id={`${uid}-err`} className={s.error}>{error}</p>}
              <div className={s.formActions}>
                <button type="button" className={s.primary} onClick={commit}>Save</button>
                <button type="button" className={s.outline} onClick={close}>Cancel</button>
                <button type="button" className={s.danger} onClick={() => remove(row)}><Trash2 size={14} aria-hidden="true" />Remove variable</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  )
}

/** An environment variables manager with per-environment scopes, masked values, .env import, environment compare and a redeploy banner. Sample values are fictional. */
export function EnvVariables({ variables = VARIABLES, project = 'northwind-storefront', sampleDotenv = SAMPLE_DOTENV, title = 'Environment variables', onChange, onRedeploy, className }: EnvVariablesProps) {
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
  const [addEnvs, setAddEnvs] = useState<EnvName[]>(['Development', 'Preview'])
  const [tried, setTried] = useState(false)
  const [paste, setPaste] = useState(sampleDotenv)
  const [importEnvs, setImportEnvs] = useState<EnvName[]>([...envNames])
  const [importSensitive, setImportSensitive] = useState(false)
  const [a, setA] = useState<EnvName>('Development')
  const [b, setB] = useState<EnvName>('Production')
  const seq = useRef(100)
  const latest = useRef(rows)
  const later = useTimeout()
  const clearGlow = useTimeout()
  const finish = useTimeout()
  const addButton = useRef<HTMLButtonElement>(null)
  const importButton = useRef<HTMLButtonElement>(null)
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
      // Glow follows rows by key and environments because merging can change ids.
      setGlow(glowIds)
      clearGlow(() => setGlow([]), 1800)
    }
    say(text)
  }
  const newId = () => { seq.current += 1; return `env-${seq.current}` }
  const stamp = { updated: 'just now', updatedBy: 'Emma Collins' }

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
  const envError = !addEnvs.length ? 'Pick at least one environment' : taken.length ? `${addKey} is already set in ${taken.join(' and ')}` : ''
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
      say('Redeploy failed. Your changes are still queued.')
    }
  }

  const visible = rows.filter((r) => r.key.toLowerCase().includes(query.trim().toLowerCase()))
  const keys = new Set(rows.map((r) => r.key)).size
  const compareKeys = [...new Set(rows.map((r) => r.key))].sort()
  const find = (key: string, env: EnvName) => rows.find((r) => r.key === key && r.environments.includes(env))
  const copyAcross = (key: string) => {
    const from = find(key, a)
    if (!from) return
    apply(rows.map((r) => (r.key === key ? { ...r, environments: r.environments.filter((e) => e !== b) } : r)).concat({ id: newId(), key, value: from.value, environments: [b], sensitive: from.sensitive, ...stamp }), [b], [key], `${key} copied from ${a} to ${b}`)
  }
  const counts = envNames.map((e) => rows.filter((r) => r.environments.includes(e)).length)
  const panelHeading = (text: string) => <h3 className={s.panelTitle}>{text}</h3>

  return (
    <section className={`${s.root} ${className ?? ''}`} aria-labelledby={`${uid}-t`}>
      <header className={s.header}>
        <h2 id={`${uid}-t`} className={s.title}>{title}</h2>
        <p className={s.sub}><code className={s.project}>{project}</code><span className={s.dot} aria-hidden="true" /><span>{keys} keys across {envNames.length} environments</span></p>
      </header>

      <div className={s.buttons}>
        <button ref={importButton} type="button" className={s.outline} aria-expanded={panel === 'import'} onClick={() => setPanel(panel === 'import' ? null : 'import')}><Upload size={16} aria-hidden="true" />Import .env</button>
        <button ref={addButton} type="button" className={s.primary} aria-expanded={panel === 'add'} onClick={() => setPanel(panel === 'add' ? null : 'add')}><Plus size={16} aria-hidden="true" />Add variable</button>
      </div>

      <AnimatePresence initial={false} mode="wait">
        {panel === 'add' && (
          <motion.form key="add" className={s.panel} style={{ overflow: 'hidden' }} noValidate onSubmit={(e) => { e.preventDefault(); submitAdd() }} onKeyDown={(e) => { if (e.key === 'Escape') { setPanel(null); addButton.current?.focus() } }} {...(reduced ? fade : collapse)}>
            <div className={s.panelInner}>
              {panelHeading('Add a variable')}
              <label className={s.field}><span className={s.fieldLabel}>Key</span><input className={`${s.input} ${s.mono}`} value={addKey} placeholder="DATABASE_URL" autoComplete="off" spellCheck={false} aria-invalid={tried && !!keyError} aria-describedby={`${uid}-ke`} onChange={(e) => setAddKey(e.target.value)} /></label>
              <p id={`${uid}-ke`} className={s.error}>{tried ? keyError : ''}</p>
              <label className={s.field}><span className={s.fieldLabel}>Value</span><input className={`${s.input} ${s.mono}`} type={addSensitive ? 'password' : 'text'} value={addValue} autoComplete="off" aria-invalid={tried && !!valueError} aria-describedby={`${uid}-ve`} onChange={(e) => setAddValue(e.target.value)} /></label>
              <p id={`${uid}-ve`} className={s.error}>{tried ? valueError : ''}</p>
              <label className={s.check}><input type="checkbox" checked={addSensitive} onChange={(e) => setAddSensitive(e.target.checked)} />Sensitive, write-only after saving</label>
              <div className={s.fieldLabel} id={`${uid}-ae`}>Environments</div>
              <div role="group" aria-labelledby={`${uid}-ae`}><EnvPills value={addEnvs} onToggle={(e) => setAddEnvs(addEnvs.includes(e) ? addEnvs.filter((x) => x !== e) : [...addEnvs, e])} label={(e) => `${e} for the new variable`} /></div>
              <p className={s.error} role={tried && envError ? 'alert' : undefined}>{tried || taken.length ? envError : ''}</p>
              <div className={s.formActions}><button type="submit" className={s.primary}>Save variable</button><button type="button" className={s.outline} onClick={() => { setPanel(null); addButton.current?.focus() }}>Cancel</button></div>
            </div>
          </motion.form>
        )}
        {panel === 'import' && (
          <motion.div key="import" className={s.panel} style={{ overflow: 'hidden' }} onKeyDown={(e) => { if (e.key === 'Escape') { setPanel(null); importButton.current?.focus() } }} {...(reduced ? fade : collapse)}>
            <div className={s.panelInner}>
              {panelHeading('Import from a .env file')}
              <label className={s.field}><span className={s.fieldLabel}>Paste KEY=value lines</span><textarea className={`${s.input} ${s.area} ${s.mono}`} value={paste} spellCheck={false} rows={6} onChange={(e) => setPaste(e.target.value)} /></label>
              <div className={s.fieldLabel} id={`${uid}-ie`}>Add to</div>
              <div role="group" aria-labelledby={`${uid}-ie`}><EnvPills value={importEnvs} onToggle={(e) => setImportEnvs(importEnvs.includes(e) ? importEnvs.filter((x) => x !== e) : [...importEnvs, e])} label={(e) => `${e} for imported variables`} /></div>
              <label className={s.check}><input type="checkbox" checked={importSensitive} onChange={(e) => setImportSensitive(e.target.checked)} />Mark imported values as sensitive</label>
              <p className={s.summary} role="status">
                <span className={s.good}>{parsed.ok.length} valid</span>
                {overwrites > 0 && <span className={s.warn}>{overwrites} will overwrite</span>}
                {parsed.skipped > 0 && <span>{parsed.skipped} earlier duplicates skipped</span>}
                {parsed.bad.length > 0 && <span className={s.bad}>{parsed.bad.length} invalid</span>}
              </p>
              {parsed.ok.length > 0 && (
                <ul className={s.preview} aria-label="Parsed variables">
                  {parsed.ok.slice(0, 6).map(([k]) => <li key={k} className={s.previewRow}><span className={s.mono}>{k}</span><span className={s.previewMask} aria-hidden="true">{MASK}</span></li>)}
                  {parsed.ok.length > 6 && <li className={s.meta}>and {parsed.ok.length - 6} more</li>}
                </ul>
              )}
              <div className={s.formActions}>
                <button type="button" className={s.primary} disabled={!parsed.ok.length || !importEnvs.length} onClick={submitImport}>Import {parsed.ok.length} {parsed.ok.length === 1 ? 'variable' : 'variables'}</button>
                <button type="button" className={s.outline} onClick={() => { setPanel(null); importButton.current?.focus() }}>Cancel</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={s.toolbar}>
        <label className={s.search}>
          <Search size={16} aria-hidden="true" />
          <span className={s.srOnly}>Search keys</span>
          <input className={s.searchInput} type="search" value={query} placeholder="Search keys" autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
        </label>
        <SegmentedControl label="View" value={view} onValueChange={setView} options={[{ value: 'variables', label: 'Variables' }, { value: 'compare', label: 'Compare' }]} />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {view === 'variables' ? (
          <motion.div key="variables" className={s.body} {...(reduced ? fade : enter)}>
            <div className={s.matrixHead} aria-hidden="true">
              <span>Key</span><span>Value</span>
              <span className={s.envHeads}>{envNames.map((e, i) => <span key={e}>{e} <span className={s.headCount}>{counts[i]}</span></span>)}</span>
              <span />
            </div>
            <ul className={s.list} aria-label="Variables">
              <AnimatePresence initial={false}>
                {visible.map((r) => <Row key={r.id} row={r} glow={glow.includes(r.key)} toggle={toggle} reassign={reassign} save={save} remove={remove} say={say} />)}
              </AnimatePresence>
            </ul>
            {!visible.length && <p className={s.empty}>{query ? `No keys match "${query}".` : 'No variables yet. Add one or import a .env file.'}</p>}
          </motion.div>
        ) : (
          <motion.div key="compare" className={s.body} {...(reduced ? fade : enter)}>
            <div className={s.compareBar}>
              <label className={s.selectField}><span className={s.fieldLabel}>From</span><select className={s.select} value={a} onChange={(e) => setA(e.target.value as EnvName)}>{envNames.map((e) => <option key={e}>{e}</option>)}</select></label>
              <button type="button" className={s.icon} aria-label="Swap environments" onClick={() => { setA(b); setB(a) }}><ArrowLeftRight size={16} aria-hidden="true" /></button>
              <label className={s.selectField}><span className={s.fieldLabel}>To</span><select className={s.select} value={b} onChange={(e) => setB(e.target.value as EnvName)}>{envNames.map((e) => <option key={e}>{e}</option>)}</select></label>
            </div>
            <p className={s.meta}>Fingerprints show whether two values match without revealing either.</p>
            {a === b ? <p className={s.empty}>Pick two different environments to compare.</p> : (
              <table className={s.compare}>
                <thead><tr><th scope="col">Key</th><th scope="col">{a}</th><th scope="col">{b}</th><th scope="col"><span className={s.srOnly}>Status</span></th></tr></thead>
                <tbody>
                  {compareKeys.filter((k) => k.toLowerCase().includes(query.trim().toLowerCase())).map((k) => {
                    const va = find(k, a), vb = find(k, b)
                    const same = va && vb && va.value === vb.value
                    const status = same ? 'Same' : va && vb ? 'Different' : va ? `Only in ${a}` : `Only in ${b}`
                    return (
                      <tr key={k}>
                        <th scope="row" className={s.mono}>{k}</th>
                        <td className={s.mono}>{va ? fingerprint(va.value) : <span className={s.meta}>Not set</span>}</td>
                        <td className={s.mono}>{vb ? fingerprint(vb.value) : <span className={s.meta}>Not set</span>}</td>
                        <td className={s.compareStatus}>
                          <span className={s.status} data-same={!!same || undefined}>{status}</span>
                          {va && !same && <button type="button" className={s.link} aria-label={`Copy ${k} from ${a} to ${b}`} onClick={() => copyAcross(k)}>Copy to {b}</button>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {pending.length > 0 && (
          <motion.div className={s.bannerWrap} style={{ overflow: 'hidden' }} {...(reduced ? fade : collapse)}>
            <div className={s.banner} role="status" data-state={deploy}>
              <span className={s.bannerText}>
                {deploy === 'done' ? <><Check size={16} aria-hidden="true" />Redeployed {pending.join(' and ')}</> : deploy === 'error' ? <><TriangleAlert size={16} aria-hidden="true" />Redeploy failed. Your changes are still queued.</> : <><Rocket size={16} aria-hidden="true" />Redeploy {pending.join(' and ')} to apply your changes.</>}
              </span>
              {deploy !== 'done' && <button type="button" className={s.primary} disabled={deploy === 'pending'} onClick={redeploy}>{deploy === 'pending' ? 'Redeploying' : deploy === 'error' ? 'Try again' : 'Redeploy'}</button>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <p className={s.srOnly} role="status" aria-live="polite">{note}</p>
    </section>
  )
}

