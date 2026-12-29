"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { iconSize } from "../../../design-system/tokens/tokens";
import { Button } from "../../../components/actions/button/button";
import SegmentedControl from "../../../components/inputs/segmented-control/segmented-control";

import { useMemo, useRef, useState } from "react";
import type { Ref } from "react";
import { AnimatePresence, animate, motion, useIsPresent, useMotionValue, useTransform, type HTMLMotionProps, type TargetAndTransition, type Transition, type Variants } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { Alert02Icon, BubbleChatIcon, Cancel01Icon, Mail01Icon, Notification02Icon, Tick02Icon, TickDouble02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { v2Avatar } from "../../../utilities/arc/v2-avatars";
import { Avatar } from "../../../components/data-display/avatar/avatar";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { GlideHighlight } from "../../../design-system/motion/indicator";
import { cx } from "../../../utilities/cx";
import styles from "./notification-center.module.css";

export interface NotificationItem {
  id: string;
  title: string;
  description?: string;
  time: string;
  read?: boolean;
  tone?: "info" | "success" | "warning";
  /** A local portrait asset for person-generated updates. */
  actor?: { name: string; photo: string };
}

export interface NotificationCenterProps {
  notifications: NotificationItem[];
  label?: string;
  onReadChange?: (notification: NotificationItem, read: boolean) => void;
  onDismiss?: (notification: NotificationItem) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  avoidCollisions?: boolean;
  /** Which edge of the bell the panel lines up with. Use "end" for a bell at the right of a header. */
  align?: "start" | "center" | "end";
}

type View = "all" | "unread";

const previewText = (item: NotificationItem) => item.description ?? (item.actor ? `From ${item.actor.name}` : "View update details");

const enter: Transition = { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] };
const exitFast: Transition = { duration: motionTokens.duration.exit, ease: [...motionTokens.ease.standard] };
const instant: Transition = { duration: 0 };
const textIn: TargetAndTransition = { opacity: 0, y: "0.3em", filter: `blur(${motionTokens.blur.subtle}px)` };
const textOut: TargetAndTransition = { opacity: 0, y: "-0.3em", filter: `blur(${motionTokens.blur.subtle}px)`, transition: exitFast };
const shown: TargetAndTransition = { opacity: 1, y: "0em", scale: 1, filter: "blur(0px)" };
const fadeOut: TargetAndTransition = { opacity: 0, transition: { duration: motionTokens.duration.instant } };

/** Outgoing copies are hidden from assistive tech while they fade, so live text reads only the current value. */
function Swap(props: HTMLMotionProps<"span">) {
  const present = useIsPresent();
  return <motion.span {...props} aria-hidden={present ? props["aria-hidden"] : true} />;
}

function SwapText({ children, reduce }: { children: string; reduce: boolean | null }) {
  return <span className={styles.swap}><AnimatePresence mode="popLayout" initial={false}><Swap key={children} className={styles.swapLine} initial={reduce ? { opacity: 0 } : textIn} animate={shown} exit={reduce ? fadeOut : textOut} transition={reduce ? instant : enter}>{children}</Swap></AnimatePresence></span>;
}

const rollVariants: Variants = {
  enter: (direction: number) => ({ opacity: 0, y: direction >= 0 ? "0.7em" : "-0.7em", filter: `blur(${motionTokens.blur.subtle}px)` }),
  center: { opacity: 1, y: "0em", filter: "blur(0px)" },
  exit: (direction: number) => ({ opacity: 0, y: direction >= 0 ? "-0.7em" : "0.7em", filter: `blur(${motionTokens.blur.subtle}px)`, transition: exitFast }),
};

/** Counts roll like an odometer: a higher number rises from below, a lower one drops from above. */
function RollingCount({ value, display = String(value), reduce }: { value: number; display?: string; reduce: boolean | null }) {
  const [previous, setPrevious] = useState(value);
  const [direction, setDirection] = useState(0);
  if (value !== previous) { setDirection(value > previous ? 1 : -1); setPrevious(value); }
  return <span className={styles.roll}><AnimatePresence mode="popLayout" initial={false} custom={direction}>
    <Swap key={display} className={styles.rollValue} custom={direction} variants={reduce ? undefined : rollVariants} initial={reduce ? { opacity: 0 } : "enter"} animate={reduce ? { opacity: 1 } : "center"} exit={reduce ? fadeOut : "exit"} transition={reduce ? instant : { y: motionTokens.spring.snappy, opacity: exitFast, filter: exitFast }}>{display}</Swap>
  </AnimatePresence></span>;
}

function NotificationVisual({ item }: { item: NotificationItem }) {
  if (item.actor) return <Avatar name={item.actor.name} src={item.actor.photo || v2Avatar(item.actor.name)} size="md" />;
  return <span className={[styles.eventIcon, styles[item.tone ?? "info"]].join(" ")} aria-hidden="true">
    {item.tone === "warning" ? <Icon icon={Alert02Icon} size={iconSize.lg} /> : item.tone === "success" ? <Icon icon={Tick02Icon} size={iconSize.lg} /> : <Icon icon={BubbleChatIcon} size={iconSize.lg} />}
  </span>;
}

/** A released row commits its swipe past this travel, or with this speed once it is clearly on its way. */
const SWIPE_DISTANCE = 96;
const SWIPE_VELOCITY = 500;
const SWIPE_INTENT = 24;

interface RowProps {
  item: NotificationItem;
  expanded: boolean;
  reduce: boolean;
  buttonRef: Ref<HTMLButtonElement>;
  onExpand: () => void;
  onToggleRead: () => void;
  onDismiss: () => void;
}

/** One update. Swipe left to dismiss or right to change its read state; the same actions sit under the row and on Delete. */
function NotificationRow({ item, expanded, reduce, buttonRef, onExpand, onToggleRead, onDismiss }: RowProps) {
  const x = useMotionValue(0);
  const readCue = useTransform(x, [0, SWIPE_INTENT, SWIPE_DISTANCE], [0, 0, 1]);
  const dismissCue = useTransform(x, [-SWIPE_DISTANCE, -SWIPE_INTENT, 0], [1, 0, 0]);
  const dragged = useRef(false);
  const open = expanded ? "Hide details" : "Show details";
  return <div className={styles.swipe}>
    <motion.span className={cx(styles.cue, styles.cueRead)} style={{ opacity: readCue }} aria-hidden="true"><Icon icon={item.read ? Mail01Icon : Tick02Icon} size={iconSize.md} />{item.read ? "Unread" : "Read"}</motion.span>
    <motion.span className={cx(styles.cue, styles.cueDismiss)} style={{ opacity: dismissCue }} aria-hidden="true">Dismiss<Icon icon={Cancel01Icon} size={iconSize.md} /></motion.span>
    <motion.article className={cx(styles.item, item.read && styles.itemRead, expanded && styles.itemExpanded)} style={{ x }} drag="x" dragDirectionLock dragMomentum={false}
      onPointerDown={() => { dragged.current = false; }}
      onDragStart={() => { dragged.current = true; }}
      onDragEnd={(_, info) => {
        const travel = info.offset.x;
        const committed = Math.abs(travel) > SWIPE_DISTANCE || (Math.abs(info.velocity.x) > SWIPE_VELOCITY && Math.abs(travel) > SWIPE_INTENT && Math.sign(travel) === Math.sign(info.velocity.x));
        const leaving = committed && travel < 0;
        animate(x, leaving ? -SWIPE_DISTANCE * 4 : 0, reduce ? { duration: 0 } : { ...motionTokens.spring.snappy, velocity: info.velocity.x });
        if (leaving) onDismiss();
        else if (committed) onToggleRead();
      }}
      // The click that ends a drag must not also open the row.
      onClickCapture={event => { if (dragged.current) { event.preventDefault(); event.stopPropagation(); dragged.current = false; } }}>
      <div className={styles.itemMain}>
        <NotificationVisual item={item} />
        {/* reuse-ok: a two-line row title and preview is one disclosure hit area; Button centres a single-line label. accessibility-fix: the name starts with all visible text for WCAG 2.5.3. */}
        <button ref={buttonRef} type="button" className={styles.itemToggle} aria-expanded={expanded} aria-keyshortcuts="Delete" aria-label={`${item.title} ${previewText(item)}${item.read ? "" : ", unread"}. ${open}`} onClick={onExpand} onKeyDown={event => { if (event.key === "Delete") { event.preventDefault(); onDismiss(); } }}>
          <span className={styles.itemTitle}><strong>{item.title}</strong>
            <AnimatePresence initial={false}>{!item.read && <motion.span key="dot" className={styles.unreadDot} aria-hidden="true"
              variants={{ exit: reduce ? fadeOut : { opacity: 0, scale: .7, transition: { ...exitFast } } }}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: .7 }} animate={{ opacity: 1, scale: 1 }} exit="exit" transition={reduce ? instant : motionTokens.spring.snappy} />}</AnimatePresence>
          </span>
          <span className={styles.itemPreview}>{previewText(item)}</span>
        </button>
        <time className={styles.time}>{item.time}</time>
      </div>
      <AnimatePresence initial={false}>
        {expanded && <motion.div className={styles.details} initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={reduce ? fadeOut : { height: 0, opacity: 0, transition: { height: motionTokens.spring.smooth, opacity: exitFast } }} transition={reduce ? instant : { height: motionTokens.spring.smooth, opacity: enter }}>
          {/* A description is already on show above, unclamped; only rows without one need a sentence here. */}
          {!item.description && <p>{item.actor ? `${item.actor.name} shared an update with you.` : "This update is ready to review."}</p>}
          <div className={styles.itemActions}>
            <Button variant="secondary" size="sm" type="button" onClick={onToggleRead}>
              <Icon icon={item.read ? Mail01Icon : Tick02Icon} size={iconSize.sm} />
              {item.read ? "Mark unread" : "Mark read"}
            </Button>
            <Button variant="ghost" size="sm" type="button" onClick={onDismiss}><Icon icon={Cancel01Icon} size={iconSize.sm} />Dismiss</Button>
          </div>
        </motion.div>}
      </AnimatePresence>
    </motion.article>
  </div>;
}

export function NotificationCenter({ notifications: initial, label = "Notifications", onReadChange, onDismiss, open, onOpenChange, avoidCollisions = true, align = "center" }: NotificationCenterProps) {
  const reduce = useReducedMotion();
  const [internalOpen, setInternalOpen] = useState(false);
  const [items, setItems] = useState(initial);
  const [view, setView] = useState<View>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const itemRefs = useRef(new Map<string, HTMLButtonElement>());
  const switchRef = useRef<HTMLDivElement>(null);
  const isOpen = open ?? internalOpen;
  const unreadCount = useMemo(() => items.filter((item) => !item.read).length, [items]);
  const readCount = items.length - unreadCount;
  const visible = view === "unread" ? items.filter((item) => !item.read) : items;
  const summary = unreadCount ? `${unreadCount} update${unreadCount === 1 ? "" : "s"} waiting for you` : "You’re all caught up";

  const focusView = (name: View) => switchRef.current?.querySelector<HTMLElement>(`[data-value="${name}"]`)?.focus();

  function setOpen(next: boolean) {
    if (open === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  }

  function toggleRead(item: NotificationItem) {
    const next = !item.read;
    if (next && view === "unread") {
      const index = visible.findIndex((entry) => entry.id === item.id);
      const nextId = visible[index + 1]?.id ?? visible[index - 1]?.id;
      requestAnimationFrame(() => nextId ? itemRefs.current.get(nextId)?.focus() : focusView("unread"));
    }
    setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, read: next } : entry));
    if (next && view === "unread") setExpandedId(null);
    onReadChange?.(item, next);
  }

  function markAllRead() {
    items.filter((item) => !item.read).forEach((item) => onReadChange?.(item, true));
    setItems((current) => current.map((item) => ({ ...item, read: true })));
    setExpandedId(null);
    requestAnimationFrame(() => focusView(view));
  }

  function dismiss(item: NotificationItem) {
    const index = visible.findIndex((entry) => entry.id === item.id);
    const nextId = visible[index + 1]?.id ?? visible[index - 1]?.id;
    requestAnimationFrame(() => nextId ? itemRefs.current.get(nextId)?.focus() : focusView("unread"));
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    if (expandedId === item.id) setExpandedId(null);
    onDismiss?.(item);
  }

  function clearRead() {
    items.filter((item) => item.read).forEach((item) => onDismiss?.(item));
    setItems((current) => current.filter((item) => !item.read));
    requestAnimationFrame(() => focusView("all"));
  }

  const height: Transition = reduce ? instant : { height: motionTokens.spring.smooth, opacity: enter };

  return <PopoverPrimitive.Root open={isOpen} onOpenChange={setOpen}>
    <PopoverPrimitive.Trigger asChild>
      {/* The trigger anchors the panel, so it gives press feedback with color only; scaling it would shift the panel. */}
      <Button iconOnly variant="ghost" size="sm" className={styles.trigger} type="button" aria-label={`${label}${unreadCount ? `, ${unreadCount} unread` : ""}`}>
        <motion.span animate={{ rotate: isOpen && !reduce ? -12 : 0 }} transition={reduce ? instant : motionTokens.spring.snappy}><Icon icon={Notification02Icon} size={iconSize.lg} /></motion.span>
        <AnimatePresence initial={false}>{unreadCount > 0 && <motion.span key="badge" className={styles.badge} aria-hidden="true" initial={reduce ? { opacity: 0 } : { opacity: 0, scale: .85 }} animate={{ opacity: 1, scale: 1 }} exit={reduce ? fadeOut : { opacity: 0, scale: .85, transition: exitFast }} transition={reduce ? instant : motionTokens.spring.snappy}><RollingCount value={unreadCount} display={unreadCount > 9 ? "9+" : String(unreadCount)} reduce={reduce} /></motion.span>}</AnimatePresence>
      </Button>
    </PopoverPrimitive.Trigger>
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content className={styles.panel} align={align} side="bottom" sideOffset={12} collisionPadding={12} avoidCollisions={avoidCollisions} aria-label={label}>
        <div className={styles.header}>
          <div><div className={styles.heading}><h2>{label}</h2><span className="v2-badge" data-tone="blue"><RollingCount value={unreadCount} reduce={reduce} /></span></div><p aria-live="polite"><SwapText reduce={reduce}>{summary}</SwapText></p></div>
          <PopoverPrimitive.Close asChild><Button iconOnly variant="ghost" size="sm" className={styles.close} aria-label="Close notifications"><Icon icon={Cancel01Icon} size={iconSize.lg} /></Button></PopoverPrimitive.Close>
        </div>

        <div className={styles.toolbar}>
          <div ref={switchRef}>
            <SegmentedControl label="Show notifications" value={view} onValueChange={(next) => { setView(next as View); setExpandedId(null); }} options={[{ value: "all", label: "All" }, { value: "unread", label: "Unread" }]} />
          </div>
          <AnimatePresence initial={false}>{unreadCount > 0 && <Button variant="ghost" size="sm" key="mark-all" type="button" className={styles.markAll} onClick={markAllRead}><Icon icon={TickDouble02Icon} size={iconSize.md} /><span>Mark all read</span></Button>}</AnimatePresence>
        </div>

        {/* Rows collapse their own height on the way out, so the list and the panel close the gap together. */}
        <div className={styles.list} role="list" aria-label={view === "all" ? "All notifications" : "Unread notifications"}>
          <GlideHighlight hover="[role=listitem]" className={styles.highlight} />
          <AnimatePresence initial={false}>
            {visible.map((item) => <motion.div key={item.id} role="listitem" className={styles.row}
              variants={{ exit: reduce ? fadeOut : { height: 0, opacity: 0, transition: { height: { ...motionTokens.spring.smooth }, opacity: { ...exitFast } } } }}
              initial={reduce ? { opacity: 0 } : { height: 0 }} animate={{ height: "auto", opacity: 1 }} exit="exit" transition={height}>
              <NotificationRow item={item} expanded={expandedId === item.id} reduce={reduce} buttonRef={(node) => { if (node) itemRefs.current.set(item.id, node); else itemRefs.current.delete(item.id); }} onExpand={() => setExpandedId((current) => current === item.id ? null : item.id)} onToggleRead={() => toggleRead(item)} onDismiss={() => dismiss(item)} />
            </motion.div>)}
            {/* The empty state opens its height on the same spring the rows close on, so the panel morphs between them instead of stacking both. */}
            {visible.length === 0 && <motion.div key="empty" className={styles.emptyFrame} initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={reduce ? fadeOut : { height: 0, opacity: 0, transition: { height: motionTokens.spring.smooth, opacity: exitFast } }} transition={reduce ? instant : { height: { ...motionTokens.spring.smooth }, opacity: { ...enter } }}>
              <motion.div className={styles.empty} initial={reduce ? false : { y: 6 }} animate={{ y: 0 }} transition={reduce ? instant : { ...enter }}><Icon icon={Tick02Icon} size={iconSize.lg} /><strong><SwapText reduce={reduce}>{view === "unread" ? "Nothing unread" : "All clear"}</SwapText></strong><p><SwapText reduce={reduce}>{view === "unread" ? "You’ve seen every update." : "New updates will appear here."}</SwapText></p>{view === "unread" && items.length > 0 && <Button variant="ghost" size="sm" type="button" onClick={() => { setView("all"); }}>View all updates</Button>}</motion.div>
            </motion.div>}
          </AnimatePresence>
        </div>

        <AnimatePresence initial={false}>{readCount > 0 && <motion.div key="footer" className={styles.footerFrame} initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={reduce ? fadeOut : { height: 0, opacity: 0, transition: { height: motionTokens.spring.smooth, opacity: exitFast } }} transition={height}>
          <div className={styles.footer}><span><RollingCount value={readCount} reduce={reduce} /> read</span><Button variant="ghost" size="sm" type="button" onClick={clearRead}>Clear read</Button></div>
        </motion.div>}</AnimatePresence>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  </PopoverPrimitive.Root>;
}

export default NotificationCenter;
