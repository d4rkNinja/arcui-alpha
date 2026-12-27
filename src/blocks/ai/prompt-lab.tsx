'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, GitCompare, Play, RotateCcw, Square, Undo2 } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { collapse, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { InlineCounter } from '../../components/kit/kit'
import { ModelMark } from './model-picker'
import { Button } from '../../components/actions/button/button'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { Kbd } from '../../components/data-display/kbd/kbd'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import s from './prompt-lab.module.css'

export const fillTemplate = (t: string, vars: Record<string, string>) => t.replace(/\{\{(\w+)\}\}/g, (m, k) => vars[k] || m)
export const variablesOf = (t: string) => [...new Set([...t.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))]

export interface PromptVersion {
  id: string
  label: string
  message: string
  author: { name: string }
  /** Short relative date, preformatted. */
  when: string
  system: string
  user: string
}
export interface PromptTestCase {
  id: string
  label: string
  values: Record<string, string>
}
export type PromptEffort = 'low' | 'medium' | 'high'

const rulesText = '- Name {{presenter}} once, at the start.\n- Say the news in {{headline}} in plain words.\n- Never give a time the harbour office has not confirmed.\n- If a house rule cannot be followed, say so and stop.'
const intro = 'You write short spoken lines for Skerrow FM, the radio station for a small island. Keep every line under 60 words.'

export const sampleVersions: PromptVersion[] = [
  { id: 'v4', label: 'v4', message: 'Stop when a house rule cannot be met', author: { name: 'Ines Varga' }, when: '2 days ago', system: `${intro}\n\nObey these house rules: {{house_rules}}\n\n${rulesText}`, user: 'Write the read for {{presenter}} about this item: {{headline}}.' },
  { id: 'v3', label: 'v3', message: 'Only confirmed times', author: { name: 'Tomas Okafor' }, when: '1 week ago', system: `${intro}\n\nObey these house rules: {{house_rules}}\n\n- Name {{presenter}} once, at the start.\n- Say the news in {{headline}} in plain words.\n- Never give a time the harbour office has not confirmed.`, user: 'Write the read for {{presenter}} about this item: {{headline}}.' },
  { id: 'v2', label: 'v2', message: 'Add the house rules', author: { name: 'Ines Varga' }, when: '3 weeks ago', system: `${intro}\n\nObey these house rules: {{house_rules}}\n\n- Name {{presenter}} once, at the start.`, user: 'Write a read for {{presenter}} about {{headline}}.' },
  { id: 'v1', label: 'v1', message: 'First draft', author: { name: 'Callum Dray' }, when: '2 months ago', system: 'You write short spoken lines for Skerrow FM.', user: 'Write a read about {{headline}}.' },
]
export const sampleCases: PromptTestCase[] = [
  { id: 'ferry', label: 'Ferry delay', values: { presenter: 'Ruth Ellery', headline: 'The evening ferry is forty minutes late', house_rules: 'Say the new time twice.' } },
  { id: 'dog', label: 'Lost dog', values: { presenter: 'Tomas Okafor', headline: 'A brown spaniel is missing near the lighthouse', house_rules: 'Give the phone line, not a name.' } },
  { id: 'gale', label: 'Gale warning', values: { presenter: 'Ines Varga', headline: 'A gale warning starts at midnight', house_rules: 'Repeat the warning at the end.' } },
]
const models: { id: string; name: string; short: string; mark: 'burst' | 'knot' | 'spark'; input: number; output: number; defaultEffort: PromptEffort }[] = [
  { id: 'tern-large', name: 'Tern Large', short: 'Tern Large', mark: 'burst', input: 4, output: 20, defaultEffort: 'high' },
  { id: 'tern-small', name: 'Tern Small', short: 'Tern Small', mark: 'burst', input: 2, output: 10, defaultEffort: 'low' },
  { id: 'beacon-2', name: 'Beacon 2', short: 'Beacon 2', mark: 'knot', input: 3, output: 15, defaultEffort: 'medium' },
]
const effortName: Record<PromptEffort, string> = { low: 'Quick', medium: 'Balanced', high: 'Thorough' }
const toneOf = (list: string[], v: string) => (Math.max(0, list.indexOf(v)) % 4) + 1
/** Thinking lasts 0.5 to 1.2 seconds by effort, at one tick per 40ms. */
const thinkTicks: Record<PromptEffort, number> = { low: 13, medium: 22, high: 30 }
const sections = [
  { key: 'system' as const, title: 'Standing instructions', field: 'Standing instructions template' },
  { key: 'user' as const, title: 'Message per item', field: 'Message per item template' },
]

/** Word diff with the shared start and end trimmed first. */
function diff(a: string, b: string) {
  const x = a.split(/(\s+)/).filter(Boolean)
  const y = b.split(/(\s+)/).filter(Boolean)
  let p = 0
  while (p < x.length && p < y.length && x[p] === y[p]) p++
  let e = 0
  while (e < x.length - p && e < y.length - p && x[x.length - 1 - e] === y[y.length - 1 - e]) e++
  const xm = x.slice(p, x.length - e)
  const ym = y.slice(p, y.length - e)
  const t: number[][] = Array.from({ length: xm.length + 1 }, () => new Array<number>(ym.length + 1).fill(0))
  for (let i = xm.length - 1; i >= 0; i--) for (let j = ym.length - 1; j >= 0; j--) t[i][j] = xm[i] === ym[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1])
  const out: { k: 'same' | 'del' | 'ins'; w: string }[] = x.slice(0, p).map((w) => ({ k: 'same' as const, w }))
  let i = 0
  let j = 0
  while (i < xm.length && j < ym.length) {
    if (xm[i] === ym[j]) { out.push({ k: 'same', w: xm[i] }); i++; j++ }
    else if (t[i + 1][j] >= t[i][j + 1]) out.push({ k: 'del', w: xm[i++] })
    else out.push({ k: 'ins', w: ym[j++] })
  }
  while (i < xm.length) out.push({ k: 'del', w: xm[i++] })
  while (j < ym.length) out.push({ k: 'ins', w: ym[j++] })
  return [...out, ...x.slice(x.length - e).map((w) => ({ k: 'same' as const, w }))]
}

/** Cross fades a label when `id` changes. Instant when motion is reduced. */
function Swap({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={id}
        className={s.swap}
        initial={reduce ? false : { opacity: 0, y: 2 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduce ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: { duration: duration.instant, ease: easing.exit } }}
        transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  )
}

/** Text with {{variables}} drawn as chips. Same metrics as the textarea above it, so they line up. */
function Mirror({ text, vars, active, flash }: { text: string; vars: string[]; active: string | null; flash: { name: string; at: number } | null }) {
  const parts = text.split(/(\{\{\w+\}\})/g)
  return (
    <div className={s.mirror} aria-hidden>
      {parts.map((p, i) => {
        const m = /^\{\{(\w+)\}\}$/.exec(p)
        if (!m) return <Fragment key={i}>{p}</Fragment>
        const flashing = flash?.name === m[1]
        return <span key={flashing && flash ? `${i}-${flash.at}` : i} className={s.chip} data-active={active === m[1] || undefined} data-flash={flashing || undefined} style={{ ['--tone' as string]: `var(--series-${toneOf(vars, m[1])})` }}>{p}</span>
      })}
      {'\n'}
    </div>
  )
}

const replyFor = (v: Record<string, string>, id: string) => {
  const first = (v.presenter ?? 'your host').split(' ')[0]
  const news = v.headline ?? 'there is news'
  const rule = v.house_rules ?? ''
  if (id === 'dog') return `This is ${first} with a lost pet call. ${news}. ${rule} If you see the dog, keep it calm and ring the station line. We will read this again after the next song.`
  if (id === 'gale') return `${first} here with a warning. ${news}. Bring boats in and tie down anything loose. ${rule} We will update you as soon as the harbour office confirms more.`
  return `${first} here with a travel note. ${news}. ${rule} Please be on the quay early. We will say it again if anything changes.`
}

export interface PromptLabProps {
  /** Name of the prompt, shown in the header. */
  name?: string
  /** Saved versions, newest first. */
  versions?: PromptVersion[]
  /** The version production serves at first. Defaults to the newest. */
  productionId?: string
  /** Saved test items. The first one is loaded on mount. */
  testCases?: PromptTestCase[]
  /** Called when a version is promoted, and again with the ids swapped on undo. */
  onPromote?: (versionId: string, previousId: string | null) => void
  /** Called with the draft after every edit. */
  onTemplateChange?: (template: { system: string; user: string }) => void
  /** Class on the root element. */
  className?: string
}

/** A workbench for the Skerrow FM desk: a version index on the left, two templates with variable chips, test items and a header-run output. Runs are simulated. */
export function PromptLab({ name = 'Bulletin read', versions = sampleVersions, productionId, testCases = sampleCases, onPromote, onTemplateChange, className }: PromptLabProps) {
  const reduce = useReducedMotion()
  const [open, setOpen] = useState(versions[0].id)
  const [prod, setProd] = useState(productionId ?? versions[0].id)
  const [undo, setUndo] = useState<string | null>(null)
  const [draft, setDraft] = useState({ system: versions[0].system, user: versions[0].user })
  const [caseId, setCaseId] = useState(testCases[0].id)
  const [values, setValues] = useState<Record<string, string>>(testCases[0].values)
  const [modelId, setModelId] = useState(models[0].id)
  const [effort, setEffort] = useState<PromptEffort>(models[0].defaultEffort)
  const [engineOpen, setEngineOpen] = useState(false)
  const [compare, setCompare] = useState(false)
  const [focusVar, setFocusVar] = useState<string | null>(null)
  const [run, setRun] = useState<{ phase: 'idle' | 'thinking' | 'writing' | 'done' | 'error' | 'stopped'; count: number; tick: number; failedOnce: boolean }>({ phase: 'idle', count: 0, tick: 0, failedOnce: false })
  const [live, setLive] = useState('')
  const model = models.find((m) => m.id === modelId) ?? models[0]
  const version = versions.find((v) => v.id === open) ?? versions[0]
  const prevVersion = versions[versions.indexOf(version) + 1]
  const all = useMemo(() => variablesOf(`${draft.user}\n${draft.system}`), [draft])
  const [flash, setFlash] = useState<{ name: string; at: number } | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [panelH, setPanelH] = useState<number | null>(null)
  const holdRef = useRef(0)
  const missing = all.filter((v) => !values[v])
  const caseLabel = testCases.find((c) => c.id === caseId)?.label ?? ''
  const reply = useMemo(() => replyFor(values, caseId), [values, caseId])
  const words = useMemo(() => reply.match(/\S+\s*/g) ?? [], [reply])
  const grow = { ...collapse, transition: reduce ? transitions.instant : collapse.transition }

  const edit = (key: 'system' | 'user', v: string) => {
    const next = { ...draft, [key]: v }
    setFlash(null)
    setDraft(next)
    onTemplateChange?.(next)
  }
  const loadVersion = (v: PromptVersion) => {
    setOpen(v.id)
    setDraft({ system: v.system, user: v.user })
    setCompare(false)
    setLive(`Opened ${v.label}`)
  }
  const promote = () => {
    const prev = prod
    setProd(open)
    setUndo(prev)
    onPromote?.(open, prev)
    setLive(`${version.label} is now on air`)
  }
  const undoPromote = () => {
    if (!undo) return
    const cur = prod
    setProd(undo)
    onPromote?.(undo, cur)
    setUndo(null)
    setLive(`On air restored to ${undo}`)
  }
  const start = () => {
    setRun((r) => ({ ...r, phase: 'thinking', count: 0, tick: 0 }))
    setLive('Run started. The reply is simulated.')
  }
  const stop = () => {
    setRun((r) => ({ ...r, phase: 'stopped' }))
    setLive('Stopped')
  }
  const running = run.phase === 'thinking' || run.phase === 'writing'
  useInterval(() => {
    setRun((r) => {
      const tick = r.tick + 1
      if (r.phase === 'thinking') {
        if (tick < thinkTicks[effort]) return { ...r, tick }
        if (caseId === 'gale' && !r.failedOnce) return { ...r, phase: 'error', failedOnce: true, tick }
        return { ...r, phase: 'writing', tick, count: 3 }
      }
      const count = Math.min(words.length, r.count + 3 + (tick % 4))
      return { ...r, tick, count, phase: count >= words.length ? 'done' : 'writing' }
    })
  }, running ? 40 : null)
  useEffect(() => {
    if (run.phase === 'done') setLive('Reply ready')
    if (run.phase === 'error') setLive('Run failed. Retry is available.')
  }, [run.phase])

  const cost = ((Math.round((draft.system.length + draft.user.length) / 4) * model.input + words.length * 1.4 * model.output) / 1e6).toFixed(4)
  const footer =
    run.phase === 'idle' ? `Simulated reply for ${caseLabel}` : run.phase === 'thinking' ? 'Reading the template' : run.phase === 'error' ? 'Run failed: the engine is busy' : run.phase === 'stopped' ? 'Stopped' : run.phase === 'writing' ? 'Writing the read' : 'Reply'
  const shown = words.slice(0, run.count).join('')
  const wordList = words.slice(0, run.count)
  useEffect(() => {
    const el = panelRef.current
    if (!el) return
    const measure = () => {
      const h = el.offsetHeight
      // A rerun holds the panel at its tallest height until the new reply is in.
      if (running) holdRef.current = Math.max(holdRef.current, h)
      else holdRef.current = h
      setPanelH(running ? holdRef.current : h)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [running])

  return (
    <div
      className={`${s.root} ${className ?? ''}`}
      data-house
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); if (!running) start() }
        else if (e.key === 'Escape' && compare) setCompare(false)
      }}
    >
      <div className={s.frame}>
        <header className={s.head}>
          <h3 className={s.name}>{name}</h3>
          <span className={s.headNote}>
            Editing {version.label}
            <Swap id={prod === version.id ? 'p' : 'o'}>{prod === version.id ? <span className={s.prodTag}><Check size={iconSize.sm} aria-hidden />On air</span> : <span className={s.muted}>Not on air</span>}</Swap>
          </span>
        </header>

        <div className={s.layout}>
          <aside className={s.index} aria-label="Version index">
            <h4 className={s.blockTitle}>Versions</h4>
            <div role="radiogroup" aria-label="Versions" className={s.vlist}>
              <GlideHighlight hover="[data-glide-row]" className={s.glide} />
              {versions.map((v) => (
                // reuse-ok: each version is a full-width radio row with avatar and two lines, one hit area
                <button key={v.id} type="button" role="radio" aria-checked={v.id === open} data-glide-row="" className={s.vrow} onClick={() => loadVersion(v)}>
                  <img src={v2Avatar(v.author.name)} alt="" width={24} height={24} className={s.avatar} />
                  <span className={s.vtext}>
                    <span><b>{v.label}</b> {v.message}</span>
                    <span className={s.muted}>{v.author.name} · {v.when}</span>
                  </span>
                  {/* reuse-ok: a labelled "On air" badge that travels on promote, not a selection pill */}
                  {prod === v.id && <motion.span layoutId="prod-marker" transition={reduce ? transitions.instant : transitions.spring} className={s.prodTag}><Check size={iconSize.sm} aria-hidden />On air</motion.span>}
                </button>
              ))}
            </div>
            <div className={s.vfoot}>
              <Button type="button" variant="ghost" size="sm" className={s.textBtn} disabled={!prevVersion} aria-pressed={compare} onClick={() => setCompare(!compare)}><GitCompare size={iconSize.sm} aria-hidden />Compare with {prevVersion?.label ?? 'earlier'}</Button>
              <Button type="button" variant="ghost" size="sm" className={s.textBtn} disabled={prod === open} onClick={promote}>Promote to production</Button>
              {undo && <Button type="button" variant="ghost" size="sm" className={s.textBtn} onClick={undoPromote}><Undo2 size={iconSize.sm} aria-hidden />Undo</Button>}
            </div>
            {/* reuse-ok: full-width disclosure row (mark, engine, effort, chevron), one hit area */}
            <button type="button" className={s.engineBtn} aria-expanded={engineOpen} aria-controls="pl-engine" onClick={() => setEngineOpen(!engineOpen)}>
              <ModelMark mark={model.mark} size={14} />
              <span className={s.engineText}>Engine <Swap id={model.id}>{model.short}</Swap> <span className={s.muted}><Swap id={effort}>{effortName[effort]}</Swap></span></span>
              <ChevronDown size={iconSize.sm} aria-hidden className={s.chev} data-open={engineOpen || undefined} />
            </button>
            <AnimatePresence initial={false}>
              {engineOpen && (
                <motion.div key="engine" id="pl-engine" className={s.engineWrap} {...grow}>
                  <div role="radiogroup" aria-label="Model" className={s.vlist}>
                    {models.map((m) => (
                      // reuse-ok: full-width model row with mark and tick, one hit area
                      <button key={m.id} type="button" role="radio" aria-checked={m.id === modelId} data-glide-row="" className={s.vrow} onClick={() => { setModelId(m.id); setEffort(m.defaultEffort) }}>
                        <ModelMark mark={m.mark} size={16} />
                        <span className={s.vtext}>{m.name}</span>
                        {m.id === modelId && <Check size={iconSize.md} aria-hidden />}
                      </button>
                    ))}
                  </div>
                  <div className={s.seg}>
                    <SegmentedControl fullWidth label="Effort" value={effort} onValueChange={(v) => setEffort(v as PromptEffort)} options={(['low', 'medium', 'high'] as const).map((e) => ({ value: e, label: effortName[e] }))} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </aside>

          <div className={s.main}>
            {sections.map((sec) => {
              const tokens = Math.round(draft[sec.key].length / 3.8)
              return (
                <section key={sec.key} className={s.section} aria-label={sec.title}>
                  <div className={s.sectionHead}>
                    <h4 className={s.sectionTitle}>{sec.title}</h4>
                    <span className={s.tokens}>{compare ? `Comparing with ${prevVersion?.label}` : <><InlineCounter value={tokens} label="" /> tokens</>}</span>
                  </div>
                  {compare && prevVersion ? (
                    <div className={s.diff} role="group" aria-label={`${sec.title}, changes since ${prevVersion.label}`}>
                      {diff(prevVersion[sec.key], draft[sec.key]).map((d, i) =>
                        d.k === 'same' ? <Fragment key={i}>{d.w}</Fragment> : d.k === 'ins' ? <ins key={i}><span className={s.sr}>Added </span>{d.w}</ins> : <del key={i}><span className={s.sr}>Removed </span>{d.w}</del>,
                      )}
                    </div>
                  ) : (
                    <div className={s.editor}>
                      <Mirror text={draft[sec.key]} vars={all} active={focusVar} flash={flash} />
                      {/* reuse-ok: canvas-like editor, a transparent textarea laid exactly over the highlighted mirror */}
                      <textarea
                        className={s.area}
                        aria-label={sec.field}
                        value={draft[sec.key]}
                        spellCheck={false}
                        onChange={(e) => edit(sec.key, e.target.value)}
                      />
                    </div>
                  )}
                </section>
              )
            })}
            <p className={s.hint}>Write <Kbd size="sm">{'{{'}</Kbd> to insert a placeholder</p>

            <section className={s.section} aria-label="Test item">
              <div className={s.sectionHead}><h4 className={s.sectionTitle}>Test item</h4></div>
              <div role="radiogroup" aria-label="Saved bulletin items" className={s.cases}>
                <GlideHighlight hover="[data-glide-row]" className={s.glide} />
                {testCases.map((c) => (
                  // reuse-ok: each test item is a full-width radio row, one hit area
                  <button key={c.id} type="button" role="radio" aria-checked={caseId === c.id} data-glide-row="" className={s.caseBtn} onClick={() => { setCaseId(c.id); setValues(c.values); setRun((r) => ({ ...r, phase: 'idle', count: 0 })) }}>
                    {c.label}
                  </button>
                ))}
              </div>
              <div className={s.vars}>
                {all.map((v) => (
                  <label key={v} className={s.field} style={{ ['--tone' as string]: `var(--series-${toneOf(all, v)})` }}>
                    <span className={s.fieldLabel}>{v}</span>
                    {/* reuse-ok: key and value grid with the variable colour on its label; Input would stack its own label above */}
                    <input
                      className={s.input}
                      value={values[v] ?? ''}
                      onFocus={() => setFocusVar(v)}
                      onBlur={() => setFocusVar(null)}
                      onChange={(e) => { setValues({ ...values, [v]: e.target.value }); setFlash({ name: v, at: (flash?.at ?? 0) + 1 }) }}
                      aria-invalid={!values[v] || undefined}
                    />
                  </label>
                ))}
              </div>
              {missing.length > 0 && <p className={s.warn}>Missing values: {missing.join(', ')}</p>}
            </section>

            <section className={s.section} aria-label="Reply">
              <div className={s.sectionHead}>
                <h4 className={s.sectionTitle}>Reply</h4>
                <Button type="button" variant="primary" size="sm" className={s.run} onClick={() => (running ? stop() : start())} shortcut={running || run.phase === 'error' ? undefined : 'Ctrl+Enter'} aria-keyshortcuts="Control+Enter Meta+Enter">
                  <Swap id={running ? 'stop' : run.phase === 'error' ? 'retry' : 'run'}>
                    {running ? <><Square size={iconSize.sm} fill="currentColor" aria-hidden />Stop</> : run.phase === 'error' ? <><RotateCcw size={iconSize.sm} aria-hidden />Retry</> : <><Play size={iconSize.sm} aria-hidden />Run</>}
                  </Swap>
                </Button>
              </div>
              <motion.div className={s.outWrap} initial={false} animate={panelH === null ? undefined : { height: panelH }} transition={reduce ? transitions.instant : transitions.spring}>
                <div ref={panelRef} className={s.out} data-state={run.phase}>
                  <p className={s.status}>
                    <Swap id={footer}>{footer}</Swap>
                  </p>
                  {shown && <p className={s.reply}>{wordList.map((w, i) => <motion.span key={i} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}>{w}</motion.span>)}</p>}
                  {run.phase === 'done' && <p className={s.meta}>0.9s · {Math.round(words.length * 1.4)} tokens · ${cost}</p>}
                </div>
              </motion.div>
            </section>
          </div>
        </div>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </div>
  )
}
