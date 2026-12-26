'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, Search, SmilePlus } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import { Popover, PopoverContent, PopoverTrigger } from '../../overlays/popover/popover'
import s from './emoji-grid.module.css'

export type SkinTone = 0 | 1 | 2 | 3 | 4 | 5
export type EmojiSelection = { emoji: string; base: string; name: string; skinTone: SkinTone }

type Entry = { base: string; name: string; words: string; tone: boolean }
type Category = { id: string; label: string; icon: string; entries: Entry[] }

const raw: Record<string, { label: string; icon: string; list: string[] }> = {
  smileys: { label: 'Smileys and people', icon: '🙂', list: [
    '😀|grinning|happy smile', '😃|grin|happy', '😄|smile|happy joy', '😁|beaming|grin', '😆|laughing|lol', '😅|sweat smile|relief', '🤣|rofl|lol laugh', '😂|tears of joy|laugh lol', '🙂|slight smile|ok', '🙃|upside down|silly',
    '😉|wink|flirt', '😊|blush|happy', '😇|angel|halo innocent', '🥰|smiling hearts|love', '😍|heart eyes|love', '🤩|star struck|wow', '😘|blowing kiss|love', '😋|yum|tasty', '😛|tongue|playful', '😜|wink tongue|silly',
    '🤪|zany|crazy', '🤔|thinking|hmm', '🤫|shush|quiet', '🤭|giggle|oops', '😎|cool|sunglasses', '🤓|nerd|glasses', '🥳|party face|celebrate', '😏|smirk|sly', '😒|unamused|meh', '🙄|eye roll|annoyed',
    '😬|grimace|awkward', '😌|relieved|calm', '😴|sleeping|zzz tired', '😷|mask|sick', '🤒|fever|sick', '🥵|hot face|sweating', '🥶|cold face|freezing', '😵|dizzy|woozy', '🤯|mind blown|shock', '🥲|touched|tear',
    '😢|crying|sad', '😭|sobbing|sad', '😡|angry|mad', '😱|scream|fear', '😳|flushed|embarrassed', '🥺|pleading|please', '🫡|salute|respect', '👀|eyes|look', '💀|skull|dead',
  ] },
  gestures: { label: 'Gestures', icon: '👋', list: [
    '👍|thumbs up|like yes approve|t', '👎|thumbs down|dislike no|t', '👏|clap|applause bravo|t', '🙌|raised hands|celebrate hooray|t', '🤝|handshake|deal agree', '🙏|folded hands|thanks please pray|t',
    '✌️|peace|victory|t', '🤞|crossed fingers|luck|t', '👌|ok hand|perfect|t', '🤌|pinched fingers|italian|t', '👋|wave|hello bye|t', '💪|strong|muscle flex|t', '☝️|point up|one|t', '🫶|heart hands|love|t',
    '🤙|call me|shaka|t', '✋|raised hand|stop high five|t', '🖐️|hand splayed|five|t', '✍️|writing|write|t',
  ] },
  nature: { label: 'Animals and nature', icon: '🐻', list: [
    '🐶|dog|puppy pet', '🐱|cat|kitten pet', '🐭|mouse|rodent', '🐹|hamster|pet', '🐰|rabbit|bunny', '🦊|fox|clever', '🐻|bear|teddy', '🐼|panda|bear', '🐨|koala|australia', '🐯|tiger|cat', '🦁|lion|king', '🐮|cow|moo',
    '🐷|pig|oink', '🐸|frog|toad', '🐵|monkey|ape', '🐔|chicken|hen', '🐧|penguin|cold', '🐦|bird|tweet', '🦉|owl|wise', '🦄|unicorn|magic', '🐝|bee|honey', '🦋|butterfly|insect', '🐢|turtle|slow', '🐙|octopus|sea',
    '🐬|dolphin|sea', '🌸|blossom|flower spring', '🌻|sunflower|flower', '🌲|evergreen|tree', '🌵|cactus|desert', '🍀|clover|luck', '🌈|rainbow|pride', '⭐|star|favorite', '🌙|moon|night', '☀️|sun|sunny',
  ] },
  food: { label: 'Food and drink', icon: '🍕', list: [
    '🍎|apple|fruit', '🍐|pear|fruit', '🍊|orange|fruit', '🍋|lemon|fruit sour', '🍌|banana|fruit', '🍉|watermelon|fruit', '🍇|grapes|fruit', '🍓|strawberry|fruit', '🍑|peach|fruit', '🥑|avocado|toast', '🥕|carrot|vegetable',
    '🌽|corn|maize', '🍞|bread|toast', '🧀|cheese|dairy', '🍳|cooking|egg fry', '🥞|pancakes|breakfast', '🍔|burger|hamburger', '🍟|fries|chips', '🍕|pizza|slice', '🌮|taco|mexican', '🍣|sushi|japan', '🍜|noodles|ramen',
    '🍩|donut|sweet', '🍪|cookie|biscuit', '🎂|birthday cake|party', '🍫|chocolate|sweet', '🍿|popcorn|movie', '☕|coffee|hot drink', '🍵|tea|green', '🍺|beer|pub', '🍷|wine|glass', '🥂|cheers|champagne toast',
  ] },
  activities: { label: 'Activities', icon: '⚽', list: [
    '⚽|soccer|football', '🏀|basketball|hoops', '🏈|american football|rugby', '⚾|baseball|ball', '🎾|tennis|racket', '🏐|volleyball|beach', '🎱|pool|billiards', '🏓|ping pong|table tennis', '🏆|trophy|win champion', '🥇|gold medal|first',
    '🎯|target|bullseye goal', '🎮|video game|gaming', '🎲|dice|game', '🎨|art|palette paint', '🎬|clapper|movie film', '🎤|microphone|sing', '🎧|headphones|music', '🎸|guitar|rock', '🎹|piano|keys', '🎉|party popper|celebrate tada', '🎊|confetti|celebrate',
  ] },
  travel: { label: 'Travel and places', icon: '🚀', list: [
    '🚗|car|drive', '🚕|taxi|cab', '🚌|bus|transport', '🚲|bicycle|bike', '🛵|scooter|moped', '✈️|airplane|flight plane', '🚀|rocket|launch space ship', '🛸|ufo|flying saucer', '🚢|ship|boat', '🚂|train|locomotive',
    '🏠|house|home', '🏢|office|building', '🏥|hospital|health', '🏫|school|learn', '🏰|castle|fort', '🗼|tower|tokyo', '🌍|globe|earth world', '🗺️|map|travel', '🏔️|mountain|snow', '🏖️|beach|holiday', '🌋|volcano|lava', '⛺|camping|tent',
  ] },
  objects: { label: 'Objects', icon: '💡', list: [
    '💡|idea|light bulb', '📱|phone|mobile', '💻|laptop|computer', '⌨️|keyboard|type', '🖥️|desktop|monitor', '🖨️|printer|print', '📷|camera|photo', '📺|tv|television', '⏰|alarm|clock', '⌛|hourglass|time wait',
    '🔋|battery|power', '🔌|plug|electric', '💰|money bag|cash', '💳|credit card|payment', '📦|package|box ship', '📌|pin|pushpin', '📎|paperclip|attach', '✂️|scissors|cut', '🔒|lock|secure', '🔑|key|password',
    '🔧|wrench|tool', '🔨|hammer|build', '🧪|test tube|experiment', '📝|memo|note write', '📚|books|read', '📅|calendar|date', '📈|chart up|growth', '🐛|bug|insect defect', '🛠️|tools|settings',
  ] },
  symbols: { label: 'Symbols', icon: '❤️', list: [
    '❤️|red heart|love', '🧡|orange heart|love', '💛|yellow heart|love', '💚|green heart|love', '💙|blue heart|love', '💜|purple heart|love', '🖤|black heart|love', '💯|hundred|perfect score', '✅|done|check mark complete',
    '❌|cross mark|no wrong', '⚠️|warning|caution', '❓|question|help', '❗|exclamation|alert', '➕|plus|add', '➖|minus|remove', '✔️|check|tick', '💬|speech bubble|comment chat', '💤|zzz|sleep', '🔔|bell|notification',
    '✨|sparkles|magic new', '💥|collision|boom', '🔥|fire|hot lit', '🎵|music note|song', '🆗|ok button|okay', '🆕|new button|fresh',
  ] },
}

const categories: Category[] = Object.entries(raw).map(([id, c]) => ({
  id, label: c.label, icon: c.icon,
  entries: c.list.map((row) => { const [base, name, words, tone] = row.split('|'); return { base, name, words: words ?? '', tone: tone === 't' } }),
}))
const everything = categories.flatMap((c) => c.entries)
const popular = ['👍', '❤️', '😂', '🎉', '🙏', '🔥', '😊', '👀', '✅', '🙌', '💯', '😍', '🤔', '👏', '🚀', '😅', '🥳', '👋']
const toneNames = ['Default', 'Light', 'Medium light', 'Medium', 'Medium dark', 'Dark']

const withTone = (entry: Entry, tone: SkinTone) => (entry.tone && tone ? entry.base.replace(/\uFE0F/g, '') + String.fromCodePoint(0x1f3fa + tone) : entry.base)
const byBase = (base: string) => everything.find((e) => e.base === base)

export interface EmojiGridProps {
  /** Called with the chosen emoji, skin tone applied. */
  onSelect?: (emoji: string) => void
  /** Called with the full selection and the event, to check event.shiftKey for several picks in a row. */
  onPick?: (selection: EmojiSelection, event: ReactMouseEvent | KeyboardEvent) => void
  /** Skin tone: 0 is the default yellow, 1 to 5 go from light to dark. Pass with onSkinToneChange to control it. */
  skinTone?: SkinTone
  /** Skin tone before anything has been stored. */
  defaultSkinTone?: SkinTone
  /** Called when a tone is chosen. */
  onSkinToneChange?: (tone: SkinTone) => void
  /** localStorage key for recent emoji and the tone. Pass null to keep them in memory for this page only. */
  storageKey?: string | null
  /** How many recently used emoji to keep. */
  recentLimit?: number
  /** Shown under Popular until something has been picked. */
  defaultRecent?: string[]
  /** Emoji per row. Defaults to as many cells as fit. */
  columns?: number
  /** Focuses the search field on mount. */
  autoFocus?: boolean
  /** Placeholder of the search field. */
  searchPlaceholder?: string
  /** Accessible name of the picker group. */
  label?: string
  /** Class on the root. Set --emoji-picker-width and --emoji-picker-height to size it. */
  className?: string
  /** Styles on the root. */
  style?: CSSProperties
}

/** Emoji picker with instant search, category tabs that follow the scroll, skin tones, recently used emoji and a preview row. */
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
  const [category, setCategory] = useState(categories[0].id)
  const [roving, setRoving] = useState('')
  const [preview, setPreview] = useState<Entry | null>(null)
  const [pressed, setPressed] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const lock = useRef(false)
  const later = useTimeout()

  useEffect(() => {
    if (!storageKey) return
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null') as { recent?: string[]; tone?: SkinTone } | null
      if (saved?.recent) setRecent(saved.recent.filter((r) => byBase(r)).slice(0, recentLimit))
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

  const q = query.trim().toLowerCase()
  const results = useMemo(() => (q ? everything.filter((e) => `${e.name} ${e.words}`.includes(q)) : []), [q])
  const recentEntries = recent.map(byBase).filter((e): e is Entry => !!e)
  const lead = recentEntries.length ? { title: 'Recently used', entries: recentEntries } : { title: 'Popular', entries: defaultRecent.map(byBase).filter((e): e is Entry => !!e) }

  const pick = (entry: Entry, e: ReactMouseEvent | KeyboardEvent) => {
    const emoji = withTone(entry, tone)
    const nextRecent = [entry.base, ...recent.filter((r) => r !== entry.base)].slice(0, recentLimit)
    setRecent(nextRecent)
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
    let current = categories[0].id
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

  const cell = (entry: Entry, section: string) => {
    const key = `${section}:${entry.base}`
    const emoji = withTone(entry, tone)
    return (
      <motion.button
        key={key} type="button" data-emoji className={s.cell} aria-label={entry.name} tabIndex={activeKey === key ? 0 : -1} animate={{ scale: pressed === key ? 0.88 : 1 }} transition={reduced ? { duration: 0 } : transitions.press}
        onClick={(e) => pick(entry, e)} onFocus={() => { setRoving(key); setPreview(entry) }} onPointerEnter={(e) => e.pointerType === 'mouse' && setPreview(entry)} onPointerLeave={() => setPreview(null)}
        onPointerDown={() => setPressed(key)} onPointerUp={() => setPressed('')} onPointerCancel={() => setPressed('')}
      >
        <span aria-hidden="true">{emoji}</span>
      </motion.button>
    )
  }
  const section = (id: string, title: string, entries: Entry[], group?: string) => (
    <section key={id} data-section={id} className={s.section} role="group" aria-label={group ?? title}>
      <h3 className={s.heading}>{title}</h3>
      <div className={s.grid} style={gridStyle}>{entries.map((e) => cell(e, id))}</div>
    </section>
  )

  const shown = preview
  return (
    <div className={cx(s.root, className)} style={style} role="group" aria-label={label} onKeyDown={onRootKey}>
      <div className={s.top}>
        <label className={s.search}>
          <Search size={16} aria-hidden="true" />
          <input ref={search} className={s.input} type="search" aria-label="Search emoji" placeholder={searchPlaceholder} autoComplete="off" spellCheck={false} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onSearchKey} />
        </label>
        <div className={s.toneWrap}>
          <button type="button" className={s.toneButton} aria-label={`Skin tone: ${toneNames[tone]}`} aria-expanded={toneOpen} aria-controls={`${uid}-tones`} onClick={() => setToneOpen((v) => !v)}>
            <span aria-hidden="true">{withTone({ base: '👋', name: '', words: '', tone: true }, tone)}</span>
          </button>
          <div id={`${uid}-tones`} className={cx(s.tones, toneOpen && s.tonesOpen)} role="radiogroup" aria-label="Skin tone" inert={!toneOpen || undefined}>
            {toneNames.map((n, i) => (
              <button key={n} type="button" role="radio" aria-checked={tone === i} aria-label={n} className={cx(s.toneOption, tone === i && s.toneOn)} onClick={() => chooseTone(i as SkinTone)}>
                <span aria-hidden="true">{withTone({ base: '✋', name: '', words: '', tone: true }, i as SkinTone)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={s.tabs} role="toolbar" aria-label="Categories">
        {categories.map((c) => (
          <button key={c.id} type="button" className={s.tab} aria-label={c.label} aria-current={category === c.id && !q ? 'true' : undefined} disabled={!!q} onClick={() => goTo(c.id)}>
            <span aria-hidden="true">{c.icon}</span>
            {category === c.id && !q && <motion.span layoutId={`${uid}-indicator`} className={s.indicator} transition={reduced ? { duration: 0 } : transitions.morph} />}
          </button>
        ))}
      </div>

      <div ref={scroller} className={s.scroller} onScroll={onScroll} onKeyDown={onGridKey}>
        {q ? (
          results.length ? section('search', `${results.length} ${results.length === 1 ? 'result' : 'results'}`, results, 'Search results') : <p className={s.none}>No emoji match “{query}”.</p>
        ) : (
          <>
            {section('lead', lead.title, lead.entries)}
            {categories.map((c) => section(c.id, c.label, c.entries))}
          </>
        )}
      </div>

      <div className={s.preview} aria-hidden="true">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={shown?.base ?? 'none'} className={cx(s.previewEmoji, !shown && s.previewIdle)} initial={reduced ? false : { scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: shown ? 1 : 0.4 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.press}>
            {shown ? withTone(shown, tone) : '👋'}
          </motion.span>
        </AnimatePresence>
        <span className={s.previewName}>{shown ? shown.name : 'Pick an emoji'}</span>
      </div>
      <p className={s.visuallyHidden} role="status" aria-live="polite">{q ? `${results.length} ${results.length === 1 ? 'result' : 'results'}` : ''}</p>
    </div>
  )
}

/** The reference state: a message composer whose emoji button opens the picker above it. */
export function EmojiGridDemo() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('Looks great, ship it')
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
  return (
    <div className={s.demo}>
      <div className={s.chat}>
        <ul className={s.messages} aria-label="Conversation">
          <li><img className={s.avatar} src={v2Avatar('Jordan Reyes')} alt="" /><span className={s.msg}><span className={s.who}>Jordan Reyes</span><span className={s.said}>Ready to ship at 3?</span></span></li>
          <li><img className={s.avatar} src={v2Avatar('Chloe Nguyen')} alt="" /><span className={s.msg}><span className={s.who}>Chloe Nguyen</span><span className={s.said}>Yes, the screenshots are in.</span></span></li>
        </ul>
        <div className={s.composer}>
          <textarea ref={area} className={s.textarea} aria-label="Message" rows={2} value={text} onChange={(e) => { setText(e.target.value); caret.current = e.target.selectionStart }} onSelect={(e) => { caret.current = e.currentTarget.selectionStart }} />
          <div className={s.composerBar}>
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger className={cx(s.emojiButton, open && s.emojiOpen)} aria-label="Add emoji"><SmilePlus size={18} aria-hidden="true" /></PopoverTrigger>
              <PopoverContent side="top" align="start" sideOffset={8} style={{ padding: 0, width: 'min(22rem, calc(100vw - 20px))' }}>
                <EmojiGrid onPick={(selection, event) => insert(selection.emoji, event.shiftKey)} />
              </PopoverContent>
            </Popover>
            <span className={s.hint}>Shift picks several</span>
            <button type="button" className={s.send} aria-label="Send message" onClick={() => setText('')}><ArrowUp size={16} aria-hidden="true" /></button>
          </div>
        </div>
      </div>
    </div>
  )
}
