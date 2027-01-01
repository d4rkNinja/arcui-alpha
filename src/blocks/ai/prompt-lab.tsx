'use client'
import { AnimatePresence, motion } from 'motion/react'
import { GitCompare, Play, RotateCcw, Square, Undo2 } from 'lucide-react'
import { Fragment, useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { collapse, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { InlineCounter } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Input } from '../../components/inputs/input/input'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Fit } from '../../components/kit/fit'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import { ModelPicker, type PickerModel } from './model-picker'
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

const intro = 'You are a support agent for Northwind, a billing software company. Reply in under 120 words.'
const rules = '- Greet {{customer_name}} by first name, once.\n- Quote invoice {{invoice_id}}.\n- Never promise a date billing has not confirmed.\n- If the policy does not cover the request, offer to escalate.'
const ask = 'Reply to {{customer_name}} about this ticket: {{ticket}}.'

export const sampleVersions: PromptVersion[] = [
  { id: 'v4', label: 'v4', message: 'Offer to escalate', author: { name: 'Maya Chen' }, when: '2 days ago', system: `${intro}\n\nFollow this policy: {{policy}}\n\n${rules}`, user: ask },
  { id: 'v3', label: 'v3', message: 'Only confirmed dates', author: { name: 'Tomas Okafor' }, when: '1 week ago', system: `${intro}\n\nFollow this policy: {{policy}}\n\n- Greet {{customer_name}} by first name, once.\n- Quote invoice {{invoice_id}}.\n- Never promise a date billing has not confirmed.`, user: ask },
  { id: 'v2', label: 'v2', message: 'Add the refund policy', author: { name: 'Maya Chen' }, when: '3 weeks ago', system: `${intro}\n\nFollow this policy: {{policy}}\n\n- Greet {{customer_name}} by first name, once.`, user: 'Reply to {{customer_name}} about {{ticket}}.' },
  { id: 'v1', label: 'v1', message: 'First draft', author: { name: 'Sam Rivera' }, when: '2 months ago', system: 'You are a support agent for Northwind.', user: 'Reply about {{ticket}}.' },
]
export const sampleCases: PromptTestCase[] = [
  { id: 'charge', label: 'Double charge', values: { customer_name: 'Elena Park', invoice_id: 'INV-2041', ticket: 'Charged twice this month', policy: 'Refund duplicates in full.' } },
  { id: 'refund', label: 'Late refund', values: { customer_name: 'Jonas Weber', invoice_id: 'INV-1987', ticket: 'Refund has not arrived', policy: 'Refunds take 5 to 10 days.' } },
  { id: 'plan', label: 'Plan change', values: { customer_name: 'Ana Souza', invoice_id: 'INV-2110', ticket: 'Downgrade to the Team plan', policy: 'Downgrades apply next cycle.' } },
]
const models: PickerModel[] = [
  { id: 'atlas-large', name: 'Atlas Large', provider: 'Atlas', mark: 'burst', blurb: 'Careful, detailed replies', description: '', context: '400K', price: { input: 5, output: 25 }, effort: { levels: ['low', 'medium', 'high'], default: 'high' } },
  { id: 'atlas-medium', name: 'Atlas Medium', provider: 'Atlas', mark: 'burst', blurb: 'Everyday support replies', description: '', context: '200K', price: { input: 2, output: 8 }, effort: { levels: ['low', 'medium', 'high'], default: 'low' } },
  { id: 'meridian-code', name: 'Meridian Code', provider: 'Meridian', mark: 'knot', blurb: 'Technical answers', description: '', context: '256K', price: { input: 4, output: 16 }, effort: { levels: ['low', 'medium', 'high'], default: 'medium' } },
]
const toneOf = (list: string[], v: string) => (Math.max(0, list.indexOf(v)) % 4) + 1
/** Thinking lasts 0.5 to 1.2 seconds by effort, at one tick per 40ms. */
const thinkTicks: Record<PromptEffort, number> = { low: 13, medium: 22, high: 30 }
const sections = [
  { value: 'system' as const, label: 'System', field: 'System prompt' },
  { value: 'user' as const, label: 'User', field: 'User message' },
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
  // Neighbouring words of one kind read as one change, not one mark per word.
  return [...out, ...x.slice(x.length - e).map((w) => ({ k: 'same' as const, w }))].reduce<typeof out>((runs, part) => {
    const last = runs[runs.length - 1]
    if (last?.k === part.k) last.w += part.w
    else runs.push({ ...part })
    return runs
  }, [])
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

/** The sample reply follows the template: each rule in the prompt adds or removes a sentence, so editing it changes the run. */
const replyFor = (v: Record<string, string>, template: string) => {
  const first = (v.customer_name || 'there').split(' ')[0]
  const about = (v.ticket || 'your request').toLowerCase()
  return [
    /greet/i.test(template) ? `Hi ${first}, thanks for writing in about this: ${about}.` : `Thanks for writing in about this: ${about}.`,
    template.includes('{{invoice_id}}') && `I have checked invoice ${v.invoice_id || 'on your account'}.`,
    template.includes('{{policy}}') && (v.policy || ''),
    /confirmed|promise a date/i.test(template) && 'I will confirm the date with our billing team before promising one.',
    /escalat/i.test(template) && 'If this does not solve it, I can escalate to a team lead.',
  ].filter(Boolean).join(' ')
}

export interface PromptLabProps {
  /** Name of the prompt, shown in the header. */
  name?: string
  /** Saved versions, newest first. */
  versions?: PromptVersion[]
  /** The version production serves at first. Defaults to the newest. */
  productionId?: string
  /** Saved test cases. The first one is loaded on mount. */
  testCases?: PromptTestCase[]
  /** Called when a version is promoted, and again with the ids swapped on undo. */
  onPromote?: (versionId: string, previousId: string | null) => void
  /** Called with the draft after every edit. */
  onTemplateChange?: (template: { system: string; user: string }) => void
  /** Class on the root element. */
  className?: string
}

/** Edit, test and ship one prompt template: versions with a production marker, variables as chips and a streamed test run. Runs are simulated. */
export function PromptLab({ name = 'Support reply', versions = sampleVersions, productionId, testCases = sampleCases, onPromote, onTemplateChange, className }: PromptLabProps) {
  const reduce = useReducedMotion()
  const uid = useId()
  const [open, setOpen] = useState(versions[0].id)
  const [prod, setProd] = useState(productionId ?? versions[0].id)
  const [undo, setUndo] = useState<string | null>(null)
  const [draft, setDraft] = useState({ system: versions[0].system, user: versions[0].user })
  const [section, setSection] = useState<'system' | 'user'>('system')
  const [caseId, setCaseId] = useState(testCases[0].id)
  const [values, setValues] = useState<Record<string, string>>(testCases[0].values)
  const [modelId, setModelId] = useState(models[0].id)
  const [effort, setEffort] = useState<PromptEffort>('high')
  const [compare, setCompare] = useState(false)
  const [focusVar, setFocusVar] = useState<string | null>(null)
  const [run, setRun] = useState<{ phase: 'idle' | 'thinking' | 'writing' | 'done' | 'error' | 'stopped'; count: number; tick: number; failedOnce: boolean }>({ phase: 'idle', count: 0, tick: 0, failedOnce: false })
  const [live, setLive] = useState('')
  // The last finished replies, so a new run can be compared with the one before it.
  const [history, setHistory] = useState<{ text: string; label: string }[]>([])
  const [against, setAgainst] = useState(false)
  const [flash, setFlash] = useState<{ name: string; at: number } | null>(null)
  const model = models.find((m) => m.id === modelId) ?? models[0]
  const version = versions.find((v) => v.id === open) ?? versions[0]
  const prevVersion = versions[versions.indexOf(version) + 1]
  const all = useMemo(() => variablesOf(`${draft.user}\n${draft.system}`), [draft])
  const missing = all.filter((v) => !values[v])
  const reply = useMemo(() => replyFor(values, `${draft.system}\n${draft.user}`), [values, draft])
  const words = useMemo(() => reply.match(/\S+\s*/g) ?? [], [reply])
  const grow = { ...collapse, transition: reduce ? transitions.instant : collapse.transition }
  const comparing = compare && !!prevVersion

  const edit = (key: 'system' | 'user', v: string) => {
    const next = { ...draft, [key]: v }
    setFlash(null)
    setDraft(next)
    onTemplateChange?.(next)
  }
  const loadVersion = (id: string) => {
    const v = versions.find((x) => x.id === id)
    if (!v) return
    setOpen(v.id)
    setDraft({ system: v.system, user: v.user })
    setLive(`Opened ${v.label}`)
  }
  const promote = () => {
    const prev = prod
    setProd(open)
    setUndo(prev)
    onPromote?.(open, prev)
    setLive(`${version.label} is now in production`)
  }
  const undoPromote = () => {
    if (!undo) return
    const cur = prod
    setProd(undo)
    onPromote?.(undo, cur)
    setUndo(null)
    setLive(`Production restored to ${versions.find((v) => v.id === undo)?.label ?? undo}`)
  }
  const idle = () => setRun((r) => ({ ...r, phase: 'idle', count: 0 }))
  const start = () => {
    setRun((r) => ({ ...r, phase: 'thinking', count: 0, tick: 0 }))
    setAgainst(false)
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
        // One sample case fails the first time, so the error and retry states can be seen.
        if (testCases === sampleCases && caseId === 'plan' && !r.failedOnce) return { ...r, phase: 'error', failedOnce: true, tick }
        return { ...r, phase: 'writing', tick, count: 1 }
      }
      const count = Math.min(words.length, r.count + 1 + (tick % 2))
      return { ...r, tick, count, phase: count >= words.length ? 'done' : 'writing' }
    })
  }, running ? 40 : null)
  useEffect(() => {
    if (run.phase === 'done') {
      setLive('Reply ready')
      const label = `${version.label}, ${testCases.find((c) => c.id === caseId)?.label.toLowerCase()}, ${model.name}`
      setHistory((h) => [{ text: reply, label }, ...h].slice(0, 2))
    }
    if (run.phase === 'error') setLive('Run failed. Retry is available.')
  }, [run.phase]) // eslint-disable-line react-hooks/exhaustive-deps

  const tokens = Math.round(draft[section].length / 3.8)
  const outTokens = Math.round(words.length * 1.4)
  const cost = ((Math.round((draft.system.length + draft.user.length) / 4) * model.price.input + outTokens * model.price.output) / 1e6).toFixed(4)
  const previous = history[1]
  const comparingReply = against && run.phase === 'done' && !!previous
  const status = run.phase === 'thinking' ? 'Thinking' : run.phase === 'writing' ? 'Writing' : run.phase === 'error' ? 'Run failed. The model is busy.' : run.phase === 'stopped' ? 'Stopped' : 'Reply'

  return (
    <div
      className={`${s.root} ${className ?? ''}`}
      data-house
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); if (!running) start() }
        else if (e.key === 'Escape' && compare) setCompare(false)
      }}
    >
      <header className={s.head}>
        <div className={s.heading}>
          <h3 className={s.name}>{name}</h3>
          <p className={s.sub}>Prompt template. Test runs are simulated.</p>
        </div>
        <ModelPicker
          variant="inline"
          showSummary={false}
          className={s.picker}
          models={models}
          featured={models.map((m) => m.id)}
          value={modelId}
          onValueChange={(id) => { setModelId(id); idle() }}
          effort={effort}
          onEffortChange={(e) => setEffort(e as PromptEffort)}
        />
      </header>

      <section className={s.versions} aria-label="Version index">
        <SegmentedControl
          label="Versions"
          value={open}
          onValueChange={loadVersion}
          options={[...versions].reverse().map((v) => ({
            value: v.id,
            label: v.label,
            accessory: prod === v.id ? (
              // reuse-ok: The production marker travels independently of the selected version.
              <motion.span layoutId={`${uid}-live`} transition={reduce ? transitions.instant : transitions.spring} className={s.live}><span className={s.sr}>, in production</span></motion.span>
            ) : undefined,
          }))}
        />
        <p className={s.about}>
          <Swap id={version.id}>
            <span className={s.aboutText}>
              <span>{version.message}</span>
              <span className={s.muted}>{version.author.name}, {version.when}{prod === version.id ? '. In production' : ''}</span>
            </span>
          </Swap>
        </p>
        <div className={s.versionActions}>
          <Button type="button" variant="ghost" size="sm" disabled={!prevVersion} aria-pressed={comparing} onClick={() => setCompare(!compare)}>
            <GitCompare size={iconSize.md} aria-hidden />Changes
          </Button>
          {undo && prod === open ? (
            <Button type="button" variant="secondary" size="sm" onClick={undoPromote}><Undo2 size={iconSize.md} aria-hidden />Undo</Button>
          ) : (
            <Button type="button" variant="secondary" size="sm" disabled={prod === open} onClick={promote}>Promote</Button>
          )}
        </div>
      </section>

      {/* Versions use different variables, so the two columns change height when one is picked. */}
      <Fit>
      <div className={s.layout}>
        <section className={s.column} aria-label="Template">
          <div className={s.columnHead}>
            <SegmentedControl label="Template part" value={section} onValueChange={(v) => setSection(v as 'system' | 'user')} options={sections} />
            <span className={s.tokens}>{comparing ? `Since ${prevVersion.label}` : <><InlineCounter value={tokens} label="" /> tokens</>}</span>
          </div>
          <div className={s.editorStack}>
            {sections.map((sec) => (
              <div key={sec.value} className={s.slot} data-active={section === sec.value || undefined}>
                {comparing ? (
                  <div className={s.diff} role="group" aria-label={`${sec.field}, changes since ${prevVersion.label}`}>
                    {diff(prevVersion[sec.value], draft[sec.value]).map((d, i) =>
                      d.k === 'same' ? <Fragment key={i}>{d.w}</Fragment> : d.k === 'ins' ? <ins key={i}><span className={s.sr}>Added </span>{d.w}</ins> : <del key={i}><span className={s.sr}>Removed </span>{d.w}</del>,
                    )}
                  </div>
                ) : (
                  <div className={s.editor}>
                    <Mirror text={draft[sec.value]} vars={all} active={focusVar} flash={flash} />
                    {/* reuse-ok: canvas-like editor, a transparent textarea laid exactly over the highlighted mirror */}
                    <textarea className={s.area} aria-label={sec.field} value={draft[sec.value]} spellCheck={false} onChange={(e) => edit(sec.value, e.target.value)} />
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className={s.hint}>Type {'{{name}}'} to add a variable.</p>
        </section>

        <section className={s.column} aria-label="Test case">
          <div className={s.columnHead}>
            <SegmentedControl label="Saved test cases" value={caseId} onValueChange={(id) => { const c = testCases.find((x) => x.id === id)!; setCaseId(c.id); setValues(c.values); idle() }} options={testCases.map((c) => ({ value: c.id, label: c.label }))} />
          </div>
          <div className={s.vars}>
            {all.map((v) => (
              <div key={v} className={s.field} style={{ ['--tone' as string]: `var(--series-${toneOf(all, v)})` }}>
                <Input
                  label={v}
                  value={values[v] ?? ''}
                  error={values[v] ? undefined : 'Add a value'}
                  onFocus={() => setFocusVar(v)}
                  onBlur={() => setFocusVar(null)}
                  onChange={(e) => { setValues({ ...values, [v]: e.target.value }); setFlash({ name: v, at: (flash?.at ?? 0) + 1 }) }}
                />
              </div>
            ))}
          </div>
          <Button type="button" variant={running ? 'secondary' : 'primary'} className={s.run} disabled={!running && missing.length > 0} onClick={() => (running ? stop() : start())} aria-keyshortcuts="Control+Enter Meta+Enter">
            <Swap id={running ? 'stop' : run.phase === 'error' ? 'retry' : 'run'}>
              {running ? <><Square size={iconSize.sm} fill="currentColor" aria-hidden />Stop</> : run.phase === 'error' ? <><RotateCcw size={iconSize.md} aria-hidden />Retry</> : <><Play size={iconSize.md} aria-hidden />Run test</>}
            </Swap>
          </Button>
        </section>
      </div>
      </Fit>

      <AnimatePresence initial={false}>
        {run.phase !== 'idle' && (
          <motion.div key="reply" className={s.outWrap} {...grow}>
            <section className={s.out} data-state={run.phase} aria-label="Reply">
              <div className={s.outHead}>
                <span className={s.status}>{running ? <TextShimmer>{status}</TextShimmer> : status}</span>
                <span className={s.outActions}>
                  {run.phase === 'done' && previous && <Button type="button" variant="ghost" size="sm" aria-pressed={comparingReply} onClick={() => setAgainst(!against)}><GitCompare size={iconSize.md} aria-hidden />Compare runs</Button>}
                  {run.phase === 'done' && <CopyButton value={reply} label="Copy reply" iconOnly variant="plain" />}
                </span>
              </div>
              {comparingReply && (
                <>
                  <p className={s.hint}>Against the run before: {previous.label}</p>
                  <div className={s.replyDiff} role="group" aria-label="Changes since the run before">
                    {previous.text === history[0].text
                      ? 'Both runs wrote the same reply.'
                      : diff(previous.text, history[0].text).map((d, i) =>
                        d.k === 'same' ? <Fragment key={i}>{d.w}</Fragment> : d.k === 'ins' ? <ins key={i}><span className={s.sr}>Added </span>{d.w}</ins> : <del key={i}><span className={s.sr}>Removed </span>{d.w}</del>,
                      )}
                  </div>
                </>
              )}
              {!comparingReply && run.count > 0 && run.phase !== 'error' && <p className={s.reply}>{words.slice(0, run.count).map((w, i) => <motion.span key={i} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduce ? transitions.instant : { duration: duration.fast, ease: easing.enter }}>{w}</motion.span>)}</p>}
              {run.phase === 'done' && <p className={s.meta}>{model.name} · 0.9 s · {outTokens} tokens · ${cost} (sample)</p>}
            </section>
          </motion.div>
        )}
      </AnimatePresence>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </div>
  )
}
