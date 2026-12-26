'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, FileText, GitCompare, Package, Play, RotateCcw, Square, Undo2, User } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Popover, PopoverContent, PopoverTrigger } from '../../components/overlays/popover/popover'
import { InlineCounter } from '../../components/kit/kit'
import { ModelMark } from './model-picker'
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

const policyText = '- Greet {{customer_name}} by first name, once.\n- Quote order {{order_id}} so they can find it.\n- Never promise a date the carrier has not confirmed.\n- If the policy does not cover the request, offer to escalate to a team lead.'
const intro = 'You are a support agent for Fernwood, an online home goods store. Write a warm, specific reply in under 120 words.'

export const sampleVersions: PromptVersion[] = [
  { id: 'v4', label: 'v4', message: 'Escalate when the policy falls short', author: { name: 'Hannah Walsh' }, when: '2 days ago', system: `${intro}\n\nFollow this policy exactly: {{policy}}\n\n${policyText}`, user: 'Reply to the latest message from {{customer_name}} about order {{order_id}}.' },
  { id: 'v3', label: 'v3', message: 'Quote the order number', author: { name: 'Daniel Kim' }, when: '1 week ago', system: `${intro}\n\nFollow this policy exactly: {{policy}}\n\n- Greet {{customer_name}} by first name, once.\n- Quote order {{order_id}} so they can find it.\n- Never promise a date the carrier has not confirmed.`, user: 'Reply to the latest message from {{customer_name}} about order {{order_id}}.' },
  { id: 'v2', label: 'v2', message: 'Add the store policy', author: { name: 'Hannah Walsh' }, when: '3 weeks ago', system: `${intro}\n\nFollow this policy exactly: {{policy}}\n\n- Greet {{customer_name}} by first name, once.`, user: 'Reply to {{customer_name}} about order {{order_id}}.' },
  { id: 'v1', label: 'v1', message: 'First draft', author: { name: 'Jordan Reyes' }, when: '2 months ago', system: 'You are a support agent for Fernwood. Write a reply.', user: 'Reply to {{customer_name}}.' },
]
export const sampleCases: PromptTestCase[] = [
  { id: 'late', label: 'Late order', values: { customer_name: 'Priya Raman', order_id: 'FW-48213', policy: 'Refund shipping after 5d.' } },
  { id: 'damaged', label: 'Damaged', values: { customer_name: 'Marcus Johnson', order_id: 'FW-47790', policy: 'Replace damaged items free.' } },
  { id: 'window', label: 'Past window', values: { customer_name: 'Ava Mitchell', order_id: 'FW-41002', policy: 'Returns within 30 days.' } },
]
const models: { id: string; name: string; short: string; mark: 'burst' | 'knot' | 'spark'; input: number; output: number; defaultEffort: PromptEffort }[] = [
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', short: 'Sonnet 5.5', mark: 'burst', input: 2, output: 10, defaultEffort: 'high' },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', short: 'Haiku 5.5', mark: 'burst', input: 0.1, output: 0.5, defaultEffort: 'low' },
  { id: 'gpt-6.1-sol', name: 'GPT-6.1 Sol', short: 'GPT-6.1 Sol', mark: 'knot', input: 3, output: 15, defaultEffort: 'medium' },
]
const effortName: Record<PromptEffort, string> = { low: 'Low', medium: 'Medium', high: 'High' }
const toneOf = (list: string[], v: string) => (Math.max(0, list.indexOf(v)) % 4) + 1
/** Thinking lasts 0.5 to 1.2 seconds by effort, at one tick per 40ms. */
const thinkTicks: Record<PromptEffort, number> = { low: 13, medium: 22, high: 30 }
const icons = [User, Package, FileText]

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

function Swap({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={id} className={s.swap} initial={reduce ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: reduce ? 0 : duration.instant, ease: easing.exit } }} transition={reduce ? { duration: duration.instant * 0 } : { duration: duration.fast, ease: easing.enter }}>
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
  const first = (v.customer_name ?? 'there').split(' ')[0]
  if (id === 'damaged') return `Hi ${first}, I'm sorry your order ${v.order_id} arrived damaged. Our policy is clear: ${v.policy} I have started a replacement and you do not need to send anything back. I will share tracking as soon as the carrier confirms it.`
  if (id === 'window') return `Hi ${first}, thank you for writing about order ${v.order_id}. Our policy says: ${v.policy} This request falls just outside it, so I would like to ask a team lead to take another look. You will hear from us within one business day.`
  return `Hi ${first}, I'm sorry order ${v.order_id} is running late. Our policy says: ${v.policy} I have asked the carrier for an update and will write again as soon as they confirm a date. I won't guess before then.`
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

/** Edit a prompt template with variable chips, run it on saved cases, compare versions and promote one. Runs are simulated. */
export function PromptLab({ name = 'Support reply', versions = sampleVersions, productionId, testCases = sampleCases, onPromote, onTemplateChange, className }: PromptLabProps) {
  const reduce = useReducedMotion()
  const [open, setOpen] = useState(versions[0].id)
  const [prod, setProd] = useState(productionId ?? versions[0].id)
  const [undo, setUndo] = useState<string | null>(null)
  const [draft, setDraft] = useState({ system: versions[0].system, user: versions[0].user })
  const [tab, setTab] = useState<'system' | 'user'>('system')
  const [caseId, setCaseId] = useState(testCases[0].id)
  const [values, setValues] = useState<Record<string, string>>(testCases[0].values)
  const [modelId, setModelId] = useState(models[0].id)
  const [effort, setEffort] = useState<PromptEffort>(models[0].defaultEffort)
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
  const tokens = Math.round((tab === 'system' ? draft.system : draft.user).length / 3.8)
  const reply = useMemo(() => replyFor(values, caseId), [values, caseId])
  const words = useMemo(() => reply.match(/\S+\s*/g) ?? [], [reply])
  const taRefs = useRef<Record<string, HTMLTextAreaElement | null>>({})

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
    setLive(`${version.label} is now in production`)
  }
  const undoPromote = () => {
    if (!undo) return
    const cur = prod
    setProd(undo)
    onPromote?.(undo, cur)
    setUndo(null)
    setLive(`Production restored to ${undo}`)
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
        if (caseId === 'window' && !r.failedOnce) return { ...r, phase: 'error', failedOnce: true, tick }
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
    run.phase === 'idle' ? `Simulated reply · ${caseLabel}` : run.phase === 'thinking' ? 'Thinking' : run.phase === 'error' ? 'Run failed: the model is overloaded' : run.phase === 'stopped' ? 'Stopped' : run.phase === 'writing' ? 'Writing' : 'Reply'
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

  const ed = (key: 'system' | 'user') => (
    <div key={key} className={s.editor} data-hidden={tab !== key || undefined} {...(tab !== key ? { inert: true } : {})} role="tabpanel" id={`pl-${key}`}>
      <Mirror text={draft[key]} vars={all} active={focusVar} flash={flash} />
      <textarea
        ref={(el) => { taRefs.current[key] = el }}
        className={s.area}
        aria-label={key === 'system' ? 'System prompt template' : 'User prompt template'}
        value={draft[key]}
        spellCheck={false}
        onChange={(e) => edit(key, e.target.value)}
      />
    </div>
  )

  return (
    <div
      className={`${s.root} ${className ?? ''}`}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); if (!running) start() }
        else if (e.key === 'Escape' && compare) setCompare(false)
      }}
    >
      <div className={s.card}>
        <header className={s.head}>
          <h3 className={s.name}>{name}</h3>
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className={s.chipBtn}>
                <span>{version.label}</span>
                <Swap id={prod === version.id ? 'p' : version === versions[0] ? 'l' : 'o'}>
                  {prod === version.id ? <span className={s.prodTag}><Check size={14} aria-hidden />Production</span> : version === versions[0] ? <span className={s.muted}>Latest</span> : <span className={s.muted}>Older</span>}
                </Swap>
                <span className={s.sr}>, choose version</span>
                <ChevronDown size={14} aria-hidden className={s.muted} />
              </button>
            </PopoverTrigger>
            <PopoverContent aria-label="Versions" className={s.menu}>
              <div role="radiogroup" aria-label="Versions" className={s.vlist}>
                {versions.map((v) => (
                  <button key={v.id} type="button" role="radio" aria-checked={v.id === open} className={s.vrow} onClick={() => loadVersion(v)}>
                    <img src={v2Avatar(v.author.name)} alt="" width={24} height={24} className={s.avatar} />
                    <span className={s.vtext}>
                      <span><b>{v.label}</b> {v.message}</span>
                      <span className={s.muted}>{v.author.name} · {v.when}</span>
                    </span>
                    {prod === v.id && <motion.span layoutId="prod-marker" transition={reduce ? { duration: duration.instant * 0 } : transitions.spring} className={s.prodTag}><Check size={14} aria-hidden />Production</motion.span>}
                  </button>
                ))}
              </div>
              <div className={s.vfoot}>
                <button type="button" className={s.textBtn} disabled={!prevVersion} onClick={() => setCompare(true)}><GitCompare size={14} aria-hidden />Compare with {prevVersion?.label ?? 'earlier'}</button>
                <button type="button" className={s.textBtn} disabled={prod === open} onClick={promote}>Promote to production</button>
                {undo && <button type="button" className={s.textBtn} onClick={undoPromote}><Undo2 size={14} aria-hidden />Undo</button>}
              </div>
            </PopoverContent>
          </Popover>
          <span className={s.spacer} />
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className={s.modelBtn}>
                <ModelMark mark={model.mark} size={14} />
                <Swap id={model.id}>{model.short}</Swap>
                <span className={s.muted}><Swap id={effort}>{effortName[effort]}</Swap></span>
                <span className={s.sr}>, change model</span>
                <ChevronDown size={14} aria-hidden className={s.muted} />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" aria-label="Model" className={s.menu}>
              <div role="radiogroup" aria-label="Model" className={s.vlist}>
                {models.map((m) => (
                  <button key={m.id} type="button" role="radio" aria-checked={m.id === modelId} className={s.vrow} onClick={() => { setModelId(m.id); setEffort(m.defaultEffort) }}>
                    <ModelMark mark={m.mark} size={16} />
                    <span className={s.vtext}>{m.name}</span>
                    {m.id === modelId && <Check size={16} aria-hidden />}
                  </button>
                ))}
              </div>
              <div role="radiogroup" aria-label="Effort" className={s.seg}>
                {(['low', 'medium', 'high'] as const).map((e) => (
                  <button key={e} type="button" role="radio" aria-checked={effort === e} className={s.segBtn} onClick={() => setEffort(e)}>{effortName[e]}</button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </header>

        <div className={s.tabsRow}>
          <div role="tablist" aria-label="Template" className={s.tabs}>
            {(['system', 'user'] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} aria-controls={`pl-${k}`} className={s.tab} onClick={() => setTab(k)}>
                {tab === k && <motion.span layoutId="pl-tab" className={s.tabBg} transition={reduce ? { duration: duration.instant * 0 } : transitions.spring} />}
                <span className={s.tabText}>{k === 'system' ? 'System' : 'User'}</span>
              </button>
            ))}
          </div>
          <span className={s.tokens}>{compare ? `Comparing with ${prevVersion?.label}` : <><InlineCounter value={tokens} label="" /> tokens</>}</span>
        </div>

        {compare && prevVersion ? (
          <div className={s.diff} aria-label={`Changes since ${prevVersion.label}`}>
            {diff(prevVersion[tab], draft[tab]).map((d, i) =>
              d.k === 'same' ? <Fragment key={i}>{d.w}</Fragment> : d.k === 'ins' ? <ins key={i}><span className={s.sr}>Added </span>{d.w}</ins> : <del key={i}><span className={s.sr}>Removed </span>{d.w}</del>,
            )}
            <button type="button" className={s.textBtn} onClick={() => setCompare(false)}>Back to editing</button>
          </div>
        ) : (
          <div className={s.slot}>
            {ed('system')}
            {ed('user')}
          </div>
        )}
        <p className={s.hint}>Type <kbd className={s.kbd}>{'{{'}</kbd> to add a variable</p>

        <div className={s.vars}>
          {all.map((v, i) => {
            const Icon = icons[i % icons.length]
            return (
              <label key={v} className={s.field} style={{ ['--tone' as string]: `var(--series-${toneOf(all, v)})` }}>
                <span className={s.fieldLabel}><Icon size={14} aria-hidden />{v}</span>
                <input
                  className={s.input}
                  value={values[v] ?? ''}
                  onFocus={() => setFocusVar(v)}
                  onBlur={() => setFocusVar(null)}
                  onChange={(e) => { setValues({ ...values, [v]: e.target.value }); setFlash({ name: v, at: (flash?.at ?? 0) + 1 }) }}
                  aria-invalid={!values[v] || undefined}
                />
              </label>
            )
          })}
        </div>

        <div className={s.actions}>
          <div role="radiogroup" aria-label="Test case" className={s.seg}>
            {testCases.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={caseId === c.id} className={s.segBtn} onClick={() => { setCaseId(c.id); setValues(c.values); setRun((r) => ({ ...r, phase: 'idle', count: 0 })) }}>
                {caseId === c.id && <motion.span layoutId="pl-case" className={s.tabBg} transition={reduce ? { duration: duration.instant * 0 } : transitions.spring} />}
                <span className={s.tabText}>{c.label}</span>
              </button>
            ))}
          </div>
          <button type="button" className={s.run} onClick={() => (running ? stop() : start())} aria-keyshortcuts="Control+Enter Meta+Enter">
            <Swap id={running ? 'stop' : run.phase === 'error' ? 'retry' : 'run'}>
              {running ? <><Square size={13} fill="currentColor" aria-hidden />Stop</> : run.phase === 'error' ? <><RotateCcw size={14} aria-hidden />Retry</> : <><Play size={14} aria-hidden />Run<kbd className={s.runKbd}>Ctrl ↵</kbd></>}
            </Swap>
          </button>
        </div>
        {missing.length > 0 && <p className={s.warn}>Missing values: {missing.join(', ')}</p>}

        <motion.div className={s.outWrap} initial={false} animate={panelH === null ? undefined : { height: panelH }} transition={reduce ? { duration: 0 } : transitions.spring}>
        <footer ref={panelRef} className={s.out} data-state={run.phase}>
          <p className={s.status}>
            <Swap id={footer}>{footer}</Swap>
          </p>
          {shown && <p className={s.reply}>{wordList.map((w, i) => <motion.span key={i} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: duration.fast, ease: easing.enter }}>{w}</motion.span>)}</p>}
          {run.phase === 'done' && <p className={s.meta}>0.9s · {Math.round(words.length * 1.4)} tokens · ${cost}</p>}
        </footer>
        </motion.div>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </div>
  )
}
