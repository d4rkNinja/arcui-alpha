'use client'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, Brain, Bug, Camera, Check, FileText, Globe, HardDrive, Mic, Paperclip, PenLine, Plus, RotateCcw, Square, Terminal, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { ModelPicker, type Effort, type PickerMark, type PickerModel } from './model-picker'
import { useKeepFocus } from '../../components/ai/sim/sim'
import styles from './prompt-composer.module.css'

export type ComposerEffort = 'Low' | 'Medium' | 'High'

export interface ComposerModel {
  id: string
  /** Full name shown on the model button and in the menu. */
  name: string
  /** Short name kept for hosts that show it elsewhere. */
  short: string
  /** One line description in the menu. */
  note: string
  /** Glyph family for the model. */
  mark: 'claude' | 'openai' | 'gemini'
  defaultEffort: ComposerEffort
  /** Groups the model under More models. */
  provider?: string
}

export interface Suggestion {
  id: string
  label: string
  prompt: string
  icon?: 'summary' | 'draft' | 'bug'
}

export interface ComposerAttachment {
  name: string
  kind: 'file' | 'paste' | 'drive' | 'github' | 'screenshot'
}

export interface ComposerMessage {
  text: string
  /** Commands and mentions found in the text. */
  tokens: string[]
  attachments: ComposerAttachment[]
  model: string
  effort: ComposerEffort
  webSearch: boolean
  thinking: boolean
}

export const sampleModels: ComposerModel[] = [
  { id: 'atlas-large', name: 'Atlas Large', short: 'Large', note: 'Analysis and code changes', mark: 'claude', defaultEffort: 'Medium', provider: 'Atlas' },
  { id: 'atlas-medium', name: 'Atlas Medium', short: 'Medium', note: 'Drafting and support replies', mark: 'claude', defaultEffort: 'Medium', provider: 'Atlas' },
  { id: 'atlas-mini', name: 'Atlas Mini', short: 'Mini', note: 'Short lookups', mark: 'claude', defaultEffort: 'Low', provider: 'Atlas' },
  { id: 'meridian-code', name: 'Meridian Code', short: 'Code', note: 'Review and refactors', mark: 'openai', defaultEffort: 'High', provider: 'Meridian' },
  { id: 'northwind-long', name: 'Northwind Long', short: 'Long', note: 'Very long files', mark: 'gemini', defaultEffort: 'Medium', provider: 'Northwind' },
]

export const sampleSuggestions: Suggestion[] = [
  { id: 'tickets', label: 'Summarise this week’s tickets', prompt: 'Summarise this week’s support tickets and group them by cause.', icon: 'summary' },
  { id: 'notes', label: 'Draft release notes', prompt: 'Draft release notes for version 4.12 from the merged pull requests.', icon: 'draft' },
  { id: 'timeout', label: 'Explain the checkout timeout', prompt: 'Explain why checkout requests started timing out after release 4.12.', icon: 'bug' },
]

const commands = [
  { value: '/summarise', note: 'Condense a file or thread' },
  { value: '/draft', note: 'Write a first version' },
  { value: '/explain', note: 'Walk through how it works' },
  { value: '/review', note: 'Look for problems' },
]
const mentionGroups = [
  { group: 'Files', options: [{ value: '@payments/client.ts', note: 'TypeScript' }, { value: '@release-4.12.md', note: 'Release notes' }] },
  { group: 'Docs', options: [{ value: '@refund-policy', note: 'Support' }, { value: '@api-keys', note: 'Developer guide' }] },
]
const reply = 'This reply is simulated, so nothing left your browser. Pass onSend and return an async iterable of text to stream a real answer here. Stop cancels the signal you receive.'
const markFor: Record<ComposerModel['mark'], PickerMark> = { claude: 'burst', openai: 'knot', gemini: 'wave' }
const efforts: ComposerEffort[] = ['Low', 'Medium', 'High']
const suggestionIcon = { summary: FileText, draft: PenLine, bug: Bug } as const

type Phase = 'idle' | 'thinking' | 'streaming' | 'done' | 'stopped' | 'error'
type Upload = ComposerAttachment & { id: number; progress: number }
type Option = { value: string; note: string; group?: string }

const isAsyncIterable = (value: unknown): value is AsyncIterable<string> =>
  typeof value === 'object' && value !== null && Symbol.asyncIterator in value

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const id = window.setTimeout(() => { signal.removeEventListener('abort', stop); resolve() }, ms)
    const stop = () => { window.clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }
    signal.addEventListener('abort', stop, { once: true })
  })
}

function Ring({ value, className }: { value: number; className?: string }) {
  const r = 15
  const c = 2 * Math.PI * r
  return (
    <svg className={className} viewBox="0 0 36 36" aria-hidden="true">
      <circle className={styles.ringTrack} cx="18" cy="18" r={r} />
      <circle className={styles.ringValue} cx="18" cy="18" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))} />
    </svg>
  )
}

/** An icon toggle that opens into a labelled chip while it is on, so the active tools can be read at a glance. */
function ToolToggle({ label, short, on, icon: Icon, onToggle }: { label: string; short: string; on: boolean; icon: typeof Globe; onToggle: () => void }) {
  const reduced = useReducedMotion()
  return (
    <Tooltip content={label}>
      <Button type="button" variant="ghost" size="sm" className={styles.toggle} aria-pressed={on} aria-label={label} onClick={onToggle}>
        <Icon size={iconSize.md} aria-hidden="true" />
        <AnimatePresence initial={false}>
          {on && (
            <motion.span key="label" className={styles.toggleLabel} initial={{ width: 0, opacity: 0 }} animate={{ width: 'auto', opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
              <span>{short}</span>
            </motion.span>
          )}
        </AnimatePresence>
      </Button>
    </Tooltip>
  )
}

/** The prompt box of an AI app: files upload in place, / opens commands, @ inserts mentions, a model menu sits in the toolbar and Send becomes Stop while the reply streams. Simulated unless onSend streams. */
export function PromptComposer({
  onSend,
  greeting = 'What are you working on?',
  suggestions = sampleSuggestions,
  models = sampleModels,
  defaultModel,
  placeholder = 'Ask anything, / or @',
  maxLength = 4000,
  className,
}: {
  /** Called with every sent message. Return an async iterable of text deltas to stream a real reply. Stop aborts the signal. */
  onSend?: (message: ComposerMessage, options: { signal: AbortSignal }) => void | Promise<void> | AsyncIterable<string>
  /** Heading shown before the first message. */
  greeting?: string
  /** Up to three starter chips shown under the composer. */
  suggestions?: Suggestion[]
  /** Models in the model menu. */
  models?: ComposerModel[]
  /** Id of the model selected first. Defaults to the first model. */
  defaultModel?: string
  /** Placeholder of the empty textarea. */
  placeholder?: string
  /** Character limit. A ring counter appears at 80 percent. */
  maxLength?: number
  /** Class on the root element. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const area = useRef<HTMLTextAreaElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)
  const nextId = useRef(1)
  const [text, setText] = useState('')
  const [caret, setCaret] = useState(0)
  const [active, setActive] = useState(0)
  const [dismissed, setDismissed] = useState('')
  const [modelId, setModelId] = useState(defaultModel ?? models[0]?.id ?? '')
  const [effort, setEffort] = useState<ComposerEffort>(models.find((m) => m.id === (defaultModel ?? models[0]?.id))?.defaultEffort ?? 'Medium')
  const [web, setWeb] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [listening, setListening] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [uploads, setUploads] = useState<Upload[]>([])
  const [sent, setSent] = useState<ComposerMessage | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [chunks, setChunks] = useState<string[]>([])
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('')

  const pickerModels = useMemo<PickerModel[]>(() => models.map((m) => ({ id: m.id, name: m.name, provider: m.provider ?? 'Other', blurb: m.note, description: m.note, context: '', price: { input: 0, output: 0 }, mark: markFor[m.mark], effort: { levels: ['low', 'medium', 'high'], default: m.defaultEffort.toLowerCase() as Effort } })), [models])
  const providers = useMemo(() => [...new Set(pickerModels.map((m) => m.provider))].map((id) => ({ id, name: id, mark: pickerModels.find((m) => m.provider === id)!.mark! })), [pickerModels])

  useEffect(() => () => abort.current?.abort(), [])
  useInterval(() => setUploads((list) => list.map((u) => (u.progress < 1 ? { ...u, progress: Math.min(1, u.progress + 0.12) } : u))), uploads.some((u) => u.progress < 1) ? 120 : null)
  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [text])

  const busy = phase === 'thinking' || phase === 'streaming'
  const uploading = uploads.some((u) => u.progress < 1)
  const over = text.length > maxLength
  const ready = text.trim().length > 0 && !uploading && !over

  const before = text.slice(0, caret)
  const slash = /(?:^|\n)(\/\S*)$/.exec(before)
  const at = /(?:^|\s)(@\S*)$/.exec(before)
  const trigger = slash?.[1] ?? at?.[1] ?? ''
  const options = useMemo<Option[]>(() => {
    if (!trigger || dismissed === trigger) return []
    const key = trigger.toLowerCase()
    if (trigger.startsWith('/')) return commands.filter((c) => c.value.startsWith(key))
    return mentionGroups.flatMap((g) => g.options.filter((o) => o.value.toLowerCase().startsWith(key)).map((o) => ({ ...o, group: g.group })))
  }, [trigger, dismissed])
  const listOpen = options.length > 0 && !options.some((o) => o.value === trigger)
  const activeIndex = Math.min(active, Math.max(0, options.length - 1))

  const fill = (next: string, pos = next.length) => {
    setText(next)
    setCaret(pos)
    window.requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(pos, pos) })
  }
  const insert = (value: string) => {
    const start = caret - trigger.length
    fill(`${text.slice(0, start)}${value} ${text.slice(caret)}`, start + value.length + 1)
  }

  const addUpload = (name: string, kind: ComposerAttachment['kind'], at = 0) => setUploads((list) => [...list, { id: nextId.current++, name, kind, progress: at }])
  const addFiles = (list: FileList | null) => {
    if (!list?.length) return
    ;[...list].forEach((f) => addUpload(f.name, 'file'))
    setStatus('Uploading files.')
  }

  /** `keep` is what a stopped sample answer had written, so it can carry on instead of starting over. */
  async function run(message: ComposerMessage, keep: string[] = []) {
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setSent(message)
    setChunks(keep)
    if (!keep.length) setProgress(0)
    setPhase(keep.length ? 'streaming' : 'thinking')
    setStatus('Message sent. The reply is simulated unless onSend streams one.')
    try {
      const result = onSend?.(message, { signal: ctrl.signal })
      if (isAsyncIterable(result)) {
        let words = 0
        for await (const delta of result) {
          if (ctrl.signal.aborted) break
          words += delta.split(/\s+/).filter(Boolean).length
          setPhase('streaming')
          setChunks((c) => [...c, delta])
          setProgress(1 - 1 / (1 + words / 40))
        }
      } else {
        await result
        if (!keep.length) await wait(message.thinking || message.webSearch ? 1200 : 650, ctrl.signal)
        setPhase('streaming')
        const words = reply.split(/(?<=\s)/)
        for (let i = keep.length * 2; i < words.length; i += 2) {
          setChunks((c) => [...c, words.slice(i, i + 2).join('')])
          setProgress(Math.min(1, (i + 2) / words.length))
          await wait(reduced ? 20 : 90, ctrl.signal)
        }
      }
      if (ctrl.signal.aborted) throw new DOMException('Aborted', 'AbortError')
      setProgress(1)
      setPhase('done')
      setStatus('Answer complete.')
    } catch (error) {
      if (abort.current !== ctrl) return
      if (ctrl.signal.aborted) { setPhase('stopped'); setStatus('Answer stopped.') }
      else { setPhase('error'); setStatus(`The answer failed: ${error instanceof Error ? error.message : 'unknown error'}`) }
    }
  }

  function send() {
    if (busy) { abort.current?.abort(); return }
    if (!ready) {
      setStatus(uploading ? 'Wait for the attachments to finish.' : over ? 'The message is over the length limit.' : 'Write a message first.')
      return
    }
    const tokens = text.match(/(?:^|\s)([/@]\S+)/g)?.map((t) => t.trim()) ?? []
    const message: ComposerMessage = { text: text.trim(), tokens, attachments: uploads.map(({ name, kind }) => ({ name, kind })), model: modelId, effort, webSearch: web, thinking }
    setText('')
    setCaret(0)
    setUploads([])
    setListening(false)
    void run(message)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (listOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive((activeIndex + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length); return }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insert(options[activeIndex].value); return }
      if (e.key === 'Escape') { e.preventDefault(); setDismissed(trigger); return }
    }
    if (e.key === 'Escape') {
      if (listening) { setListening(false); setStatus('Dictation cancelled.'); return }
      if (busy) { abort.current?.abort(); return }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() }
  }

  function onPaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const pasted = e.clipboardData.getData('text')
    if (pasted.length > 600) {
      e.preventDefault()
      addUpload('Pasted text', 'paste', 1)
      setStatus('The long paste was added as an attachment.')
    }
  }

  // Editing puts the message back in the box; the old answer goes, because it answered the old words.
  function reopen(message?: ComposerMessage) {
    abort.current?.abort()
    abort.current = null
    setSent(null)
    setChunks([])
    setPhase('idle')
    fill(message?.text ?? '')
    setStatus(message ? 'Edit the message and send it again.' : 'New chat.')
  }

  const drag = {
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true) } },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false) },
    onDrop: (e: DragEvent) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files) },
  }

  const toggle = (name: string, value: boolean, set: (v: boolean) => void) => () => {
    set(!value)
    setStatus(`${name} ${value ? 'off' : 'on'}.`)
  }
  const dictate = () => {
    if (listening) {
      const spoken = 'List the open tickets about failed payments.'
      fill(text ? `${text.trimEnd()} ${spoken}` : spoken)
    }
    setListening(!listening)
    setStatus(listening ? 'Sample transcript added.' : 'Listening. Dictation is simulated.')
  }

  const ratio = text.length / maxLength
  const thread = sent !== null
  const still = reduced ? transitions.instant : undefined
  const grow = { ...collapse, transition: reduced ? transitions.instant : collapse.transition }
  const sendLabel = busy ? 'Stop generating' : over ? 'Send, message is over the limit' : uploading ? 'Send after uploads finish' : 'Send message'

  const hold = useKeepFocus<HTMLElement>()
  return (
    <div ref={hold} className={cx(styles.root, thread && styles.thread, className)} data-house="">
      <div className={styles.stage}>
        {thread ? (
          <div className={styles.messages} role="log" aria-label="Conversation">
            <motion.div key={sent.text} className={styles.sent} initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={still ?? transitions.press}>
              <p className={styles.bubble}>{sent.text}</p>
              {sent.attachments.length > 0 && <span className={styles.files}><Paperclip size={iconSize.sm} aria-hidden="true" />{sent.attachments.map((a) => a.name).join(', ')}</span>}
              <span className={styles.actions}>
                <Button type="button" variant="ghost" size="sm" onClick={() => reopen(sent)}><PenLine size={iconSize.sm} aria-hidden="true" />Edit</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => reopen()}>New chat</Button>
              </span>
            </motion.div>
            <div className={styles.answer}>
              {phase === 'thinking' && <TextShimmer>{sent.webSearch ? 'Searching the web' : 'Thinking'}</TextShimmer>}
              {chunks.length > 0 && (sent.webSearch || sent.thinking) && <span className={styles.step}>{[sent.webSearch && 'Searched the web (simulated)', sent.thinking && 'Thought it through (simulated)'].filter(Boolean).join(' · ')}</span>}
              {chunks.length > 0 && <p className={styles.reply}>{chunks.map((c, i) => <span key={i} className={styles.chunk}>{c}</span>)}</p>}
              {phase === 'stopped' && <p className={styles.step}>You stopped this answer.</p>}
              {phase === 'error' && <p className={styles.error}>The answer failed.</p>}
              {(phase === 'done' || phase === 'stopped' || phase === 'error') && (
                <div className={styles.actions}>
                  {phase === 'stopped' && !onSend && chunks.length > 0 && <Button type="button" variant="soft" size="sm" onClick={() => void run(sent, chunks)}>Carry on</Button>}
                  {chunks.length > 0 && <CopyButton value={chunks.join('')} label="Copy answer" iconOnly variant="plain" />}
                  <Button type="button" variant="ghost" size="sm" onClick={() => void run(sent)}><RotateCcw size={iconSize.sm} aria-hidden="true" />Try again</Button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <h2 className={styles.greeting}>{greeting}</h2>
        )}

        <motion.div layout={reduced ? false : 'position'} transition={transitions.spring} className={styles.dock}>
          <div className={styles.composer} data-dragging={dragging || undefined} {...drag}>
            <AnimatePresence initial={false}>
              {listOpen && (
                <motion.div key="list" className={styles.listWrap} {...grow}>
                  <ul className={styles.list} role="listbox" id={`${uid}-list`} aria-label={trigger.startsWith('/') ? 'Commands' : 'Files and docs'}>
                    <GlideHighlight selector="[data-active]" className={styles.glide} />
                    {options.map((o, i) => (
                      <li key={o.value} role="presentation">
                        {o.group && options[i - 1]?.group !== o.group && <span className={styles.group} aria-hidden="true">{o.group}</span>}
                        {/* reuse-ok: listbox option row, one hit area; focus stays in the textarea */}
                        <button type="button" tabIndex={-1} role="option" id={`${uid}-o${i}`} aria-selected={i === activeIndex} data-active={i === activeIndex || undefined} className={styles.option} onPointerMove={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(o.value)}>
                          {trigger.startsWith('/') ? <Terminal size={iconSize.md} aria-hidden="true" /> : <FileText size={iconSize.md} aria-hidden="true" />}
                          <span className={styles.optionValue}>{o.value}</span><span className={styles.optionNote}>{o.note}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence initial={false}>
              {uploads.length > 0 && (
                <motion.div key="chips" className={styles.chipsWrap} {...grow}>
                  <ul className={styles.chips} aria-label="Attachments">
                    <AnimatePresence initial={false} mode="popLayout">
                      {uploads.map((u) => (
                        <motion.li key={u.id} layout={reduced ? false : 'position'} className={styles.attach} initial={reduced ? false : { opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95, transition: reduced ? transitions.instant : transitions.exit }} transition={still ?? transitions.press}>
                          <span className={styles.attachIcon}>{u.progress < 1 ? <Ring value={u.progress} className={styles.ring} /> : <Check size={iconSize.md} aria-hidden="true" />}</span>
                          <span className={styles.attachName}>{u.name}</span>
                          <Button type="button" variant="ghost" size="xs" iconOnly aria-label={u.progress < 1 ? `Cancel upload of ${u.name}` : `Remove ${u.name}`} onClick={() => setUploads((l) => l.filter((x) => x.id !== u.id))}><X size={iconSize.sm} /></Button>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>

            {/* reuse-ok: chromeless auto-growing combobox inside the composer; Textarea forces a visible label, border and minimum height */}
            <textarea
              ref={area}
              className={styles.input}
              rows={1}
              aria-label="Message"
              aria-describedby={`${uid}-hint`}
              aria-controls={listOpen ? `${uid}-list` : undefined}
              aria-activedescendant={listOpen ? `${uid}-o${activeIndex}` : undefined}
              aria-autocomplete="list"
              placeholder={dragging ? 'Drop files to attach them' : listening ? 'Listening…' : placeholder}
              value={text}
              onChange={(e) => { setText(e.target.value); setCaret(e.target.selectionStart); setActive(0); setDismissed('') }}
              onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
              onKeyDown={onKeyDown}
              onPaste={onPaste}
            />
            <span id={`${uid}-hint`} className={styles.srOnly}>Enter sends. Shift Enter adds a line. Type / for commands or @ for files and docs.</span>

            <div className={styles.toolbar}>
              <Menu.Root>
                <Tooltip content="Add to message">
                  <Menu.Trigger asChild><Button type="button" variant="ghost" size="sm" iconOnly aria-label="Add to message" className={styles.add}><Plus size={iconSize.lg} /></Button></Menu.Trigger>
                </Tooltip>
                <Menu.Portal>
                  <Menu.Content data-house="" className={styles.menu} align="start" sideOffset={8} onCloseAutoFocus={(e) => { e.preventDefault(); area.current?.focus() }}>
                    <GlideHighlight className={styles.glide} />
                    <Menu.Item className={styles.menuItem} onSelect={() => files.current?.click()}><Paperclip size={iconSize.md} aria-hidden="true" />Attach files</Menu.Item>
                    <Menu.Item className={styles.menuItem} onSelect={() => { addUpload('refunds-q3.csv', 'drive'); setStatus('The drive is simulated in this preview.') }}><HardDrive size={iconSize.md} aria-hidden="true" />Add from drive</Menu.Item>
                    <Menu.Item className={styles.menuItem} onSelect={() => { addUpload('checkout-error.png', 'screenshot'); setStatus('The screenshot is simulated in this preview.') }}><Camera size={iconSize.md} aria-hidden="true" />Take a screenshot</Menu.Item>
                  </Menu.Content>
                </Menu.Portal>
              </Menu.Root>
              {/* reuse-ok: hidden picker opened from the menu item; FileDropzone has no open() and draws its own target and list */}
              <input ref={files} type="file" multiple className={styles.srOnly} tabIndex={-1} aria-label="Upload files" onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />

              <ToolToggle label="Search the web" short="Search" icon={Globe} on={web} onToggle={toggle('Web search', web, setWeb)} />
              <ToolToggle label="Extended thinking" short="Think" icon={Brain} on={thinking} onToggle={toggle('Extended thinking', thinking, setThinking)} />

              <span className={styles.end}>
                {ratio >= 0.8 && <span className={cx(styles.counter, ratio >= 0.95 && styles.warn)} role="img" aria-label={`${text.length} of ${maxLength} characters`}><Ring value={ratio} className={styles.ring} /></span>}
                <ModelPicker
                  className={styles.picker}
                  variant="inline"
                  showSummary={false}
                  models={pickerModels}
                  providers={providers}
                  value={modelId}
                  onValueChange={setModelId}
                  effort={effort.toLowerCase() as Effort}
                  onEffortChange={(next) => setEffort(efforts.find((e) => e.toLowerCase() === next) ?? 'Medium')}
                />
                <Tooltip content={listening ? 'Stop dictation' : 'Dictate'}>
                  <Button type="button" variant="ghost" size="sm" iconOnly className={styles.mic} aria-pressed={listening} aria-label="Dictate" onClick={dictate}>
                    {listening ? <span className={styles.wave} aria-hidden="true"><i /><i /><i /><i /></span> : <Mic size={iconSize.md} aria-hidden="true" />}
                  </Button>
                </Tooltip>
                <Button type="button" variant={ready || busy ? 'primary' : 'secondary'} size="sm" className={styles.send} data-busy={busy || undefined} aria-disabled={!busy && !ready} aria-label={sendLabel} onClick={send}>
                  {busy && <span className={styles.sendTrack} aria-hidden="true"><motion.span className={styles.sendFill} initial={false} animate={{ scaleX: progress }} transition={still ?? transitions.spring} /></span>}
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={busy ? 'stop' : 'send'} className={styles.glyph} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, y: -6, transition: transitions.exit }} transition={still ?? transitions.morph}>
                      {busy ? <><Square size={iconSize.xs} fill="currentColor" aria-hidden="true" />Stop</> : <ArrowUp size={iconSize.md} aria-hidden="true" />}
                    </motion.span>
                  </AnimatePresence>
                </Button>
              </span>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {!thread && suggestions.length > 0 && (
              <motion.ul key="suggestions" className={styles.suggestions} aria-label="Starting points" exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }}>
                {suggestions.slice(0, 3).map((s) => {
                  const Icon = suggestionIcon[s.icon ?? 'summary']
                  return (
                    <li key={s.id}>
                      <Button type="button" variant="secondary" size="sm" className={styles.suggestion} onClick={() => fill(s.prompt)}><Icon size={iconSize.md} aria-hidden="true" />{s.label}</Button>
                    </li>
                  )
                })}
              </motion.ul>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{status}</p>
    </div>
  )
}
