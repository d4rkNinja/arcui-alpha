'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, Asterisk, Check, ChevronDown, ChevronLeft, ChevronRight, Copy, Globe, Paperclip, Pencil, Plus, RefreshCw, Search, Square, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, fade, pop, enter, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { Inline, Markdown } from './chat-workspace-markdown'
import {
  models as sampleModels, sampleHistory, sampleQuestion, sampleReply, scriptedReply, suggestions as sampleSuggestions,
  type Chat, type ChatModel, type ChatTurn, type ChatVariant,
} from './chat-workspace-data'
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
  title: 'Add a column to a large table',
  turns: [
    { id: 't1', role: 'user', current: 0, versions: [{ text: sampleQuestion }] },
    { id: 't2', role: 'assistant', current: 0, versions: [sampleReply] },
  ],
}

export interface ChatWorkspaceProps {
  /** Conversations in the title menu. The first one opens. */
  chats?: Chat[]
  /** Models in the header menu. */
  models?: ChatModel[]
  /** Heading of the empty state. */
  greeting?: string
  /** Composer placeholder. */
  placeholder?: string
  /** Prompts offered in the empty state. */
  suggestions?: { label: string; prompt: string }[]
}

/** A chat card with several conversations, a model menu, streaming replies with reasoning, tool chips and citations, versions on edit or retry, and Stop. Replies are scripted samples. */
export function ChatWorkspace({ chats: seed = [firstChat, ...sampleHistory], models = sampleModels, greeting = 'What are we working on?', placeholder = 'Ask anything', suggestions = sampleSuggestions }: ChatWorkspaceProps) {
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
    setChats((all) => [{ id, title: 'New chat', turns: [] }, ...all])
    setActiveId(id)
    say('New chat')
    box.current?.focus()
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
    <section className={s.card} aria-label="AI chat">
      <header className={s.header}>
        <Menu
          label="Conversations"
          items={chats.map((c) => ({ id: c.id, label: c.title }))}
          selected={chat.id}
          onPick={(id) => { if (streaming) stop(); setActiveId(id); stuck.current = true; say(`Opened ${chats.find((c) => c.id === id)?.title ?? ''}`) }}
          trigger={<span className={s.title}>{chat.title}</span>}
        />
        <span className={s.spacer} />
        <Menu
          label="Model"
          items={models.map((m) => ({ id: m.id, label: m.name, note: m.note }))}
          selected={modelId}
          onPick={(id) => { setModelId(id); say(`Model changed to ${models.find((m) => m.id === id)?.name ?? ''}`) }}
          trigger={<span className={s.modelChip}><Asterisk size={14} aria-hidden="true" />{model.name}</span>}
          align="end"
        />
        <button type="button" className={s.newChat} onClick={newChat}><Plus size={14} aria-hidden="true" /><span className={s.hideNarrow}>New chat</span></button>
      </header>

      <div className={s.threadWrap}>
        <div ref={thread} className={s.thread} onScroll={onScroll} tabIndex={0} aria-label="Conversation">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={chat.id} className={s.column} {...(reduced ? fade : enter)}>
              {chat.turns.length === 0 ? (
                <div className={s.empty}>
                  <h3 className={s.greeting}>{greeting}</h3>
                  <ul className={s.suggestions}>
                    {suggestions.slice(0, 3).map((x) => <li key={x.label}><button type="button" className={s.suggestion} onClick={() => send(x.prompt)}><Search size={14} aria-hidden="true" />{x.label}</button></li>)}
                  </ul>
                </div>
              ) : chat.turns.map((turn) => {
                const v = turn.versions[turn.current]
                const phase = phaseOf(turn)
                const sources = v.sources ?? []
                if (turn.role === 'user') {
                  const isEditing = editing !== null && editing.turn === turn.id
                  return (
                    <article key={turn.id} className={s.userTurn} aria-label="You">
                      {editing && isEditing ? (
                        <div className={s.editBox}>
                          <textarea className={s.editField} aria-label="Edit message" autoFocus value={editing.text} onChange={(e) => setEditing({ turn: turn.id, text: e.target.value })}
                            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendEdit(turn, editing.text) } else if (e.key === 'Escape') setEditing(null) }} />
                          <div className={s.editActions}>
                            <button type="button" className={s.textButton} onClick={() => setEditing(null)}>Cancel</button>
                            <button type="button" className={s.sendSmall} onClick={() => sendEdit(turn, editing.text)}>Send</button>
                          </div>
                        </div>
                      ) : (
                        <div className={s.bubble}><Inline text={v.text} sources={[]} /></div>
                      )}
                      {!isEditing && (
                        <div className={s.actions}>
                          <Versions turn={turn} onStep={(d) => setVersion(turn, d)} />
                          <IconButton label="Copy message" onClick={() => copy(v.text, 'Message copied')}><Copy size={14} aria-hidden="true" /></IconButton>
                          <IconButton label="Edit message" onClick={() => setEditing({ turn: turn.id, text: v.text })}><Pencil size={14} aria-hidden="true" /></IconButton>
                        </div>
                      )}
                    </article>
                  )
                }
                const live = phase !== 'idle'
                const shownText = phase === 'text' && run ? reveal(v.text, (run.tick - TOOLS) * 3) : phase === 'idle' ? v.text : ''
                return (
                  <article key={turn.id} className={s.botTurn} aria-label="Assistant" aria-busy={live || undefined}>
                    <Reasoning v={v} phase={phase} reduced={reduced} uid={`${uid}-${turn.id}`} />
                    {v.tools?.map((tool) => (phase === 'thinking' ? null : <ToolChip key={tool.id} tool={tool} sources={sources} running={phase === 'tools'} reduced={reduced} uid={`${uid}-${turn.id}-${tool.id}`} />))}
                    {shownText && <Markdown text={shownText} sources={sources} onCopied={say} />}
                    {v.status === 'stopped' && <p className={s.stopped}>Stopped</p>}
                    {!live && (
                      <div className={s.actions} data-visible="">
                        <IconButton label="Copy reply" onClick={() => copy(v.text, 'Reply copied')}><Copy size={14} aria-hidden="true" /></IconButton>
                        <IconButton label="Retry" onClick={() => retry(turn)} disabled={streaming}><RefreshCw size={14} aria-hidden="true" /></IconButton>
                        <IconButton label="Good response" pressed={v.rating === 'up'} onClick={() => rate(turn, 'up')}><ThumbsUp size={14} aria-hidden="true" /></IconButton>
                        <IconButton label="Bad response" pressed={v.rating === 'down'} onClick={() => rate(turn, 'down')}><ThumbsDown size={14} aria-hidden="true" /></IconButton>
                        <Versions turn={turn} onStep={(d) => setVersion(turn, d)} />
                      </div>
                    )}
                  </article>
                )
              })}
            </motion.div>
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {!atBottom && (
            <motion.button type="button" className={s.jump} {...(reduced ? fade : pop)} onClick={() => { stuck.current = true; thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: reduced ? 'auto' : 'smooth' }) }}>
              <ArrowUp size={14} aria-hidden="true" style={{ transform: 'rotate(180deg)' }} />Jump to latest
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <form className={s.composer} onSubmit={(e) => { e.preventDefault(); if (streaming) stop(); else send() }}>
        <AnimatePresence initial={false}>
          {attached.length > 0 && (
            <motion.ul className={s.files} aria-label="Attachments" {...(reduced ? fade : collapse)}>
              {attached.map((f) => (
                <li key={f} className={s.file}>{f}<button type="button" aria-label={`Remove ${f}`} onClick={() => setAttached(attached.filter((x) => x !== f))}><X size={12} aria-hidden="true" /></button></li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
        <div className={s.field}>
          <input ref={files} type="file" multiple hidden onChange={(e) => { setAttached([...attached, ...[...(e.target.files ?? [])].map((f) => f.name)]); e.target.value = '' }} />
          <button type="button" className={s.attach} aria-label="Attach files" onClick={() => files.current?.click()}><Paperclip size={16} aria-hidden="true" /></button>
          <textarea ref={box} className={s.input} rows={1} aria-label="Message" placeholder={placeholder} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} />
          <button type="submit" className={s.send} aria-label={streaming ? 'Stop reply' : 'Send message'} aria-disabled={!streaming && !canSend ? true : undefined} data-idle={!streaming && !canSend ? '' : undefined}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={streaming ? 'stop' : 'send'} className={s.sendIcon} initial={reduced ? false : { opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press}>
                {streaming ? <Square size={12} fill="currentColor" aria-hidden="true" /> : <ArrowUp size={16} aria-hidden="true" />}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </form>
      <p className={s.srOnly} role="status" aria-live="polite">{message}</p>
    </section>
  )
}

function IconButton({ label, children, onClick, pressed, disabled }: { label: string; children: ReactNode; onClick: () => void; pressed?: boolean; disabled?: boolean }) {
  return <button type="button" className={s.iconButton} aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>{children}</button>
}

function Versions({ turn, onStep }: { turn: ChatTurn; onStep: (delta: number) => void }) {
  if (turn.versions.length < 2) return null
  return (
    <span className={s.versions} role="group" aria-label={`Version ${turn.current + 1} of ${turn.versions.length}`}>
      <button type="button" aria-label="Previous version" disabled={turn.current === 0} onClick={() => onStep(-1)}><ChevronLeft size={14} aria-hidden="true" /></button>
      <span>{turn.current + 1} / {turn.versions.length}</span>
      <button type="button" aria-label="Next version" disabled={turn.current === turn.versions.length - 1} onClick={() => onStep(1)}><ChevronRight size={14} aria-hidden="true" /></button>
    </span>
  )
}

function Reasoning({ v, phase, reduced, uid }: { v: ChatVariant; phase: string; reduced: boolean; uid: string }) {
  const [open, setOpen] = useState(false)
  if (!v.reasoning) return null
  const thinking = phase === 'thinking'
  return (
    <div className={s.reasoning}>
      <button type="button" className={s.thought} aria-expanded={open} aria-controls={uid} disabled={thinking} onClick={() => setOpen(!open)}>
        <Asterisk size={16} className={s.mark} aria-hidden="true" />
        <span className={s.thoughtLabel} data-shimmer={thinking ? '' : undefined}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={thinking ? 'thinking' : 'done'} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
              {thinking ? 'Thinking' : `Thought for ${v.seconds ?? 4}s`}
            </motion.span>
          </AnimatePresence>
        </span>
        {!thinking && <ChevronRight size={14} className={s.chev} data-open={open ? '' : undefined} aria-hidden="true" />}
      </button>
      <AnimatePresence initial={false}>
        {open && <motion.p id={uid} className={s.reasoningText} {...(reduced ? fade : collapse)}>{v.reasoning}</motion.p>}
      </AnimatePresence>
    </div>
  )
}

function ToolChip({ tool, sources, running, reduced, uid }: { tool: { running: string; done: string; summary: string }; sources: { title: string; domain: string; url: string }[]; running: boolean; reduced: boolean; uid: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={s.tool}>
      <button type="button" className={s.toolChip} aria-expanded={open} aria-controls={uid} disabled={running} onClick={() => setOpen(!open)}>
        <Search size={14} aria-hidden="true" />
        <span data-shimmer={running ? '' : undefined}>{running ? tool.running : tool.done}</span>
        {!running && <><span className={s.glyphs} aria-hidden="true"><Globe size={12} /></span><span className={s.dim}>{tool.summary}</span></>}
      </button>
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

interface MenuItem { id: string; label: string; note?: string }

function Menu({ label, items, selected, onPick, trigger, align }: { label: string; items: MenuItem[]; selected: string; onPick: (id: string) => void; trigger: ReactNode; align?: 'end' }) {
  const id = useId()
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return undefined
    const close = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    wrap.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = [...(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
    const at = list.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown') list[(at + 1) % list.length]?.focus()
    else if (e.key === 'ArrowUp') list[(at - 1 + list.length) % list.length]?.focus()
    else if (e.key === 'Escape') { setOpen(false); button.current?.focus() }
    else return
    e.preventDefault()
  }
  return (
    <div ref={wrap} className={s.menuWrap}>
      <button ref={button} type="button" className={s.menuTrigger} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} onKeyDown={(e) => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); setOpen(true) } }}>
        <span className={s.srOnly}>{label}: </span>{trigger}<ChevronDown size={14} aria-hidden="true" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div id={id} role="menu" aria-label={label} className={s.menu} data-align={align} onKeyDown={onKey} {...pop}>
            {items.map((item) => (
              <button key={item.id} type="button" role="menuitemradio" aria-checked={item.id === selected} className={s.menuItem} onClick={() => { onPick(item.id); setOpen(false); button.current?.focus() }}>
                <span className={s.menuLabel}>{item.label}</span>{item.note && <span className={s.dim}>{item.note}</span>}
                {item.id === selected && <Check size={14} aria-hidden="true" className={s.menuCheck} />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default ChatWorkspace
