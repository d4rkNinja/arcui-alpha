'use client'
import { animate, AnimatePresence, motion, useMotionValue, useSpring, useTransform, type PanInfo } from 'motion/react'
import { ChevronLeft, Coins, Package, Printer, Sprout, Store } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { item, list, transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cardFinish, cardSheen } from './payment-cards-art'
import css from './payment-cards.module.css'

export type WalletTransaction = {
  id: string
  merchant: string
  detail: string
  amount: number
  /** Icon shown before the merchant. */
  icon?: ReactNode
  /** Avatar image for transfers between people. Replaces the icon. */
  avatar?: string
}

export type WalletCard = {
  id: string
  issuer: string
  product: string
  lastFour: string
  holder: string
  /** Material of the card. Defaults to metal, a kraft paper finish. */
  variant?: 'metal' | 'black' | 'glass' | 'color'
  /** Any CSS color, used by the color variant. */
  tint?: string
  /** Shown as Expires, for example 09/29. */
  expires?: string
  /** Replaces the built-in fictional network mark. Null hides it. */
  network?: ReactNode | null
  /** Optional artwork under the finish. */
  image?: string
  balance: number
  balanceLabel: string
  transactions: WalletTransaction[]
}

/** Older name for a wallet card. */
export type PayCard = WalletCard

const sampleCards: WalletCard[] = [
  {
    id: 'float', issuer: 'Marrow Mutual', product: 'Desk cash float', lastFour: '4821', holder: 'Orchard Lane Seed Library', expires: '09/29', variant: 'metal',
    balance: 412.6, balanceLabel: 'Left to spend',
    transactions: [
      { id: 'f1', merchant: 'Tamsin Okafor', detail: 'Repaid for jar labels, 4 Oct', amount: 18.5, avatar: v2Avatar('Tamsin Okafor') },
      { id: 'f2', merchant: 'Penhallow Paper', detail: 'Packet stock, 2 Oct', amount: -64.2, icon: <Package size={iconSize.sm} /> },
      { id: 'f3', merchant: 'Front desk tin', detail: 'Packet donations, 28 Sep', amount: 96, icon: <Coins size={iconSize.sm} /> },
    ],
  },
  {
    id: 'reserve', issuer: 'Marrow Mutual', product: 'Winter reserve', lastFour: '0193', holder: 'Orchard Lane Seed Library', expires: '02/30', variant: 'black',
    balance: 2150, balanceLabel: 'Left to spend',
    transactions: [
      { id: 'r1', merchant: 'Cold store hire', detail: 'Seed fridge room, 1 Oct', amount: -120, icon: <Store size={iconSize.sm} /> },
      { id: 'r2', merchant: 'Hollin Parish Fund', detail: 'Annual grant, 15 Sep', amount: 800, icon: <Coins size={iconSize.sm} /> },
      { id: 'r3', merchant: 'Bram Halloran', detail: 'Paid back for desiccant, 9 Sep', amount: 24.8, avatar: v2Avatar('Bram Halloran') },
    ],
  },
  {
    id: 'print', issuer: 'Marrow Mutual', product: 'Print and post', lastFour: '7714', holder: 'Orchard Lane Seed Library', expires: '11/28', variant: 'glass',
    balance: 138.25, balanceLabel: 'Left to spend',
    transactions: [
      { id: 'p1', merchant: 'Pine Row Print', detail: 'Growing guides, 3 Oct', amount: -42.5, icon: <Printer size={iconSize.sm} /> },
      { id: 'p2', merchant: 'Stamp and parcel', detail: 'Mail-out seeds, 30 Sep', amount: -17.75, icon: <Package size={iconSize.sm} /> },
      { id: 'p3', merchant: 'Iolo Vance', detail: 'Paid for envelopes, 26 Sep', amount: 12, avatar: v2Avatar('Iolo Vance') },
    ],
  },
  {
    id: 'fair', issuer: 'Marrow Mutual', product: 'Spring swap fair', lastFour: '0917', holder: 'Orchard Lane Seed Library', expires: '03/28', variant: 'color', tint: 'var(--tone-teal)',
    balance: 286.4, balanceLabel: 'Spent so far',
    transactions: [
      { id: 'w1', merchant: 'Fairfield Hall', detail: 'Table hire, 19 Sep', amount: -180, icon: <Store size={iconSize.sm} /> },
      { id: 'w2', merchant: 'Bean Row Nursery', detail: 'Plug trays, 16 Sep', amount: -106.4, icon: <Sprout size={iconSize.sm} /> },
      { id: 'w3', merchant: 'Stall deposit', detail: 'Returned, 12 Sep', amount: 40, icon: <Coins size={iconSize.sm} /> },
    ],
  },
]

const RATIO = 53.98 / 85.6
const PEEK = 11
const FAN_STEP = 14
const ACT_H = 192
const POCKET = 44
const BASELINE_ROOM = 8
const SPREAD = 0.045
const SIDE_AT = 544

/** Fictional contactless mark. */
function Contactless() {
  return (
    <svg className={css.contactless} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="M8 8.5a5 5 0 0 1 0 7" /><path d="M11.5 6a8.5 8.5 0 0 1 0 12" /><path d="M15 3.5a12 12 0 0 1 0 17" />
    </svg>
  )
}

/** Fictional network mark, a sprout in a ring. */
function Sproutmark() {
  return (
    <span className={css.network}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" /><path d="M12 17v-5" /><path d="M12 12c0-3 2-4.5 4.5-4.5 0 3-1.8 4.5-4.5 4.5z" /><path d="M12 14c0-2-1.5-3-3.5-3 0 2 1.5 3 3.5 3z" />
      </svg>
      <span>sproutlink</span>
    </span>
  )
}

/** A seed shaped chip. */
function Chip() {
  return (
    <svg className={css.chip} viewBox="0 0 36 24" width="36" height="24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
      <ellipse cx="18" cy="12" rx="16" ry="10" className={css.chipFill} />
      <path d="M4 12h28" /><path d="M18 2v20" />
    </svg>
  )
}

function CardFace({ card, live, reduced, hint }: { card: WalletCard; live: boolean; reduced: boolean; hint: string }) {
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const light = useMotionValue(0)
  const sx = useSpring(px, spring.responsive)
  const sy = useSpring(py, spring.responsive)
  const sl = useSpring(light, spring.responsive)
  const rotateY = useTransform(sx, (v) => v * 10)
  const rotateX = useTransform(sy, (v) => v * -10)
  const lx = useTransform(sx, (v) => `${v * 90}%`)
  const ly = useTransform(sy, (v) => `${v * 90}%`)
  const enabled = live && !reduced
  const move = (e: PointerEvent<HTMLElement>) => {
    if (!enabled || e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    px.set((e.clientX - r.left) / r.width - 0.5)
    py.set((e.clientY - r.top) / r.height - 0.5)
    light.set(1)
  }
  const rest = () => { px.set(0); py.set(0); light.set(0) }
  const finish = cardFinish(card.variant ?? 'metal', card.tint)
  const network = card.network === undefined ? <Sproutmark /> : card.network
  return (
    <motion.span
      className={css.face}
      style={{ rotateX: enabled ? rotateX : 0, rotateY: enabled ? rotateY : 0, background: finish.paint, ['--ink' as string]: finish.ink, ['--ink-soft' as string]: finish.inkSoft }}
      onPointerMove={move}
      onPointerLeave={rest}
    >
      <span className={css.finish} aria-hidden="true" style={{ backgroundImage: card.image ? `url("${card.image}"), ${finish.texture}` : finish.texture }} />
      <motion.span className={css.light} aria-hidden="true" style={{ background: cardSheen, x: enabled ? lx : 0, y: enabled ? ly : 0, opacity: enabled ? sl : 0 }} />
      <span className={css.top}>
        <span className={css.product}>{card.product}</span>
        <span className={css.issuer}>{card.issuer}</span>
      </span>
      <span className={css.mid}>
        <span className={css.marks} aria-hidden="true"><Chip /><Contactless /></span>
        {network}
      </span>
      <span className={css.foot}>
        <span className={css.who}>
          <span className={css.holder}>{card.holder}</span>
          {card.expires && <span className={css.valid}>Expires {card.expires}</span>}
        </span>
        <span className={css.number}><span className={css.dots} aria-hidden="true">••••</span><span className={css.last}>{card.lastFour}</span></span>
      </span>
      <span className={css.visuallyHidden}>{hint}</span>
    </motion.span>
  )
}

function CountUp({ value, format, reduced }: { value: number; format: (n: number) => string; reduced: boolean }) {
  const from = useRef(reduced ? value : 0)
  const [shown, setShown] = useState(from.current)
  useEffect(() => {
    if (reduced) { from.current = value; setShown(value); return }
    const run = animate(from.current, value, { ...transitions.page, onUpdate: (v) => { from.current = v; setShown(v) } })
    return () => run.stop()
  }, [value, reduced])
  return <span className={css.balance}>{format(shown)}</span>
}

/** A stack of payment cards for the library's accounts. Hover to fan it, drag or use arrow keys to cycle, and open a card to see its balance and a ledger of recent activity. On wide containers the ledger sits in a column beside the stack. */
export function PaymentCards({
  cards = sampleCards,
  label = 'Library cards',
  currency = 'USD',
  locale = 'en-US',
  onSelectedChange,
  className,
}: {
  /** Cards in stack order, the first in front. */
  cards?: WalletCard[]
  /** Heading in the header band, also the group's accessible name. */
  label?: string
  /** ISO currency code for balances and amounts. */
  currency?: string
  /** Locale for number formatting. */
  locale?: string
  /** Called with the opened card, or null when it goes back into the stack. */
  onSelectedChange?: (card: WalletCard | null) => void
  /** Extra class on the root. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const n = cards.length
  const [front, setFront] = useState(0)
  const [openIndex, setOpenIndex] = useState(-1)
  const [fanned, setFanned] = useState(false)
  const [note, setNote] = useState('')
  const [width, setWidth] = useState(296)
  const [side, setSide] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const moved = useRef(false)
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency })
  const signed = (v: number) => `${v < 0 ? '−' : '+'}${money.format(Math.abs(v))}`

  useLayoutEffect(() => {
    const el = stage.current
    const box = root.current
    if (!el || !box) return
    const measure = () => {
      setWidth(Math.max(1, Math.round(el.clientWidth)))
      setSide(box.clientWidth >= SIDE_AT)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    ro.observe(box)
    return () => ro.disconnect()
  }, [n])

  const cardH = Math.round(width * RATIO)
  const depthMax = Math.max(0, Math.min(n - 1, 3))
  const fanRoom = depthMax * FAN_STEP
  const closedH = fanRoom + depthMax * PEEK + cardH + BASELINE_ROOM
  const openH = cardH + 14 + (side ? 0 : ACT_H) + POCKET
  const open = openIndex >= 0 && openIndex < n
  const opened = open ? cards[openIndex] : null

  const target = (i: number) => {
    if (open) {
      if (i === openIndex) return { y: 0, scale: 1 }
      const r = Math.min(2, i < openIndex ? i : i - 1)
      return { y: openH - 26 - r * 6, scale: 1 - r * SPREAD }
    }
    const d = i - front
    if (d < 0) return { y: closedH, scale: 0.92 }
    const dd = Math.min(d, depthMax)
    return { y: fanRoom + (depthMax - dd) * PEEK - (fanned ? dd * FAN_STEP : 0), scale: 1 - dd * SPREAD }
  }

  const describe = (c: WalletCard, i: number) => `, card ending ${c.lastFour}, ${i + 1} of ${n}, ${c.balanceLabel} ${money.format(c.balance)}`
  const focusCard = (i: number) => buttons.current[i]?.focus()

  const select = (i: number) => {
    setOpenIndex(i)
    if (i >= 0) { setFront(i); setNote(`${cards[i].product} opened. ${cards[i].balanceLabel} ${money.format(cards[i].balance)}.`) }
    else setNote('Card returned to the stack.')
    onSelectedChange?.(i >= 0 ? cards[i] : null)
  }
  const go = (to: number, focus = true) => {
    const next = clamp(to, 0, n - 1)
    if (open) { if (next !== openIndex) select(next) } else { setFront(next); setNote(`${cards[next].product}, ${next + 1} of ${n}.`) }
    if (focus) focusCard(next)
  }
  const current = open ? openIndex : front
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); go(current + 1) }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); go(current - 1) }
    else if (e.key === 'Home') { e.preventDefault(); go(0) }
    else if (e.key === 'End') { e.preventDefault(); go(n - 1) }
    else if (e.key === 'Escape' && open) { e.preventDefault(); const i = openIndex; select(-1); focusCard(i) }
  }
  const onClickCard = (i: number) => {
    if (moved.current) return
    if (open) { if (i === openIndex) select(-1); else select(i) }
    else if (i === front) select(i)
    else go(i, false)
  }
  const onDragEnd = (_: unknown, info: PanInfo) => {
    const off = info.offset.y
    const fl = info.velocity.y
    if (open) { if (off > 80 || fl > 600) select(-1) }
    else if (off > 40 || fl > 500) go(front + 1)
    else if (off < -40 || fl < -500) go(front - 1)
  }

  const shift = reduced ? transitions.instant : transitions.layout
  if (n === 0) return <div data-house className={cx(css.root, className)}><p className={css.empty}>No cards have been added yet.</p></div>

  const ledger = (card: WalletCard) => (
    <>
      <div className={css.balanceRow}>
        <span className={css.balanceLabel}>{card.balanceLabel}</span>
        <CountUp value={card.balance} format={(v) => money.format(v)} reduced={reduced} />
      </div>
      <motion.ul className={css.list} variants={list} initial={reduced ? false : 'hidden'} animate="shown">
        {card.transactions.slice(0, 3).map((tx) => (
          <motion.li key={tx.id} className={css.tx} variants={item}>
            <span className={css.txIcon} aria-hidden="true">{tx.avatar ? <img src={tx.avatar} alt="" /> : tx.icon}</span>
            <span className={css.txText}><span className={css.merchant}>{tx.merchant}</span><span className={css.detail}>{tx.detail}</span></span>
            <span className={cx(css.amount, tx.amount > 0 && css.positive)}>{signed(tx.amount)}</span>
          </motion.li>
        ))}
      </motion.ul>
    </>
  )
  const enterMotion = reduced ? transitions.instant : { ...transitions.enter, delay: duration.fast }

  return (
    <div ref={root} data-house className={cx(css.root, className)} role="group" aria-label={label} aria-describedby={`${uid}-hint`} onKeyDown={onKey}>
      <div className={css.header}>
        <span className={css.title}>{label}</span>
        <AnimatePresence mode="wait" initial={false}>
          {open ? (
            <motion.button key="back" type="button" className={css.back} onClick={() => { const i = openIndex; select(-1); focusCard(i) }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
              <ChevronLeft size={iconSize.sm} aria-hidden="true" />All cards
            </motion.button>
          ) : (
            <motion.span key="count" className={css.count} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>{front + 1} of {n}</motion.span>
          )}
        </AnimatePresence>
      </div>
      <span id={`${uid}-hint`} className={css.sr}>Arrow keys move between cards. Enter opens the front card. Escape returns it to the stack.</span>
      <div className={cx(css.body, side && css.bodySide)}>
        <div className={css.stackCell}>
          <motion.div
            ref={stage}
            className={css.stage}
            animate={{ height: open ? openH : closedH }}
            transition={shift}
            onPointerEnter={(e) => { if (e.pointerType === 'mouse' && !reduced) setFanned(true) }}
            onPointerLeave={() => setFanned(false)}
            onFocus={() => { if (!reduced) setFanned(true) }}
            onBlur={() => setFanned(false)}
          >
            {cards.map((c, i) => {
              const t = target(i)
              const live = open ? i === openIndex : i === front
              return (
                <motion.div key={c.id} className={css.slot} style={{ zIndex: n - i, height: cardH }} initial={false} animate={{ y: t.y, scale: t.scale }} transition={shift}>
                  <motion.button
                    ref={(el) => { buttons.current[i] = el }}
                    type="button"
                    className={css.card}
                    aria-expanded={open && i === openIndex}
                    tabIndex={live ? 0 : -1}
                    drag={live ? 'y' : false}
                    dragSnapToOrigin
                    dragElastic={0.35}
                    dragMomentum={false}
                    onPointerDown={() => { moved.current = false }}
                    onDragStart={() => { moved.current = true }}
                    onDragEnd={onDragEnd}
                    onClick={() => onClickCard(i)}
                    style={{ touchAction: open ? 'none' : 'pan-x' }}
                  >
                    <CardFace card={c} live={live} reduced={reduced} hint={describe(c, i)} />
                  </motion.button>
                </motion.div>
              )
            })}
            {!side && (
              <AnimatePresence initial={false}>
                {opened && (
                  <motion.div key={opened.id} className={css.activity} role="region" aria-label={`${opened.product} activity`} style={{ top: cardH + 14, height: ACT_H }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={enterMotion}>
                    {ledger(opened)}
                  </motion.div>
                )}
              </AnimatePresence>
            )}
          </motion.div>
        </div>
        {side && (
          <div className={css.sideCell}>
            <AnimatePresence initial={false} mode="wait">
              {opened ? (
                <motion.div key={opened.id} className={css.ledger} role="region" aria-label={`${opened.product} activity`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={enterMotion}>
                  {ledger(opened)}
                </motion.div>
              ) : (
                <motion.p key="idle" className={css.empty} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                  Open the front card to see what is left on it and what went through it lately.
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
      <div className={css.sr} role="status" aria-live="polite">{note}</div>
    </div>
  )
}
