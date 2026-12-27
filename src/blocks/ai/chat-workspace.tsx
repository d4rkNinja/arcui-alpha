'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Copy, Paperclip, Pencil, Plus, RefreshCw, Square, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, fade, pop, enter, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { leafMark, scoopMark, steamMark } from './chat-workspace-art'
import { Inline, Markdown } from './chat-workspace-markdown'
import {
  models as sampleModels, sampleHistory, sampleQuestion, sampleReply, scriptedReply, suggestions as sampleSuggestions,
  type Chat, type ChatModel, type ChatTurn, type ChatVariant,
} from './chat-workspace-data'
import { Button } from '../../components/actions/button/button'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { Select } from '../../components/inputs/select/select'
import s from './chat-workspace.module.css'

export type { Chat, ChatModel, ChatTurn, ChatVariant }

const THINK = 26
const TOOLS = 44
const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length
function reveal(full: string, words: number) {
  let n = 0
  let out = ''
  for (const tok of full.split(/(\s+)/)) {
    if (tok && !/^\s+$/.test(tok)) {
      if (n >= words) break
      n++
    }
    out += tok
  }
  return out
}

const firstChat: Chat = {
  id: 'main',
  title: 'Water for the Assam flush',
  turns: [
    { id: 't1', role: 'user', current: 0, versions: [{ text: sampleQuestion }] },
    { id: 't2', role: 'assistant', current: 0, versions: [sampleReply] },
  ],
}

export interface ChatWorkspaceProps {
  /** Conversations in the left rail. The first one opens. */
  chats?: Chat[]
  /** Models offered in the choice above the composer. */
  models?: ChatModel[]
  /** Heading of the empty state. */
  greeting?: string
  /** Composer placeholder. */
  placeholder?: string
  /** Prompts offered in the empty state. */
  suggestions?: { label: string; prompt: string }[]
}

/** A tea desk chat: a rail of conversations beside a transcript with the speaker in a margin column, a model choice above the composer, streaming replies with reasoning, tool lines and citations, versions on edit or retry, and Stop. Replies are scripted samples. */
export function ChatWorkspace({ chats: seed = [firstChat, ...sampleHistory], models = sampleModels, greeting = 'What are we pouring today?', placeholder = 'Ask about a tea, a pour or a booking', suggestions = sampleSuggestions }: ChatWorkspaceProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const thread = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const stuck = useRef(true)
  const nextId = useRef(1)
  const [chats, setChats] = useState(seed)
  const [activeId, setActiveId] = useState(seed[0]?.id ?? 'main')
  const [modelId, setModelId] = useState(models[0].id)
  const [run, setRun] = useState<{ chat: string; turn: string; tick: number } | null>(null)
  const [draft, setDraft] = useState('')
  const [attached, setAttached] = useState<string[]>([])
  const [editing, setEditing] = useState<{ turn: string; text: string } | null>(null)
  const [atBottom, setAtBottom] = useState(true)
  const [message, setMessage] = useState('')

  const chat = chats.find((c) => c.id === activeId) ?? chats[0]
  const model = models.find((m) => m.id === modelId) ?? models[0]
  const say = (text: string) => setMessage(text)
  const streaming = run !== null

  const edit = (id: string, fn: (turns: ChatTurn[]) => ChatTurn[]) => setChats((all) => all.map((c) => (c.id === id ? { ...c, turns: fn(c.turns) } : c)))
  const find = (r: { chat: string; turn: string }) => chats.find((c) => c.id === r.chat)?.turns.find((t) => t.id === r.turn)
  const finish = (status: 'done' | 'stopped', visible?: string) => {
    if (!run) return
    const target = run
    setChats((all) => all.map((c) => (c.id !== target.chat ? c : { ...c, turns: c.turns.map((t) => (t.id !== target.turn ? t : { ...t, versions: t.versions.map((v, i) => (i === t.current ? { ...v, status, text: visible ?? v.text } : v)) })) })))
    setRun(null)
    say(status === 'done' ? 'Reply finished' : 'Reply stopped')
  }
  useInterval(() => {
    if (!run) return
    const turn = find(run)
    const v = turn?.versions[turn.current]
    if (!v) { setRun(null); return }
    const next = run.tick + 1
    if (next >= TOOLS + Math.ceil(wordCount(v.text) / 3)) finish('done')
    else setRun({ ...run, tick: next })
  }, run ? 34 : null)
  const stop = () => {
    if (!run) return
    const v = find(run)?.versions[find(run)?.current ?? 0]
    finish('stopped', v ? reveal(v.text, Math.max(0, (run.tick - TOOLS) * 3)) : undefined)
  }

  const start = (chatId: string, turnId: string, prompt: string, attempt: number) => {
    stuck.current = true
    setRun({ chat: chatId, turn: turnId, tick: 0 })
    say('Reply started (simulated)')
    return scriptedReply(prompt, attempt, modelId)
  }
  const send = (raw?: string) => {
    const text = (raw ?? draft).trim()
    if (!text || streaming) return
    const userId = `u${nextId.current++}`
    const botId = `a${nextId.current++}`
    const reply = start(chat.id, botId, text, 0)
    setChats((all) => all.map((c) => (c.id !== chat.id ? c : { ...c, title: c.turns.length ? c.title : text.replace(/`/g, '').slice(0, 40), turns: [...c.turns, { id: userId, role: 'user' as const, current: 0, versions: [{ text }] }, { id: botId, role: 'assistant' as const, current: 0, versions: [reply] }] })))
    setDraft('')
    setAttached([])
  }
  const retry = (turn: ChatTurn) => {
    if (streaming) return
    const index = chat.turns.findIndex((t) => t.id === turn.id)
    const prompt = chat.turns[index - 1]?.versions[chat.turns[index - 1].current].text ?? ''
    const reply = start(chat.id, turn.id, prompt, turn.versions.length)
    edit(chat.id, (turns) => turns.map((t) => (t.id === turn.id ? { ...t, versions: [...t.versions, reply], current: t.versions.length } : t)))
  }
  const sendEdit = (turn: ChatTurn, text: string) => {
    const value = text.trim()
    setEditing(null)
    if (!value || streaming) return
    const index = chat.turns.findIndex((t) => t.id === turn.id)
    const botId = `a${nextId.current++}`
    const reply = start(chat.id, botId, value, 0)
    edit(chat.id, (turns) => [...turns.slice(0, index).concat({ ...turn, versions: [...turn.versions, { text: value }], current: turn.versions.length }), { id: botId, role: 'assistant', current: 0, versions: [reply] }])
  }
  const newChat = () => {
    if (streaming) stop()
    const id = `c${nextId.current++}`
    setChats((all) => [{ id, title: 'New conversation', turns: [] }, ...all])
    setActiveId(id)
    say('New conversation')
    box.current?.focus()
  }
  const openChat = (id: string) => {
    if (id === chat.id) return
    if (streaming) stop()
    setActiveId(id)
    stuck.current = true
    say(`Opened ${chats.find((c) => c.id === id)?.title ?? ''}`)
  }
  const copy = (text: string, note = 'Copied') => {
    void navigator.clipboard?.writeText(text).catch(() => undefined)
    say(note)
  }
  const rate = (turn: ChatTurn, value: 'up' | 'down') => {
    edit(chat.id, (turns) => turns.map((t) => (t.id !== turn.id ? t : { ...t, versions: t.versions.map((v, i) => (i === t.current ? { ...v, rating: v.rating === value ? null : value } : v)) })))
    say('Feedback recorded (simulated)')
  }
  const setVersion = (turn: ChatTurn, delta: number) => {
    const next = Math.min(turn.versions.length - 1, Math.max(0, turn.current + delta))
    edit(chat.id, (turns) => turns.map((t) => (t.id === turn.id ? { ...t, current: next } : t)))
    say(`Version ${next + 1} of ${turn.versions.length}`)
  }

  // Follow new text while the thread is pinned to the bottom.
  useLayoutEffect(() => {
    const node = thread.current
    if (node && stuck.current) node.scrollTop = node.scrollHeight
  })
  const onScroll = () => {
    const node = thread.current
    if (!node) return
    const near = node.scrollHeight - node.scrollTop - node.clientHeight < 48
    stuck.current = near
    setAtBottom(near)
  }
  useEffect(() => {
    const node = box.current
    if (!node) return
    node.style.height = 'auto'
    node.style.height = `${Math.min(node.scrollHeight, 160)}px`
  }, [draft])

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
    else if (e.key === 'Escape' && streaming) { e.preventDefault(); stop() }
  }
  const canSend = draft.trim().length > 0

  const phaseOf = (turn: ChatTurn): 'thinking' | 'tools' | 'text' | 'idle' => (run && run.turn === turn.id ? (run.tick < THINK ? 'thinking' : run.tick < TOOLS ? 'tools' : 'text') : 'idle')

  return (
    <section data-house className={s.root} aria-label="Tea desk chat">
      <div className={s.shell}>
      <aside className={s.rail}>
        <div className={s.railHead}>
          <h3 className={s.railTitle}>Conversations</h3>
          <Button type="button" variant="secondary" size="sm" className={s.newChat} onClick={newChat}><Plus size={iconSize.sm} aria-hidden="true" />Begin thread</Button>
        </div>
        <nav aria-label="Conversations" className={s.railNav}>
          <ul className={s.railList}>
            <ElasticIndicator selector='[aria-current="true"]' className={s.railMark} />
            {chats.map((c) => (
              <li key={c.id}>
                {/* reuse-ok: the whole conversation row is one hit area under the travelling marker */}
                <button type="button" className={s.railItem} aria-current={c.id === chat.id ? 'true' : undefined} onClick={() => openChat(c.id)}>
                  <span className={s.railText}>{c.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <div className={s.main}>
        <header className={s.header}>
          <div className={s.headText}>
            <h3 className={s.title}>{chat.title}</h3>
            <span id={`${uid}-model-note`} className={s.dim}>{model.note}</span>
          </div>
          <div className={s.modelPick}>
            <Select variant="inline" label="Model" aria-describedby={`${uid}-model-note`} value={modelId} onValueChange={(next) => { setModelId(next); say(`Model changed to ${models.find((m) => m.id === next)?.name ?? ''}`) }} options={models.map((m) => ({ value: m.id, label: m.name }))} />
          </div>
        </header>

        <div className={s.threadWrap}>
          <div ref={thread} className={s.thread} onScroll={onScroll} tabIndex={0} aria-label="Conversation">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={chat.id} className={s.column} {...(reduced ? fade : enter)}>
                {chat.turns.length === 0 ? (
                  <div className={s.empty}>
                    <h3 className={s.greeting}>{greeting}</h3>
                    <ul className={s.suggestions}>
                      <GlideHighlight hover="[data-glide-row]" className={s.glide} />
                      {/* reuse-ok: each suggestion is a whole list row */}
                      {suggestions.slice(0, 3).map((x) => <li key={x.label}><button type="button" data-glide-row="" className={s.suggestion} onClick={() => send(x.prompt)}><ChevronRight size={iconSize.sm} aria-hidden="true" />{x.label}</button></li>)}
                    </ul>
                  </div>
                ) : chat.turns.map((turn) => {
                  const v = turn.versions[turn.current]
                  const phase = phaseOf(turn)
                  const sources = v.sources ?? []
                  if (turn.role === 'user') {
                    const isEditing = editing !== null && editing.turn === turn.id
                    return (
                      <article key={turn.id} className={s.turn} aria-label="You">
                        <div className={s.speaker}><span className={s.speakerName}>You</span></div>
                        <div className={s.turnBody}>
                          {editing && isEditing ? (
                            <div className={s.editBox}>
                              {/* reuse-ok: a chromeless editor inside the message box; Textarea draws its own label and border */}
                              <textarea className={s.editField} aria-label="Edit message" autoFocus value={editing.text} onChange={(e) => setEditing({ turn: turn.id, text: e.target.value })}
                                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendEdit(turn, editing.text) } else if (e.key === 'Escape') setEditing(null) }} />
                              <div className={s.editActions}>
                                <Button type="button" variant="ghost" size="sm" className={s.textButton} onClick={() => setEditing(null)}>Cancel</Button>
                                <Button type="button" variant="soft" size="sm" className={s.sendSmall} onClick={() => sendEdit(turn, editing.text)}>Send</Button>
                              </div>
                            </div>
                          ) : (
                            <p className={s.ask}><Inline text={v.text} sources={[]} /></p>
                          )}
                          {!isEditing && (
                            <div className={s.actions}>
                              <Versions turn={turn} onStep={(d) => setVersion(turn, d)} />
                              <IconButton label="Copy message" onClick={() => copy(v.text, 'Message copied')}><Copy size={iconSize.sm} aria-hidden="true" /></IconButton>
                              <IconButton label="Edit message" onClick={() => setEditing({ turn: turn.id, text: v.text })}><Pencil size={iconSize.sm} aria-hidden="true" /></IconButton>
                            </div>
                          )}
                        </div>
                      </article>
                    )
                  }
                  const live = phase !== 'idle'
                  const shownText = phase === 'text' && run ? reveal(v.text, (run.tick - TOOLS) * 3) : phase === 'idle' ? v.text : ''
                  const author = models.find((m) => m.id === v.model)?.name ?? model.name
                  return (
                    <article key={turn.id} className={s.turn} data-bot="" aria-label="Assistant" aria-busy={live || undefined}>
                      <div className={s.speaker}>
                        <img className={s.leaf} src={leafMark} alt="" width="20" height="20" />
                        <span className={s.speakerName}>{author}</span>
                      </div>
                      <div className={s.answer}>
                        <div className={s.answerHead}>
                          <span className={s.answerLabel}>Answer</span>
                          {!live && (
                            <div className={s.reactions}>
                              <IconButton label="Helpful reply" pressed={v.rating === 'up'} onClick={() => rate(turn, 'up')}><ThumbsUp size={iconSize.sm} aria-hidden="true" /></IconButton>
                              <IconButton label="Unhelpful reply" pressed={v.rating === 'down'} onClick={() => rate(turn, 'down')}><ThumbsDown size={iconSize.sm} aria-hidden="true" /></IconButton>
                            </div>
                          )}
                        </div>
                        <div className={s.answerBody}>
                          {phase === 'thinking' && <p className={s.status}><img src={steamMark} alt="" width="16" height="16" /><span data-shimmer="">Working it out</span></p>}
                          {phase === 'tools' && v.tools?.map((tool) => <p key={tool.id} className={s.status}><img src={scoopMark} alt="" width="14" height="14" /><span data-shimmer="">{tool.running}</span></p>)}
                          {shownText && <Markdown text={shownText} sources={sources} onCopied={say} />}
                          {v.status === 'stopped' && <p className={s.stopped}>Stopped</p>}
                        </div>
                        {!live && (
                          <div className={s.answerFoot}>
                            <Reasoning v={v} reduced={reduced} uid={`${uid}-${turn.id}`} />
                            {v.tools?.map((tool) => <ToolChip key={tool.id} tool={tool} sources={sources} reduced={reduced} uid={`${uid}-${turn.id}-${tool.id}`} />)}
                            <div className={s.footActions}>
                              <Versions turn={turn} onStep={(d) => setVersion(turn, d)} />
                              <IconButton label="Copy reply" onClick={() => copy(v.text, 'Reply copied')}><Copy size={iconSize.sm} aria-hidden="true" /></IconButton>
                              <IconButton label="Retry" onClick={() => retry(turn)} disabled={streaming}><RefreshCw size={iconSize.sm} aria-hidden="true" /></IconButton>
                            </div>
                          </div>
                        )}
                      </div>
                    </article>
                  )
                })}
              </motion.div>
            </AnimatePresence>
          </div>
          <AnimatePresence>
            {!atBottom && (
              <motion.div className={s.jump} {...(reduced ? fade : pop)}>
                <Button type="button" variant="secondary" size="sm" onClick={() => { stuck.current = true; thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: reduced ? 'auto' : 'smooth' }) }}>
                  <ArrowDown size={iconSize.sm} aria-hidden="true" />Jump to latest
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <form className={s.composer} onSubmit={(e) => { e.preventDefault(); if (streaming) stop(); else send() }}>
          <AnimatePresence initial={false}>
            {attached.length > 0 && (
              <motion.ul className={s.files} aria-label="Attachments" {...(reduced ? fade : collapse)}>
                {attached.map((f) => (
                  <li key={f} className={s.file}>{f}<Button type="button" variant="ghost" size="xs" iconOnly className={s.fileRemove} aria-label={`Remove ${f}`} onClick={() => setAttached(attached.filter((x) => x !== f))}><X size={iconSize.xs} aria-hidden="true" /></Button></li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
          <div className={s.dock}>
            {/* reuse-ok: a hidden picker opened by the paperclip button; FileDropzone would add a drop area the composer has no room for */}
            <input ref={files} type="file" multiple hidden onChange={(e) => { setAttached([...attached, ...[...(e.target.files ?? [])].map((f) => f.name)]); e.target.value = '' }} />
            <Button type="button" variant="ghost" size="sm" iconOnly className={s.attach} aria-label="Add documents" onClick={() => files.current?.click()}><Paperclip size={iconSize.md} aria-hidden="true" /></Button>
            {/* reuse-ok: the chromeless auto growing composer inside the dock; Textarea draws its own label and border */}
            <textarea ref={box} className={s.input} rows={1} aria-label="Your question" placeholder={placeholder} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} />
            <Button variant="primary" size="sm" iconOnly type="submit" className={s.send} aria-label={streaming ? 'Stop reply' : 'Send message'} aria-disabled={!streaming && !canSend ? true : undefined} data-idle={!streaming && !canSend ? '' : undefined}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={streaming ? 'stop' : 'send'} className={s.sendIcon} initial={reduced ? false : { opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.press}>
                  {streaming ? <Square size={iconSize.xs} fill="currentColor" aria-hidden="true" /> : <ArrowUp size={iconSize.md} aria-hidden="true" />}
                </motion.span>
              </AnimatePresence>
            </Button>
          </div>
        </form>
      </div>
      </div>
      <p className={s.srOnly} role="status" aria-live="polite">{message}</p>
    </section>
  )
}

function IconButton({ label, children, onClick, pressed, disabled }: { label: string; children: ReactNode; onClick: () => void; pressed?: boolean; disabled?: boolean }) {
  return <Button type="button" variant="ghost" size="sm" iconOnly aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>{children}</Button>
}

function Versions({ turn, onStep }: { turn: ChatTurn; onStep: (delta: number) => void }) {
  if (turn.versions.length < 2) return null
  return (
    <span className={s.versions} role="group" aria-label={`Version ${turn.current + 1} of ${turn.versions.length}`}>
      <Button type="button" variant="ghost" size="xs" iconOnly aria-label="Previous version" disabled={turn.current === 0} onClick={() => onStep(-1)}><ChevronLeft size={iconSize.sm} aria-hidden="true" /></Button>
      <span>{turn.current + 1} / {turn.versions.length}</span>
      <Button type="button" variant="ghost" size="xs" iconOnly aria-label="Next version" disabled={turn.current === turn.versions.length - 1} onClick={() => onStep(1)}><ChevronRight size={iconSize.sm} aria-hidden="true" /></Button>
    </span>
  )
}

function Reasoning({ v, reduced, uid }: { v: ChatVariant; reduced: boolean; uid: string }) {
  const [open, setOpen] = useState(false)
  if (!v.reasoning) return null
  return (
    <div className={s.reasoning}>
      <Button type="button" variant="ghost" size="xs" className={s.textToggle} aria-expanded={open} aria-controls={uid} onClick={() => setOpen(!open)}>
        <ChevronRight size={iconSize.sm} className={s.chev} data-open={open ? '' : undefined} aria-hidden="true" />
        Why this answer
      </Button>
      <AnimatePresence initial={false}>
        {open && <motion.p id={uid} className={s.reasoningText} {...(reduced ? fade : collapse)}>{v.reasoning}</motion.p>}
      </AnimatePresence>
    </div>
  )
}

function ToolChip({ tool, sources, reduced, uid }: { tool: { running: string; done: string; summary: string }; sources: { title: string; domain: string; url: string }[]; reduced: boolean; uid: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={s.tool}>
      <Button type="button" variant="ghost" size="xs" className={s.textToggle} aria-expanded={open} aria-controls={uid} onClick={() => setOpen(!open)}>
        <ChevronRight size={iconSize.sm} className={s.chev} data-open={open ? '' : undefined} aria-hidden="true" />
        {tool.done}, {tool.summary}
      </Button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul id={uid} className={s.sourceList} {...(reduced ? fade : collapse)}>
            {sources.map((src, i) => <li key={src.url + i}><a href={src.url} target="_blank" rel="noreferrer"><span className={s.sourceNum}>{i + 1}</span><span className={s.sourceTitle}>{src.title}</span><span className={s.dim}>{src.domain}</span></a></li>)}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

export default ChatWorkspace
