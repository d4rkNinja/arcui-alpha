'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Anchor, CalendarClock, ChevronLeft, Compass, CreditCard, FileText, Fuel, LifeBuoy, Lock, Mail, Map, Plug, Search, SendHorizontal, ShieldCheck, Users, Wrench, X } from 'lucide-react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { narrowboatArt } from './support-widget-art'
import { ARTICLES, replyTo, SCHEDULES, SUGGESTIONS, type ArticleIcon, type HelpArticle } from './support-widget-data'
import { Button } from '../../components/actions/button/button'
import s from './support-widget.module.css'
import { InputGroup, InputGroupAddon, InputGroupInput } from '../../components/inputs/input-group/input-group'

const icons: Record<ArticleIcon, typeof Mail> = { mail: Mail, calendar: CalendarClock, shield: ShieldCheck, users: Users, card: CreditCard, plug: Plug, file: FileText, anchor: Anchor, lock: Lock, fuel: Fuel, wrench: Wrench, map: Map, compass: Compass }

type View = { name: 'home' } | { name: 'article'; id: string } | { name: 'chat' }
interface Message { id: number; me: boolean; text: string }

export interface SupportWidgetProps {
  /** Called with each message the hirer sends, so it can be forwarded to your inbox or chat provider. */
  onSend?: (message: string) => void
  /** Called when the help drawer opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Starts with the help drawer open. */
  defaultOpen?: boolean
  /** Articles for search and the topic tiles. */
  articles?: HelpArticle[]
}

/** A help drawer docked to the edge of a hire page. Topic tiles lead, a topic finder sits under them and a message box at the foot starts a chat. Wharf desk replies are simulated. */
export function SupportWidget({ onSend, onOpenChange, defaultOpen = true, articles = ARTICLES }: SupportWidgetProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const uid = useId()
  const [open, setOpen] = useState(defaultOpen)
  const [view, setView] = useState<View>({ name: 'home' })
  const [dir, setDir] = useState(1)
  const [query, setQuery] = useState('')
  const [helpful, setHelpful] = useState<'' | 'yes' | 'no'>('')
  const [messages, setMessages] = useState<Message[]>([{ id: 0, me: false, text: 'Hello, this is the wharf desk. What can we help with?' }])
  const [draft, setDraft] = useState('')
  const [opener, setOpener] = useState('')
  const [typing, setTyping] = useState(false)
  const [announce, setAnnounce] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const starter = useRef<HTMLInputElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const rows = useRef<Array<HTMLButtonElement | null>>([])
  const thread = useRef<HTMLDivElement>(null)
  const intent = useRef<'' | 'focus-panel' | 'focus-launcher'>('')
  const coarse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

  const searching = query.trim().length > 0
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? articles.filter((a) => `${a.title} ${a.summary}`.toLowerCase().includes(q)) : articles.filter((a) => a.popular)
  }, [articles, query])
  const article = view.name === 'article' ? articles.find((a) => a.id === view.id) : undefined

  const toggle = (next: boolean) => {
    intent.current = next ? 'focus-panel' : 'focus-launcher'
    setOpen(next)
    onOpenChange?.(next)
  }
  const go = (next: View, d: number, note: string) => { setDir(d); setView(next); setHelpful(''); setAnnounce(note); intent.current = 'focus-panel' }

  useEffect(() => {
    const what = intent.current
    if (!what) return
    intent.current = ''
    if (what === 'focus-launcher') { launcher.current?.focus(); return }
    if (view.name === 'home' && !coarse()) rows.current[0]?.focus()
    else if (view.name === 'chat' && !coarse()) input.current?.focus()
    else body.current?.focus()
  }, [open, view])

  useEffect(() => { thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: reduced ? 'auto' : 'smooth' }) }, [messages, typing, reduced])

  const send = (text: string) => {
    const t = text.trim()
    if (!t) return
    setMessages((m) => [...m, { id: m.length, me: true, text: t }])
    setDraft('')
    setTyping(true)
    onSend?.(t)
    later(() => { setTyping(false); setMessages((m) => [...m, { id: m.length, me: false, text: replyTo(t) }]) }, 1200)
  }
  const submit = (e: FormEvent) => { e.preventDefault(); send(draft) }
  const startChat = (e: FormEvent) => {
    e.preventDefault()
    const t = opener.trim()
    go({ name: 'chat' }, 1, 'Chat opened. The wharf desk usually replies within 9 minutes.')
    if (t) { send(t); setOpener('') }
  }

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); rows.current[Math.max(0, list.length - 1)]?.focus() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); starter.current?.focus() }
    else if (e.key === 'Enter' && list[0]) { e.preventDefault(); go({ name: 'article', id: list[0].id }, 1, `${list[0].title}. Article opened.`) }
  }
  /** Tiles sit in two columns, so the arrows move by one sideways and by two up and down. Search results are a single column. */
  const onTileKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const across = searching ? 1 : 2
    const step: Record<string, number> = { ArrowRight: searching ? 0 : 1, ArrowLeft: searching ? 0 : -1, ArrowDown: across, ArrowUp: -across }
    if (!(e.key in step) || step[e.key] === 0) return
    e.preventDefault()
    const n = i + step[e.key]
    if (n < 0) { search.current?.focus(); return }
    if (n > list.length - 1) { if (e.key === 'ArrowDown') search.current?.focus(); return }
    rows.current[n]?.focus()
  }
  const onPanelKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); toggle(false) } }

  const calm = transitions.instant
  const slide = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : { initial: { opacity: 0, x: 20 * dir }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -20 * dir } }
  const drawer = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : { initial: { opacity: 0, x: '100%' }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: '100%' } }
  const title = view.name === 'chat' ? 'Message the wharf desk' : view.name === 'article' ? 'Article' : 'Hire help'

  return (
    <div className={s.stage} data-house>
      <div className={s.app} aria-hidden="true">
        <div className={s.rail}>
          <span className={s.logo}>Kingfisher Wharf</span>
          <span>Bookings</span><span>Routes</span><span className={s.on}>Handover day</span><span>Paperwork</span>
        </div>
        <div className={s.page}>
          <h3 className={s.pageTitle}>Your handover day</h3>
          <p className={s.pageSub}>Reed Warbler, four berth · Saturday, times are local</p>
          <img className={s.art} src={narrowboatArt} alt="" />
          <ol className={s.steps}>
            {SCHEDULES.map((x, i) => <li key={x.name}><span className={s.num}>{i + 1}</span><span>{x.name}</span><span className={s.pageSub}>{x.detail}</span></li>)}
          </ol>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open ? (
          // reuse-ok: a non modal help panel docked inside the widget; Dialog and Drawer are modal and trap focus
          <motion.div key="panel" data-house className={s.panel} role="dialog" aria-label={view.name === 'chat' ? 'Conversation' : 'Help'} onKeyDown={onPanelKey} {...drawer} transition={reduced ? calm : transitions.spring}>
            <header className={s.header}>
              <div className={s.headRow}>
                {view.name !== 'home' && (
                  <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Back to help" onClick={() => go({ name: 'home' }, -1, 'Help home.')}><ChevronLeft size={iconSize.lg} aria-hidden="true" /></Button>
                )}
                <h3 className={s.headTitle}>
                  <span>{title}</span>
                  {view.name === 'chat' && <span className={s.reply}>Usually replies within 9 minutes</span>}
                </h3>
                <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Close help" onClick={() => toggle(false)}><X size={iconSize.lg} aria-hidden="true" /></Button>
              </div>
            </header>

            <div className={s.viewport}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={view.name === 'article' ? view.id : view.name} ref={body} tabIndex={-1} className={s.view} {...slide} transition={reduced ? calm : transitions.enter}>
                  {view.name === 'home' && (
                    <>
                      <p id={`${uid}-h`} className={s.section}>{searching ? 'Matching topics' : 'Pick a topic'}</p>
                      {list.length > 0 && (
                        <ul className={searching ? s.hits : s.tiles} aria-labelledby={`${uid}-h`}>
                          {list.map((a, i) => {
                            const Icon = icons[a.icon]
                            return (
                              <li key={a.id}>
                                {/* reuse-ok: the whole topic tile is one hit area */}
                                <button type="button" ref={(n) => { rows.current[i] = n }} className={searching ? s.hit : s.tile} onKeyDown={(e) => onTileKey(e, i)} onClick={() => go({ name: 'article', id: a.id }, 1, `${a.title}. Article opened.`)}>
                                  <Icon size={iconSize.lg} className={s.tileIcon} aria-hidden="true" />
                                  <span className={s.tileTitle}>{a.title}</span>
                                  <span className={s.tileMeta}>{a.body.length} {a.body.length === 1 ? 'step' : 'steps'}</span>
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                      {list.length === 0 && <p className={s.empty}>Nothing matches “{query.trim()}”. Write to the wharf desk below and we will help.</p>}
                      <InputGroup className={s.finder}>
                        <InputGroupAddon><Search size={iconSize.md} aria-hidden="true" /></InputGroupAddon>
                        <InputGroupInput ref={search} type="search" aria-label="Find a topic" placeholder="Find a topic" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onSearchKey} />
                      </InputGroup>
                    </>
                  )}
                  {view.name === 'article' && article && (
                    <article className={s.read}>
                      <h4 className={s.readTitle}>{article.title}</h4>
                      <ol className={s.readSteps}>
                        {article.body.map((p, i) => <li key={p}><span className={s.num}>{i + 1}</span><p>{p}</p></li>)}
                      </ol>
                      <div className={s.feedback}>
                        {helpful ? <p role="status">{helpful === 'yes' ? 'Good, glad that worked.' : 'Sorry about that. Write to the wharf desk and we will sort it out.'}</p> : (
                          <>
                            <span>Was this useful?</span>
                            <Button type="button" variant="secondary" size="xs" className={s.chip} onClick={() => setHelpful('yes')}>Yes</Button>
                            <Button type="button" variant="secondary" size="xs" className={s.chip} onClick={() => setHelpful('no')}>No</Button>
                          </>
                        )}
                      </div>
                    </article>
                  )}
                  {view.name === 'chat' && (
                    <div className={s.chat}>
                      <div ref={thread} className={s.thread} role="log" aria-label="Conversation" tabIndex={0}>
                        {messages.map((m) => (
                          <motion.p key={m.id} className={s.line} data-me={m.me || undefined} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? calm : transitions.spring}>
                            <span className={s.who}>{m.me ? 'You' : 'Wharf desk'}</span>
                            <span>{m.text}</span>
                          </motion.p>
                        ))}
                        {typing && <p className={s.line}><span className={s.who}>Wharf desk</span><span className={s.dots} aria-hidden="true"><i /><i /><i /></span><span className={s.srOnly}>Typing</span></p>}
                      </div>
                      {messages.length === 1 && (
                        <div className={s.suggest}>{SUGGESTIONS.map((x) => <Button variant="secondary" size="xs" key={x} type="button" className={s.chip} onClick={() => send(x)}>{x}</Button>)}</div>
                      )}
                      <form className={s.compose} onSubmit={submit}>
                        <InputGroup className={s.composeField}>
                          <InputGroupInput ref={input} aria-label="Message" placeholder="Write a message" value={draft} onChange={(e) => setDraft(e.target.value)} />
                        </InputGroup>
                        <Button variant="primary" iconOnly type="submit" aria-label="Send message" disabled={!draft.trim()}><SendHorizontal size={iconSize.md} aria-hidden="true" /></Button>
                      </form>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {view.name === 'home' && (
              <form className={s.foot} onSubmit={startChat}>
                <label className={s.footLabel} htmlFor={`${uid}-opener`}>Not covered? Write to the wharf desk</label>
                <div className={s.footRow}>
                  <InputGroup className={s.composeField}>
                    <InputGroupInput id={`${uid}-opener`} ref={starter} placeholder="Describe what you need" value={opener} onChange={(e) => setOpener(e.target.value)} />
                  </InputGroup>
                  <Button variant="primary" iconOnly type="submit" aria-label="Start chat"><SendHorizontal size={iconSize.md} aria-hidden="true" /></Button>
                </div>
              </form>
            )}
            <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
          </motion.div>
        ) : (
          <motion.button key="launcher" data-house ref={launcher} type="button" className={s.launcher} aria-haspopup="dialog" aria-expanded={false} onClick={() => toggle(true)} initial={reduced ? { opacity: 0 } : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={reduced ? calm : transitions.press}>
            <LifeBuoy size={iconSize.lg} aria-hidden="true" /><span className={s.launchText}>Help</span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Preview starts at the docked launcher; the help panel opens only when the launcher is used. */
export function SupportWidgetDemo() {
  return <SupportWidget defaultOpen={false} />
}
