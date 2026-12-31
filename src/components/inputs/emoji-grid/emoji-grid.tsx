'use client'
import { iconSize, scale } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, Car, Clock, Heart, Hand, Leaf, Lightbulb, Search, SearchX, Smile, SmilePlus, Trophy, Utensils, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { enter, fade, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { Popover, PopoverContent, PopoverTrigger } from '../../overlays/popover/popover'
import { categories, everything, popular, toneNames, type Entry } from './emoji-grid-data'
import { ElasticIndicator, GlideHighlight } from '../../../design-system/motion/indicator'
import s from './emoji-grid.module.css'

export type SkinTone = 0 | 1 | 2 | 3 | 4 | 5
export type EmojiSelection = { emoji: string; base: string; name: string; skinTone: SkinTone }

const withTone = (entry: Entry, tone: SkinTone) => (entry.tone && tone ? entry.base.replace(/\uFE0F/g, '') + String.fromCodePoint(0x1f3fa + tone) : entry.base)
const byBase = (base: string) => everything.find((e) => e.base === base)
const categoryIcons: Record<string, LucideIcon> = { smileys: Smile, gestures: Hand, nature: Leaf, food: Utensils, activities: Trophy, travel: Car, objects: Lightbulb, symbols: Heart }

export interface EmojiGridProps {
  /** Called with the chosen emoji, skin tone applied. */
  onSelect?: (emoji: string) => void
  /** Called with the full selection and the event. Check event.shiftKey to let people add several in a row. */
  onPick?: (selection: EmojiSelection, event: ReactMouseEvent | KeyboardEvent) => void
  /** Skin tone: 0 is the default yellow, 1 to 5 run from light to dark. Pass it with onSkinToneChange to control it. */
  skinTone?: SkinTone
  /** Skin tone to start from when nothing has been stored. */
  defaultSkinTone?: SkinTone
  /** Called when a tone is chosen. */
  onSkinToneChange?: (tone: SkinTone) => void
  /** localStorage key for recent emoji and the tone. Pass null to keep them in memory for this page only. */
  storageKey?: string | null
  /** How many recently used emoji to remember. */
  recentLimit?: number
  /** Emoji listed under Popular until something has been chosen. */
  defaultRecent?: string[]
  /** Emoji per row. Defaults to as many cells as fit. */
  columns?: number
  /** Moves focus to the search field on mount. */
  autoFocus?: boolean
  /** Placeholder of the search field. */
  searchPlaceholder?: string
  /** Accessible name of the picker. */
  label?: string
  /** Class on the root. Set --emoji-picker-width and --emoji-picker-height to size it. */
  className?: string
  /** Styles on the root. */
  style?: CSSProperties
}

/** Emoji picker with instant search, scroll-synced category tabs, an inline skin tone row, recent picks and a preview bar along the bottom. */
export function EmojiGrid({
  onSelect, onPick, skinTone: toneProp, defaultSkinTone = 0, onSkinToneChange, storageKey = 'ui-system-emoji-picker', recentLimit = 27, defaultRecent = popular, columns, autoFocus = false,
  searchPlaceholder = 'Search emoji', label = 'Emoji picker', className, style,
}: EmojiGridProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [query, setQuery] = useState('')
  const [innerTone, setInnerTone] = useState<SkinTone>(defaultSkinTone)
  const tone = toneProp ?? innerTone
  const [toneOpen, setToneOpen] = useState(false)
  const [recent, setRecent] = useState<string[]>([])
  // What the section shows. It holds still while someone browses, so the grid never shifts under the pointer or inside a
  // closing popover, and catches up after a search or on the next open.
  const [listed, setListed] = useState<string[]>([])
  const [category, setCategory] = useState('lead')
  const [roving, setRoving] = useState('')
  const [preview, setPreview] = useState<Entry | null>(null)
  const [pressed, setPressed] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const tabList = useRef<HTMLDivElement>(null)
  const lock = useRef(false)
  const later = useTimeout()

  useEffect(() => {
    if (!storageKey) return
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null') as { recent?: string[]; tone?: SkinTone } | null
      if (saved?.recent) {
        const known = saved.recent.filter((r) => byBase(r)).slice(0, recentLimit)
        setRecent(known)
        setListed(known)
      }
      if (saved?.tone !== undefined && toneProp === undefined) setInnerTone(saved.tone)
    } catch {
      // Blocked or corrupt storage: keep the in-memory state.
    }
  }, [storageKey])
  const persist = (nextRecent: string[], nextTone: SkinTone) => {
    if (!storageKey) return
    try { window.localStorage.setItem(storageKey, JSON.stringify({ recent: nextRecent, tone: nextTone })) } catch { /* storage is optional */ }
  }
  useEffect(() => { if (autoFocus) search.current?.focus() }, [autoFocus])
  // On narrow screens the tabs scroll sideways, so the current one is kept in view.
  useEffect(() => {
    const list = tabList.current
    const tab = list?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!list || !tab) return
    const left = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2
    list.scrollTo?.({ left, behavior: reduced ? 'auto' : 'smooth' })
  }, [category, reduced])

  const q = query.trim().toLowerCase()
  const results = useMemo(() => (q ? everything.filter((e) => `${e.name} ${e.words}`.includes(q)) : []), [q])
  const recentEntries = listed.map(byBase).filter((e): e is Entry => !!e)
  const lead = recentEntries.length ? { title: 'Recently used', entries: recentEntries } : { title: 'Popular', entries: defaultRecent.map(byBase).filter((e): e is Entry => !!e) }

  const pick = (entry: Entry, e: ReactMouseEvent | KeyboardEvent) => {
    const emoji = withTone(entry, tone)
    const nextRecent = [entry.base, ...recent.filter((r) => r !== entry.base)].slice(0, recentLimit)
    setRecent(nextRecent)
    if (q) setListed(nextRecent)
    setRoving('')
    persist(nextRecent, tone)
    setQuery('')
    onSelect?.(emoji)
    onPick?.({ emoji, base: entry.base, name: entry.name, skinTone: tone }, e)
  }
  const chooseTone = (next: SkinTone) => {
    if (toneProp === undefined) setInnerTone(next)
    persist(recent, next)
    onSkinToneChange?.(next)
    setToneOpen(false)
  }

  const focusables = () => Array.from(scroller.current?.querySelectorAll<HTMLButtonElement>('button[data-emoji]') ?? [])
  const move = (from: HTMLButtonElement, key: string, ctrl: boolean) => {
    const all = focusables()
    const i = all.indexOf(from)
    const rect = from.getBoundingClientRect()
    const row = (el: HTMLElement) => Math.round(el.getBoundingClientRect().top)
    let target: HTMLButtonElement | undefined
    if (key === 'ArrowRight') target = all[Math.min(all.length - 1, i + 1)]
    else if (key === 'ArrowLeft') target = all[Math.max(0, i - 1)]
    else if (key === 'Home') target = ctrl ? all[0] : all.find((el) => row(el) === row(from))
    else if (key === 'End') target = ctrl ? all[all.length - 1] : [...all].reverse().find((el) => row(el) === row(from))
    else {
      const down = key === 'ArrowDown' || key === 'PageDown'
      const candidates = all.filter((el) => (down ? row(el) > row(from) : row(el) < row(from)))
      if (!candidates.length) { if (!down) search.current?.focus(); return }
      const nearest = down ? Math.min(...candidates.map(row)) : Math.max(...candidates.map(row))
      const line = candidates.filter((el) => row(el) === nearest)
      target = line.reduce((a, b) => (Math.abs(a.getBoundingClientRect().left - rect.left) <= Math.abs(b.getBoundingClientRect().left - rect.left) ? a : b))
    }
    target?.focus()
    target?.scrollIntoView?.({ block: 'nearest' })
  }
  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-emoji]')
    if (!el) return
    if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageDown', 'PageUp'].includes(e.key)) { e.preventDefault(); move(el, e.key, e.ctrlKey || e.metaKey) }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== ' ') search.current?.focus()
  }
  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); focusables()[0]?.focus() }
    else if (e.key === 'Enter' && results[0]) { e.preventDefault(); pick(results[0], e) }
  }
  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape') return
    if (toneOpen) { e.stopPropagation(); setToneOpen(false) }
    else if (query) { e.stopPropagation(); setQuery('') }
  }

  const onScroll = () => {
    if (lock.current || !scroller.current) return
    const top = scroller.current.getBoundingClientRect().top + 8
    let current = 'lead'
    for (const c of categories) {
      const el = scroller.current.querySelector<HTMLElement>(`[data-section="${c.id}"]`)
      if (el && el.getBoundingClientRect().top <= top) current = c.id
    }
    setCategory(current)
  }
  const goTo = (id: string) => {
    const el = scroller.current?.querySelector<HTMLElement>(`[data-section="${id}"]`)
    if (!el || !scroller.current) return
    setCategory(id)
    lock.current = true
    const offset = el.getBoundingClientRect().top - scroller.current.getBoundingClientRect().top + scroller.current.scrollTop
    scroller.current.scrollTo({ top: offset, behavior: reduced ? 'auto' : 'smooth' })
    later(() => { lock.current = false }, 600)
  }

  const gridStyle: CSSProperties | undefined = columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined
  const first = q ? results[0]?.base : lead.entries[0]?.base
  const activeKey = roving || `${q ? 'search' : 'lead'}:${first}`
  const motionSwap = reduced ? transitions.instant : transitions.press
  const tabs = [{ id: 'lead', label: lead.title, Icon: Clock }, ...categories.map((c) => ({ id: c.id, label: c.label, Icon: categoryIcons[c.id] ?? Smile }))]

  const cell = (entry: Entry, section: string) => {
    const key = `${section}:${entry.base}`
    const emoji = withTone(entry, tone)
    return (
      <motion.button
        key={key} type="button" data-emoji className={s.cell} aria-label={entry.name} tabIndex={activeKey === key ? 0 : -1} animate={{ scale: pressed === key && !reduced ? scale['press-icon'] : 1 }} transition={motionSwap}
        onClick={(e) => pick(entry, e)} onFocus={() => { setRoving(key); setPreview(entry) }} onPointerEnter={(e) => e.pointerType === 'mouse' && setPreview(entry)} onPointerLeave={() => setPreview(null)}
        onPointerDown={() => setPressed(key)} onPointerUp={() => setPressed('')} onPointerCancel={() => setPressed('')}
      >
        <span className={s.glyph} aria-hidden="true">{emoji}</span>
      </motion.button>
    )
  }
  const section = (id: string, title: string, entries: Entry[], group?: string) => (
    <section key={id} data-section={id} className={s.section} role="group" aria-label={group ?? title}>
      <h3 className={s.heading}>{title}</h3>
      <div className={s.grid} style={gridStyle}><GlideHighlight className={s.glide} selector={`.${s.cell}:focus-visible`} hover={`.${s.cell}`} />{entries.map((e) => cell(e, id))}</div>
    </section>
  )

  const shown = preview ?? (q ? results[0] ?? null : null)
  return (
    <div data-house="" className={cx(s.root, className)} style={style} role="group" aria-label={label} onKeyDown={onRootKey}>
      <div className={s.searchRow}>
        <label className={s.search}>
          <Search size={iconSize.md} aria-hidden="true" />
          <input ref={search} className={s.input} type="search" aria-label="Find an emoji" placeholder={searchPlaceholder} autoComplete="off" spellCheck={false} value={query} onChange={(e) => { setPreview(null); setListed(recent); setQuery(e.target.value) }} onKeyDown={onSearchKey} />
          {query && <button type="button" className={s.clear} aria-label="Clear search" onClick={() => { setQuery(''); search.current?.focus() }}><X size={iconSize.sm} aria-hidden="true" /></button>}
        </label>
        <button type="button" className={cx(s.toneButton, toneOpen && s.toneButtonOn)} aria-label={`Skin tone: ${toneNames[tone]}`} aria-expanded={toneOpen} aria-controls={toneOpen ? `${uid}-tones` : undefined} onClick={() => setToneOpen((v) => !v)}>
          <span aria-hidden="true">{withTone({ base: '\u270B', name: '', words: '', tone: true }, tone)}</span>
        </button>
      </div>
      <AnimatePresence initial={false}>
        {toneOpen && (
          <motion.div
            key="tones" id={`${uid}-tones`} className={s.tones} role="radiogroup" aria-label="Skin tone"
            initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}
          >
            <div className={s.toneRow}>
              <ElasticIndicator selector='[aria-checked="true"]' className={s.tonePill} />
              {toneNames.map((n, i) => (
                <button key={n} type="button" role="radio" aria-checked={tone === i} aria-label={n} title={n} className={s.toneOption} onClick={() => chooseTone(i as SkinTone)}>
                  <span aria-hidden="true">{withTone({ base: '\u270B', name: '', words: '', tone: true }, i as SkinTone)}</span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div ref={tabList} className={s.tabs} role="toolbar" aria-label="Categories">
        <ElasticIndicator selector='[aria-current="true"]' className={s.indicator} />
        {tabs.map(({ id, label: name, Icon }) => (
          <button key={id} type="button" className={s.tab} aria-label={name} title={name} aria-current={category === id && !q ? 'true' : undefined} disabled={!!q} onClick={() => goTo(id)}>
            <Icon size={iconSize.md} aria-hidden="true" />
          </button>
        ))}
      </div>

      <div ref={scroller} className={s.scroller} onScroll={onScroll} onKeyDown={onGridKey}>
        {q ? (
          results.length ? section('search', `${results.length} ${results.length === 1 ? 'match' : 'matches'}`, results, 'Search results') : (
            <motion.div className={s.none} {...fade}>
              <SearchX size={iconSize.xl} aria-hidden="true" />
              <p>No emoji for &ldquo;{query}&rdquo;</p>
              <Button size="sm" variant="soft" onClick={() => { setQuery(''); search.current?.focus() }}>Show all emoji</Button>
            </motion.div>
          )
        ) : (
          <>
            {section('lead', lead.title, lead.entries)}
            {categories.map((c) => section(c.id, c.label, c.entries))}
          </>
        )}
      </div>

      <div className={s.preview} aria-hidden="true">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={shown?.base ?? 'none'} className={cx(s.previewEmoji, !shown && s.previewIdle)} initial={reduced ? false : { scale: scale.enter, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={motionSwap}>
            {shown ? withTone(shown, tone) : '\u270B'}
          </motion.span>
        </AnimatePresence>
        <span className={s.previewText}>
          <span className={s.previewName}>{shown ? shown.name : 'Pick an emoji'}</span>
          {shown && <span className={s.previewWords}>{shown.words}</span>}
        </span>
      </div>
      <p className={s.visuallyHidden} role="status" aria-live="polite">{q ? `${results.length} ${results.length === 1 ? 'match' : 'matches'}` : ''}</p>
    </div>
  )
}

type Message = { id: number; time: string; who: string; text: string }
const starting: Message[] = [
  { id: 1, time: '10:12', who: 'Jordan Reyes', text: 'Build 142 is on staging.' },
  { id: 2, time: '10:20', who: 'Priya Shah', text: 'Checked the billing flow. Ready to ship at 3?' },
]
const author = 'Chloe Nguyen'

/** A team thread whose composer opens the picker above its emoji button. */
export function EmojiGridDemo() {
  const entryId = useId()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('Looks good, ship it')
  const [messages, setMessages] = useState<Message[]>(starting)
  const area = useRef<HTMLTextAreaElement>(null)
  const caret = useRef(text.length)
  const insert = useCallback((emoji: string, keep: boolean) => {
    const at = Math.min(caret.current, text.length)
    const next = text.slice(0, at) + emoji + text.slice(at)
    caret.current = at + emoji.length
    setText(next)
    if (!keep) {
      setOpen(false)
      window.requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(caret.current, caret.current) })
    }
  }, [text])
  const send = () => {
    const line = text.trim()
    if (!line) return
    setMessages((rows) => [...rows, { id: rows.length + 1, time: 'Now', who: author, text: line }])
    setText('')
    caret.current = 0
  }
  return (
    <div className={s.demo} data-house="">
      <section className={s.thread} aria-label="Release thread">
        <ul className={s.entries} aria-live="polite">
          <AnimatePresence initial={false} mode="popLayout">
          {messages.slice(-4).map((row) => (
            <motion.li key={row.id} layout="position" {...enter} className={s.entry}>
              <img className={s.avatar} src={v2Avatar(row.who)} alt="" />
              <span className={s.msg}><span className={s.who}>{row.who}<span className={s.time}>{row.time}</span></span><span className={s.said}>{row.text}</span></span>
            </motion.li>
          ))}
          </AnimatePresence>
        </ul>
        <div className={s.composer}>
          <textarea id={entryId} ref={area} className={s.textarea} aria-label="Message" placeholder="Reply to the thread" rows={2} value={text} onChange={(e) => { setText(e.target.value); caret.current = e.target.selectionStart }} onSelect={(e) => { caret.current = e.currentTarget.selectionStart }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} />
          <div className={s.composerActions}>
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger className={cx(s.emojiButton, open && s.emojiOpen)} aria-label="Insert emoji"><SmilePlus size={iconSize.lg} aria-hidden="true" /></PopoverTrigger>
              <PopoverContent data-house="" side="top" align="start" sideOffset={8} style={{ padding: 0, width: 'min(var(--width-panel), calc(100vw - var(--space-5)))' }} onEscapeKeyDown={(e) => { if ((e.target as HTMLInputElement).value) e.preventDefault() }}>
                <EmojiGrid className={s.bare} onPick={(selection, event) => insert(selection.emoji, event.shiftKey)} />
              </PopoverContent>
            </Popover>
            <span className={s.hint}>Shift picks several</span>
            <Button iconOnly aria-label="Send message" disabled={!text.trim()} onClick={send}><ArrowUp size={iconSize.md} aria-hidden="true" /></Button>
          </div>
        </div>
        <p className={s.sampleNote}>Sample thread. Nothing is sent.</p>
      </section>
    </div>
  )
}
