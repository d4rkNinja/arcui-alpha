'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { CalendarClock, ChevronDown, ChevronLeft, ChevronRight, CreditCard, FileText, HelpCircle, Mail, Plug, Search, SendHorizontal, ShieldCheck, Users, X } from 'lucide-react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { ARTICLES, replyTo, SCHEDULES, SUGGESTIONS, TEAM, type ArticleIcon, type HelpArticle } from './support-widget-data'
import s from './support-widget.module.css'

const icons: Record<ArticleIcon, typeof Mail> = { mail: Mail, calendar: CalendarClock, shield: ShieldCheck, users: Users, card: CreditCard, plug: Plug, file: FileText }

type View = { name: 'home' } | { name: 'article'; id: string } | { name: 'chat' }
interface Message { id: number; me: boolean; text: string }

export interface SupportWidgetProps {
  /** Called with each message the person sends, so it can be forwarded to your inbox or chat provider. */
  onSend?: (message: string) => void
  /** Called when the panel opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Starts with the help panel open. */
  defaultOpen?: boolean
  /** Articles for search and the popular list. */
  articles?: HelpArticle[]
}

/** A help launcher that opens into article search, an article reader and a chat thread. Agent replies are simulated. */
export function SupportWidget({ onSend, onOpenChange, defaultOpen = true, articles = ARTICLES }: SupportWidgetProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const [open, setOpen] = useState(defaultOpen)
  const [view, setView] = useState<View>({ name: 'home' })
  const [dir, setDir] = useState(1)
  const [query, setQuery] = useState('')
  const [helpful, setHelpful] = useState<'' | 'yes' | 'no'>('')
  const [messages, setMessages] = useState<Message[]>([{ id: 0, me: false, text: 'Hi, this is the Harbor team. What can we help with?' }])
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(false)
  const [announce, setAnnounce] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const rows = useRef<Array<HTMLButtonElement | null>>([])
  const thread = useRef<HTMLDivElement>(null)
  const intent = useRef<'' | 'focus-panel' | 'focus-launcher'>('')
  const coarse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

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
    if (view.name === 'home' && !coarse()) search.current?.focus()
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

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); rows.current[0]?.focus() }
    else if (e.key === 'Enter' && list[0]) { e.preventDefault(); go({ name: 'article', id: list[0].id }, 1, `${list[0].title}. Article opened.`) }
  }
  const onRowKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); rows.current[Math.min(list.length - 1, i + 1)]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (i === 0) search.current?.focus(); else rows.current[i - 1]?.focus() }
  }
  const onPanelKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); toggle(false) } }

  const slide = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : { initial: { opacity: 0, x: 20 * dir }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -20 * dir } }
  const panelMotion = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : { initial: { opacity: 0, scale: 0.92, y: 12 }, animate: { opacity: 1, scale: 1, y: 0 }, exit: { opacity: 0, scale: 0.96, y: 8 } }
  const avatars = (
    <span className={s.faces} aria-hidden="true">
      {TEAM.map((m) => <img key={m.name} src={v2Avatar(m.name)} alt="" className={s.face} />)}
    </span>
  )
  const title = view.name === 'chat' ? 'Talk to us' : view.name === 'article' ? 'Article' : 'How can we help?'

  return (
    <div className={s.stage}>
      <div className={s.app} aria-hidden="true">
        <div className={s.nav}>
          <span className={s.logo}>Harbor</span>
          <span>Dashboards</span><span>Reports</span><span className={s.on}>Exports</span>
          <span className={s.org}>Fieldstone Roasters</span>
        </div>
        <h3 className={s.pageTitle}>Scheduled exports</h3>
        <p className={s.pageSub}>4 schedules · times in UTC</p>
        <ul className={s.schedules}>
          {SCHEDULES.map((x) => <li key={x.name}><span>{x.name}</span><span className={s.pageSub}>{x.detail}</span></li>)}
        </ul>
      </div>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div key="panel" className={s.panel} role="dialog" aria-label={view.name === 'chat' ? 'Conversation' : 'Help'} onKeyDown={onPanelKey} {...panelMotion} transition={reduced ? { duration: 0 } : transitions.spring}>
            <header className={s.header}>
              {view.name !== 'home' && (
                <button type="button" className={s.icon} aria-label="Back to help" onClick={() => go({ name: 'home' }, -1, 'Help home.')}><ChevronLeft size={18} aria-hidden="true" /></button>
              )}
              <h3 className={s.headTitle}>
                {view.name === 'chat' && avatars}
                <span>{title}</span>
                {view.name === 'chat' && <span className={s.reply}>We reply in about 4 min</span>}
              </h3>
              <button type="button" className={s.icon} aria-label="Close help" onClick={() => toggle(false)}>{view.name === 'home' ? <ChevronDown size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}</button>
            </header>

            <div className={s.viewport}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={view.name === 'article' ? view.id : view.name} ref={body} tabIndex={-1} className={s.view} {...slide} transition={reduced ? { duration: 0 } : transitions.enter}>
                  {view.name === 'home' && (
                    <>
                      <div className={s.search}>
                        <Search size={16} aria-hidden="true" />
                        <input ref={search} type="search" aria-label="Search for answers" placeholder="Search for answers" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onSearchKey} />
                      </div>
                      <p id={`${uid}-h`} className={s.section}>{query.trim() ? 'Results' : 'Popular articles'}</p>
                      <ul className={s.list} aria-labelledby={`${uid}-h`}>
                        {list.map((a, i) => {
                          const Icon = icons[a.icon]
                          return (
                            <li key={a.id}>
                              <button type="button" ref={(n) => { rows.current[i] = n }} className={s.article} onKeyDown={(e) => onRowKey(e, i)} onClick={() => go({ name: 'article', id: a.id }, 1, `${a.title}. Article opened.`)}>
                                <Icon size={16} className={s.articleIcon} aria-hidden="true" />
                                <span className={s.articleText}><span className={s.articleTitle}>{a.title}</span><span className={s.articleSummary}>{a.summary}</span></span>
                                <ChevronRight size={16} className={s.chev} aria-hidden="true" />
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                      {list.length === 0 && <p className={s.empty}>No articles match “{query.trim()}”. Talk to us and we will help.</p>}
                    </>
                  )}
                  {view.name === 'article' && article && (
                    <article className={s.read}>
                      <h4 className={s.readTitle}>{article.title}</h4>
                      {article.body.map((p) => <p key={p}>{p}</p>)}
                      <div className={s.feedback}>
                        {helpful ? <p role="status">{helpful === 'yes' ? 'Glad it helped.' : 'Thanks. Talk to us and we will sort it out.'}</p> : (
                          <>
                            <span>Was this helpful?</span>
                            <button type="button" className={s.chip} onClick={() => setHelpful('yes')}>Yes</button>
                            <button type="button" className={s.chip} onClick={() => setHelpful('no')}>No</button>
                          </>
                        )}
                      </div>
                    </article>
                  )}
                  {view.name === 'chat' && (
                    <div className={s.chat}>
                      <div ref={thread} className={s.thread} role="log" aria-label="Conversation" tabIndex={0}>
                        {messages.map((m) => (
                          <motion.p key={m.id} className={s.bubble} data-me={m.me || undefined} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : transitions.spring}>{m.text}</motion.p>
                        ))}
                        {typing && <p className={s.bubble}><span className={s.dots} aria-hidden="true"><i /><i /><i /></span><span className={s.srOnly}>Typing</span></p>}
                      </div>
                      {messages.length === 1 && (
                        <div className={s.suggest}>{SUGGESTIONS.map((x) => <button key={x} type="button" className={s.chip} onClick={() => send(x)}>{x}</button>)}</div>
                      )}
                      <form className={s.compose} onSubmit={submit}>
                        <input ref={input} aria-label="Message" placeholder="Write a message" value={draft} onChange={(e) => setDraft(e.target.value)} />
                        <button type="submit" className={s.send} aria-label="Send message" disabled={!draft.trim()}><SendHorizontal size={16} aria-hidden="true" /></button>
                      </form>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {view.name !== 'chat' && (
              <footer className={s.footer}>
                <button type="button" className={s.talk} onClick={() => go({ name: 'chat' }, 1, 'Conversation opened. We reply in about 4 minutes.')}>
                  {avatars}<span className={s.talkLabel}>Talk to us</span><span className={s.talkMeta}>About 4 min</span>
                </button>
              </footer>
            )}
            <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
          </motion.div>
        ) : (
          <motion.button key="launcher" ref={launcher} type="button" className={s.launcher} aria-haspopup="dialog" aria-expanded={false} onClick={() => toggle(true)} initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press}>
            <HelpCircle size={18} aria-hidden="true" />Help
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
