'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Anchor, CalendarClock, ChevronDown, ChevronLeft, ChevronRight, Compass, CreditCard, FileText, Fuel, LifeBuoy, Lock, Mail, Map, Plug, SendHorizontal, ShieldCheck, Users, Wrench } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { Badge } from '../../components/data-display/badge/badge'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { InputGroup, InputGroupInput } from '../../components/inputs/input-group/input-group'
import { SearchField } from '../../components/inputs/search-field/search-field'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { pop, swap, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { ARTICLES, replyTo, SCHEDULES, SUGGESTIONS, TEAM, type ArticleIcon, type HelpArticle } from './support-widget-data'
import s from './support-widget.module.css'

const icons: Record<ArticleIcon, typeof Mail> = { mail: Mail, calendar: CalendarClock, shield: ShieldCheck, users: Users, card: CreditCard, plug: Plug, file: FileText, anchor: Anchor, lock: Lock, fuel: Fuel, wrench: Wrench, map: Map, compass: Compass }

type View = { name: 'home' } | { name: 'article'; id: string } | { name: 'chat' }
interface Message { id: number; me: boolean; text: string }

export interface SupportWidgetProps {
  /** Called with each message the person sends, so it can be forwarded to your inbox or chat provider. */
  onSend?: (message: string) => void
  /** Called when the help panel opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Starts with the help panel open. */
  defaultOpen?: boolean
  /** Articles for search and the popular list. */
  articles?: HelpArticle[]
}

/** An in-app help launcher that grows into article search, reading and a chat with the team, shown over a sample page. Replies are simulated. */
export function SupportWidget({ onSend, onOpenChange, defaultOpen = true, articles = ARTICLES }: SupportWidgetProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const uid = useId()
  const [open, setOpen] = useState(defaultOpen)
  const [view, setView] = useState<View>({ name: 'home' })
  const [dir, setDir] = useState<1 | -1>(1)
  const [query, setQuery] = useState('')
  const [helpful, setHelpful] = useState<'' | 'yes' | 'no'>('')
  const [messages, setMessages] = useState<Message[]>([{ id: 0, me: false, text: 'Hi, you have reached the support team. What can we help with?' }])
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(false)
  const [announce, setAnnounce] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const rows = useRef<Array<HTMLButtonElement | null>>([])
  const thread = useRef<HTMLDivElement>(null)
  const intent = useRef(false)

  const searching = query.trim().length > 0
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? articles.filter((a) => `${a.title} ${a.summary}`.toLowerCase().includes(q)) : articles.filter((a) => a.popular)
  }, [articles, query])
  const article = view.name === 'article' ? articles.find((a) => a.id === view.id) : undefined

  const toggle = (next: boolean) => {
    intent.current = next
    setOpen(next)
    onOpenChange?.(next)
    if (!next) launcher.current?.focus()
  }
  const go = (next: View, direction: 1 | -1, note: string) => {
    setDir(direction)
    setView(next)
    setHelpful('')
    setAnnounce(note)
    intent.current = true
  }

  /* Focus follows the view. Touch screens focus the panel so the keyboard does not cover it. */
  useEffect(() => {
    if (!intent.current || !open) return
    intent.current = false
    const touch = !!window.matchMedia?.('(pointer: coarse)').matches
    const target = touch ? null : view.name === 'home' ? search.current : view.name === 'chat' ? input.current : null
    ;(target ?? panel.current)?.focus({ preventScroll: true })
  }, [open, view])

  useEffect(() => { thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: reduced ? 'auto' : 'smooth' }) }, [messages, typing, reduced])

  const send = (text: string) => {
    const t = text.trim()
    if (!t) return
    setMessages((m) => [...m, { id: m.length, me: true, text: t }])
    setDraft('')
    // A suggestion disappears once it is sent, so focus moves to the message field before it goes.
    input.current?.focus({ preventScroll: true })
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
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const n = i + (e.key === 'ArrowDown' ? 1 : -1)
    if (n < 0) search.current?.focus()
    else rows.current[n]?.focus()
  }

  const calm = transitions.instant
  const title = view.name === 'chat' ? 'Support team' : view.name === 'article' ? 'Article' : 'How can we help?'

  return (
    <div className={s.stage} data-house="">
      <div className={s.app}>
        <p className={s.brand}><span>Northwind</span></p>
        <div className={s.page}>
          <h2 className={s.pageTitle}>Scheduled exports</h2>
          <p className={s.muted}>Sample workspace, {SCHEDULES.length} schedules</p>
          <ul className={s.schedules}>
            {SCHEDULES.map((x) => (
              <li key={x.name}>
                <span className={s.scheduleText}><span className={s.strong}>{x.name}</span><span className={s.muted}>{x.detail}</span></span>
                <Badge size="sm" tone={x.state === 'Paused' ? 'warning' : 'success'} dot>{x.state}</Badge>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          // reuse-ok: a non modal help panel docked inside the widget; Dialog and Drawer are modal and trap focus
          <motion.div
            key="panel"
            ref={panel}
            id={`${uid}-panel`}
            data-house=""
            className={s.panel}
            // reuse-ok: The floating help panel stays nonmodal so the page remains usable.
            role="dialog"
            aria-label={view.name === 'chat' ? 'Conversation' : 'Help'}
            tabIndex={-1}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); toggle(false) } }}
            {...pop}
            transition={reduced ? calm : transitions.spring}
          >
            <header className={s.header}>
              {view.name !== 'home' && (
                <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Back to help" onClick={() => go({ name: 'home' }, -1, 'Help home.')}><ChevronLeft size={iconSize.md} aria-hidden="true" /></Button>
              )}
              <div className={s.headText}>
                <h3 className={s.headTitle}>{title}</h3>
                {view.name === 'chat' && <p className={s.muted}>Usually replies in about 4 minutes</p>}
              </div>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Close help" onClick={() => toggle(false)}><ChevronDown size={iconSize.md} aria-hidden="true" /></Button>
            </header>

            <div className={s.viewport}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={view.name === 'article' ? view.id : view.name} className={s.view} data-chat={view.name === 'chat' || undefined} {...(reduced ? { initial: false, transition: calm } : swap(dir))}>
                  {view.name === 'home' && (
                    <>
                      <SearchField ref={search} label="Search help" placeholder="Search for answers" value={query} onValueChange={setQuery} onKeyDown={onSearchKey} resultCount={searching ? list.length : undefined} />
                      <p id={`${uid}-h`} className={s.section}>{searching ? 'Matching articles' : 'Popular articles'}</p>
                      {list.length ? (
                        <ul className={s.articles} aria-labelledby={`${uid}-h`}>
                          <GlideHighlight hover="li" className={s.glide} />
                          {list.map((a, i) => {
                            const Icon = icons[a.icon]
                            return (
                              <li key={a.id}>
                                {/* reuse-ok: the whole article row is one hit area */}
                                <button type="button" ref={(n) => { rows.current[i] = n }} className={s.article} onKeyDown={(e) => onRowKey(e, i)} onClick={() => go({ name: 'article', id: a.id }, 1, `${a.title}. Article opened.`)}>
                                  <Icon size={iconSize.md} className={s.articleIcon} aria-hidden="true" />
                                  <span className={s.articleText}>
                                    <span className={s.strong}>{a.title}</span>
                                    <span className={s.summary}>{a.summary}</span>
                                  </span>
                                  <ChevronRight size={iconSize.sm} className={s.articleIcon} aria-hidden="true" />
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      ) : (
                        <EmptyState size="compact" title="No matching articles" description="Try other words, or ask the team below." />
                      )}
                    </>
                  )}
                  {view.name === 'article' && article && (
                    <article>
                      <h4 className={s.readTitle}>{article.title}</h4>
                      <p className={s.readSummary}>{article.summary}</p>
                      <ol className={s.steps}>
                        {article.body.map((p, i) => <li key={p}><span className={s.num} aria-hidden="true">{i + 1}</span><p>{p}</p></li>)}
                      </ol>
                      <div className={s.feedback}>
                        {helpful ? <p role="status">{helpful === 'yes' ? 'Thanks for the feedback.' : 'Sorry about that. Ask the team below.'}</p> : (
                          <>
                            <span>Was this useful?</span>
                            <Button type="button" variant="secondary" size="sm" onClick={() => { panel.current?.focus({ preventScroll: true }); setHelpful('yes') }}>Yes</Button>
                            <Button type="button" variant="secondary" size="sm" onClick={() => { panel.current?.focus({ preventScroll: true }); setHelpful('no') }}>No</Button>
                          </>
                        )}
                      </div>
                    </article>
                  )}
                  {view.name === 'chat' && (
                    <>
                      <div ref={thread} className={s.thread} role="log" aria-label="Conversation" tabIndex={0}>
                        {messages.map((m) => (
                          <motion.p key={m.id} className={s.line} data-me={m.me || undefined} initial={reduced || m.id === 0 ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? calm : transitions.spring}>
                            <span className={s.sr}>{m.me ? 'You: ' : 'Support: '}</span>
                            {m.text}
                          </motion.p>
                        ))}
                        {typing && <p className={s.line}><span className={s.dots} aria-hidden="true"><i /><i /><i /></span><span className={s.sr}>Support is typing</span></p>}
                      </div>
                      {messages.length === 1 && (
                        <div className={s.suggest}>{SUGGESTIONS.map((x) => <Button variant="secondary" size="sm" key={x} type="button" onClick={() => send(x)}>{x}</Button>)}</div>
                      )}
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            <div className={s.foot}>
              {view.name === 'chat' ? (
                <form className={s.compose} onSubmit={submit}>
                  <InputGroup className={s.composeField}>
                    <InputGroupInput ref={input} aria-label="Message" placeholder="Write a message" value={draft} onChange={(e) => setDraft(e.target.value)} />
                  </InputGroup>
                  <Button iconOnly type="submit" aria-label="Send message" disabled={!draft.trim()}><SendHorizontal size={iconSize.md} aria-hidden="true" /></Button>
                </form>
              ) : (
                <Button type="button" size="lg" className={s.talk} onClick={() => go({ name: 'chat' }, 1, 'Chat opened.')}>
                  <span className={s.faces} aria-hidden="true">{TEAM.map((t) => <img key={t.name} src={v2Avatar(t.name)} alt="" />)}</span>
                  Talk to us
                </Button>
              )}
            </div>
            <span className={s.sr} role="status">{announce}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <Button ref={launcher} type="button" size="lg" className={s.launcher} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${uid}-panel` : undefined} onClick={() => toggle(!open)}>
        <LifeBuoy size={iconSize.md} aria-hidden="true" /> Help
      </Button>
    </div>
  )
}

/** Preview starts at the docked launcher; the help panel opens only when the launcher is used. */
export function SupportWidgetDemo() {
  return <SupportWidget defaultOpen={false} />
}
