"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { distance, iconSize, scale } from "../../../design-system/tokens/tokens";
import { forwardRef, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { animate, AnimatePresence, motion, useMotionValue, useIsPresent, useTransform } from "motion/react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import type { AnimationPlaybackControls, Variants } from "motion/react";
import { ElasticIndicator, GlideHighlight } from "../../../design-system/motion/indicator";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { useToday } from "../../../utilities/arc/use-today";
import { Button } from "../../actions/button/button";
import styles from "./calendar.module.css";

export type CalendarDateMatcher = (date: Date) => boolean;

export interface CalendarProps {
  value?: Date;
  onChange?: (date: Date) => void;
  month?: Date;
  onMonthChange?: (month: Date) => void;
  minDate?: Date;
  maxDate?: Date;
  disabledDates?: CalendarDateMatcher;
  locale?: string;
  className?: string;
  /** Adds a Today button that returns to the current month and selects today when it is available. */
  showToday?: boolean;
  /** The month title opens a month and year grid for long jumps. Defaults to true. */
  monthPicker?: boolean;
  /** Days that carry something, such as events or bookings. Each gets a small dot and says so to screen readers. */
  markedDates?: Date[];
  /** What a mark means, appended to the day's accessible name. */
  markedLabel?: string;
}

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const monthStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
/** A horizontal drag this far, or a flick this fast, turns the month. */
const SWIPE_DISTANCE = 56, SWIPE_VELOCITY = 420, DRAG_SLOP = 8;
/** The grid follows the finger at this fraction, so it reads as resistance instead of a free scroll. */
const SWIPE_FOLLOW = 0.55;
const sameDay = (a?: Date, b?: Date) => Boolean(a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate());
const sameMonth = (a?: Date, b?: Date) => Boolean(a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth());
const addDays = (date: Date, amount: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
const addMonths = (date: Date, amount: number) => new Date(date.getFullYear(), date.getMonth() + amount, 1);
/** Moves by whole months and keeps the day, clamped to the shorter month: January 31 plus one month is February 28. */
const shiftMonths = (date: Date, amount: number) => new Date(date.getFullYear(), date.getMonth() + amount, Math.min(date.getDate(), new Date(date.getFullYear(), date.getMonth() + amount + 1, 0).getDate()));
const isBefore = (a: Date, b?: Date) => Boolean(b && startOfDay(a).getTime() < startOfDay(b).getTime());
const isAfter = (a: Date, b?: Date) => Boolean(b && startOfDay(a).getTime() > startOfDay(b).getTime());
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
/** Every month shows six weeks, so the grid keeps one height and never jumps while months change. */
const makeWeeks = (month: Date) => {
  const start = addDays(month, -month.getDay());
  return Array.from({ length: 6 }, (_, week) => Array.from({ length: 7 }, (_, day) => addDays(start, week * 7 + day)));
};

const subscribeNothing = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;
/** The viewer's local date (lib/use-today.ts, shared with date-range-picker). Re-exported so existing imports from calendar keep working. */
export { useToday } from "../../../utilities/arc/use-today";

const { spring, duration, ease, delay } = motionTokens;
/** A later month arrives from the right and pushes the old one out to the left; an earlier month does the reverse. */
/* Direction 0 is a keyboard move: the month swaps in place with no travel and no fade. */
const travel = (step: number, leave: number): Variants => ({
  enter: (direction: number) => (direction ? { opacity: 0, x: step * direction } : { opacity: 1, x: 0 }),
  center: (direction: number) => ({ opacity: 1, x: 0, transition: direction ? { x: spring.snappy, opacity: { duration: duration.fast, delay: delay.follow, ease: ease.enter } } : { duration: 0 } }),
  exit: (direction: number) => ({ opacity: 0, x: -step * direction, transition: { duration: direction ? leave : 0, ease: ease.standard } }),
});
// The leaving month is gone before the arriving one shows, so two sets of numbers are never legible on top of each other.
const slide = travel(distance.xl, duration.instant);
/** The month name rolls the same way, a shorter distance. */
const titleSlide = travel(distance.md, duration.instant);
const titleFade: Variants = { enter: { opacity: 1, x: 0 }, center: { opacity: 1, x: 0, transition: { duration: 0 } }, exit: { opacity: 0, transition: { duration: 0 } } };

/**
 * The selected disc of one month. It is positioned by week and weekday rather than measured, so it glides on a straight
 * line between any two days, and retargets mid-flight on a new pick.
 * It only grows in or fades out when the selection enters or leaves this month.
 */
function SelectionDisc({ cell, reduced }: { cell: number; reduced: boolean }) {
  const visible = cell >= 0;
  const col = useMotionValue(visible ? cell % 7 : 0);
  const row = useMotionValue(visible ? Math.floor(cell / 7) : 0);
  const opacity = useMotionValue(visible ? 1 : 0);
  const scale = useMotionValue(visible ? 1 : 0.7);
  // Each step is one cell plus the 4px gap; percentages resolve against the disc's own size, which matches a cell.
  const transform = useTransform(() => `translate(calc(${col.get()} * (100% + 4px)), calc(${row.get()} * (100% + 4px))) scale(${scale.get()})`);
  const hidden = useRef(!visible);
  useLayoutEffect(() => {
    if (!visible) {
      hidden.current = true;
      const fade = reduced ? { duration: 0 } : { duration: motionTokens.duration.fast, ease: ease.standard };
      const controls = [animate(opacity, 0, fade), animate(scale, 0.7, fade)];
      return () => controls.forEach((control) => control.stop());
    }
    const nextCol = cell % 7, nextRow = Math.floor(cell / 7);
    const controls: AnimationPlaybackControls[] = [];
    if (hidden.current || reduced) { col.jump(nextCol); row.jump(nextRow); }
    else controls.push(animate(col, nextCol, spring.morph), animate(row, nextRow, spring.morph));
    hidden.current = false;
    controls.push(animate(opacity, 1, reduced ? { duration: 0 } : { duration: duration.fast, ease: ease.enter }), animate(scale, 1, reduced ? { duration: 0 } : spring.snappy));
    return () => controls.forEach((control) => control.stop());
  }, [cell, visible, reduced, col, row, opacity, scale]);
  return <motion.span className={styles.highlight} style={{ transform, opacity }} aria-hidden="true"><span className={styles.highlightFill} /></motion.span>;
}

/** Only the incoming month participates in keyboard navigation. */
function MonthPane({ reduced, direction, children }: { reduced: boolean; direction: number; children: ReactNode }) {
  const present = useIsPresent();
  return <motion.div className={styles.monthBody} variants={reduced ? titleFade : slide} custom={direction}
    initial="enter" animate="center" exit="exit" data-present={present || undefined}
    aria-hidden={present ? undefined : true} inert={!present}>{children}</motion.div>;
}

/** The month grid leaves the way it came. While leaving it takes no presses, focus or announcements. */
const MonthGrid = forwardRef<HTMLDivElement, { reduced: boolean; label: string; onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void; children: ReactNode }>(function MonthGrid({ reduced, label, onKeyDown, children }, ref) {
  const present = useIsPresent();
  return <motion.div ref={ref} className={styles.months} role="group" aria-label={label} aria-hidden={present ? undefined : true} inert={!present} onKeyDown={onKeyDown}
    initial={reduced ? false : { opacity: 0, scale: scale.enter }} animate={{ opacity: 1, scale: 1 }}
    exit={{ opacity: 0, scale: reduced ? 1 : scale.exit, transition: { duration: reduced ? 0 : duration.instant, ease: ease.standard } }}
    transition={reduced ? { duration: 0 } : { duration: duration.standard, ease: ease.enter }}>{children}</motion.div>;
});

export function Calendar({
  value,
  onChange,
  month: controlledMonth,
  onMonthChange,
  minDate,
  maxDate,
  disabledDates,
  locale = "en-US",
  className,
  showToday = false,
  monthPicker = true,
  markedDates = [],
  markedLabel = "has events",
}: CalendarProps) {
  const marked = new Set(markedDates.map(dateKey));
  const swipeX = useMotionValue(0);
  const swipe = useRef<{ id: number; x: number; y: number; active: boolean; lastX: number; lastT: number; velocity: number } | null>(null);
  /** Set while a drag ends, so the day under the finger is not also picked. */
  const swiped = useRef(false);
  const titleId = useId();
  /** The year shown by the month grid, or null while the days are shown. */
  const [pickerYear, setPickerYear] = useState<number | null>(null);
  const picking = pickerYear !== null;
  const monthsRef = useRef<HTMLDivElement>(null);
  const titleButtonRef = useRef<HTMLButtonElement>(null);
  const today = useToday();
  // Motion preference only counts after hydration, so server and client markup agree.
  const hydrated = useSyncExternalStore(subscribeNothing, clientSnapshot, serverSnapshot);
  const reducedMotion = (useReducedMotion() ?? false) && hydrated;
  const [internalMonth, setInternalMonth] = useState(() => (value ? monthStart(value) : undefined));
  const [focusedDate, setFocusedDate] = useState(value);
  const viewportRef = useRef<HTMLDivElement>(null);
  const focusRequest = useRef<string | null>(null);
  // Without a value or month the calendar waits for the client's today, then settles on that month once.
  const fallback = value ?? today;
  const month = controlledMonth ? monthStart(controlledMonth) : internalMonth ?? (fallback && monthStart(fallback));
  if (!controlledMonth && !internalMonth && month) setInternalMonth(month);
  const monthTime = month?.getTime();
  const monthKey = month ? dateKey(month) : "pending";
  // Direction is read from the month itself, so arrows, keys, Today, and a controlled month all travel the same way.
  const [shownMonth, setShownMonth] = useState(monthTime);
  const [direction, setDirection] = useState(0);
  const [changed, setChanged] = useState(false);
  // Keys move through months often and fast, so a keyboard change of month does not travel.
  const [keyed, setKeyed] = useState(false);
  if (shownMonth !== monthTime) {
    setShownMonth(monthTime);
    setChanged(shownMonth !== undefined);
    setDirection(keyed || shownMonth === undefined || monthTime === undefined ? 0 : monthTime > shownMonth ? 1 : -1);
  }
  const weeks = useMemo(() => (monthTime === undefined ? [] : makeWeeks(new Date(monthTime))), [monthTime]);
  const formatter = useMemo(() => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }), [locale]);
  const weekdayFormatter = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: "short" }), [locale]);
  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, index) => weekdayFormatter.format(new Date(2024, 0, 7 + index))), [weekdayFormatter]);
  const monthLabel = month ? formatter.format(month) : "";
  // The selected disc glides between days, so each number flips color as the disc actually passes it:
  // the day it leaves waits longer on short hops, the day it lands on waits longer on long ones.
  const valueKey = value ? dateKey(value) : "";
  const [last, setLast] = useState({ key: valueKey, date: value });
  const [handoff, setHandoff] = useState({ from: "", to: "", distance: 0 });
  if (last.key !== valueKey) {
    const days = last.date && value ? Math.round((startOfDay(value).getTime() - startOfDay(last.date).getTime()) / 864e5) : 0;
    const columns = last.date && value ? value.getDay() - last.date.getDay() : 0;
    setLast({ key: valueKey, date: value });
    setHandoff({ from: last.key, to: valueKey, distance: Math.hypot(columns, (days - columns) / 7) });
  }
  const numberDelay = (key: string): CSSProperties | undefined => {
    if (!handoff.distance || reducedMotion || (key !== handoff.to && key !== handoff.from)) return undefined;
    const delay = key === handoff.to ? Math.min(260, 95 + 85 * Math.log(handoff.distance)) : Math.max(20, 130 / handoff.distance);
    return { "--number-delay": `${Math.round(delay)}ms` } as CSSProperties;
  };

  const isDisabled = (date: Date) => isBefore(date, minDate) || isAfter(date, maxDate) || Boolean(disabledDates?.(date));
  const previousMonth = month && addMonths(month, -1);
  const nextMonth = month && addMonths(month, 1);
  // While the month is still unknown the controls keep their resting look, so hydration does not flash them dim.
  const previousDisabled = Boolean(previousMonth && minDate && previousMonth.getTime() < monthStart(minDate).getTime());
  const nextDisabled = Boolean(nextMonth && maxDate && nextMonth.getTime() > monthStart(maxDate).getTime());
  const todaySelectable = Boolean(today && !isDisabled(today) && onChange);
  const todayIdle = Boolean(today && sameMonth(month, today) && (!todaySelectable || sameDay(value, today)));
  // Roving tab stop: the day last focused, else the selection, else today, else the first open day of the month.
  const tabbableKey = (() => {
    const open = (date?: Date) => (date && sameMonth(date, month) && !isDisabled(date) ? dateKey(date) : "");
    return open(focusedDate) || open(value) || open(today) || dateKey(weeks.flat().find((date) => sameMonth(date, month) && !isDisabled(date)) ?? new Date(0));
  })();

  const changeMonth = (target: Date, byKeyboard = false) => {
    const normalized = monthStart(target);
    setKeyed(byKeyboard);
    if (!controlledMonth) setInternalMonth(normalized);
    onMonthChange?.(normalized);
  };

  /** Keyboard focus lands on the new day in the same frame the month changes. */
  useLayoutEffect(() => {
    const key = focusRequest.current;
    if (!key) return;
    const button = viewportRef.current?.querySelector<HTMLButtonElement>(`[data-present] [data-date="${key}"]`);
    if (button) { focusRequest.current = null; button.focus({ preventScroll: true }); }
  });

  /** Clamps a keyboard move to the allowed range and steps past blocked days in the direction of travel. */
  const moveFocus = (from: Date, target: Date, step: number) => {
    let next = isBefore(target, minDate) && minDate ? startOfDay(minDate) : isAfter(target, maxDate) && maxDate ? startOfDay(maxDate) : target;
    for (let tries = 0; tries < 42 && isDisabled(next); tries += 1) next = addDays(next, step);
    if (isDisabled(next) || sameDay(next, from)) return;
    setFocusedDate(next);
    focusRequest.current = dateKey(next);
    if (!sameMonth(next, month)) changeMonth(next, true);
  };

  const onDayKeyDown = (event: KeyboardEvent<HTMLButtonElement>, date: Date) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!isDisabled(date)) onChange?.(date);
      return;
    }
    const moves: Record<string, [Date, number]> = {
      ArrowLeft: [addDays(date, -1), -1],
      ArrowRight: [addDays(date, 1), 1],
      ArrowUp: [addDays(date, -7), -1],
      ArrowDown: [addDays(date, 7), 1],
      Home: [addDays(date, -date.getDay()), 1],
      End: [addDays(date, 6 - date.getDay()), -1],
      PageUp: [shiftMonths(date, event.shiftKey ? -12 : -1), -1],
      PageDown: [shiftMonths(date, event.shiftKey ? 12 : 1), 1],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    moveFocus(date, move[0], move[1]);
  };

  useLayoutEffect(() => {
    if (picking) monthsRef.current?.querySelector<HTMLButtonElement>("[tabindex='0']")?.focus({ preventScroll: true });
  }, [picking]);

  /* Turning the year slides the month names in from the side the year came from; the selection mark stays put. */
  const lastYear = useRef(pickerYear);
  useLayoutEffect(() => {
    const from = lastYear.current;
    lastYear.current = pickerYear;
    const names = monthsRef.current?.querySelectorAll<HTMLElement>("button > span");
    if (!names?.length || from === null || pickerYear === null || from === pickerYear || reducedMotion) return;
    const controls = animate(names, { x: [distance.lg * Math.sign(pickerYear - from), 0], opacity: [0, 1] }, { duration: duration.standard, ease: ease.enter });
    return () => controls.stop();
  }, [pickerYear, reducedMotion]);

  const monthAllowed = (target: Date) => !(minDate && target.getTime() < monthStart(minDate).getTime()) && !(maxDate && target.getTime() > monthStart(maxDate).getTime());
  const closePicker = () => { setPickerYear(null); titleButtonRef.current?.focus({ preventScroll: true }); };
  const chooseMonth = (target: Date) => { changeMonth(target); closePicker(); };
  const onMonthKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closePicker(); return; }
    const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 } as Record<string, number>)[event.key];
    if (!step) return;
    event.preventDefault();
    const buttons = Array.from(monthsRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
    const next = buttons[buttons.indexOf(event.target as HTMLButtonElement) + step];
    if (next && !next.disabled) next.focus({ preventScroll: true });
  };
  const previousYearDisabled = picking && Boolean(minDate && pickerYear <= minDate.getFullYear());
  const nextYearDisabled = picking && Boolean(maxDate && pickerYear >= maxDate.getFullYear());
  const shortMonth = useMemo(() => new Intl.DateTimeFormat(locale, { month: "short" }), [locale]);

  const onSwipeStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    swiped.current = false;
    if (event.button !== 0 || !event.isPrimary) return;
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false, lastX: event.clientX, lastT: event.timeStamp, velocity: 0 };
  };
  const onSwipeMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = swipe.current;
    if (!state || state.id !== event.pointerId) return;
    const dx = event.clientX - state.x;
    if (!state.active) {
      if (Math.abs(dx) < DRAG_SLOP) return;
      if (Math.abs(event.clientY - state.y) > Math.abs(dx)) { swipe.current = null; return; }
      state.active = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const elapsed = event.timeStamp - state.lastT;
    if (elapsed > 0) state.velocity = ((event.clientX - state.lastX) / elapsed) * 1000;
    state.lastX = event.clientX;
    state.lastT = event.timeStamp;
    const blocked = dx > 0 ? previousDisabled : nextDisabled;
    if (!reducedMotion) swipeX.set(dx * (blocked ? SWIPE_FOLLOW / 4 : SWIPE_FOLLOW));
  };
  const onSwipeEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = swipe.current;
    if (!state || state.id !== event.pointerId) return;
    swipe.current = null;
    if (!state.active) return;
    swiped.current = true;
    const dx = event.clientX - state.x;
    const flick = Math.abs(state.velocity) > SWIPE_VELOCITY && event.timeStamp - state.lastT < 80;
    if (event.type !== "pointercancel" && (Math.abs(dx) > SWIPE_DISTANCE || flick)) {
      const forward = (flick ? state.velocity : dx) < 0;
      if (forward && !nextDisabled && nextMonth) changeMonth(nextMonth);
      else if (!forward && !previousDisabled && previousMonth) changeMonth(previousMonth);
    }
    if (!reducedMotion) animate(swipeX, 0, { ...spring.smooth, velocity: state.velocity * SWIPE_FOLLOW });
  };

  const goToToday = () => {
    setPickerYear(null);
    if (!today || !month || todayIdle) return;
    setFocusedDate(today);
    if (!sameMonth(today, month)) changeMonth(today);
    if (todaySelectable && !sameDay(value, today)) onChange?.(today);
  };

  const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");
  // Six fixed weeks per month, so a day's cell is its distance from the first day on the grid.
  const cellOf = (paneMonth: Date) => {
    if (!value) return -1;
    const first = addDays(paneMonth, -paneMonth.getDay());
    const index = Math.round((startOfDay(value).getTime() - first.getTime()) / 864e5);
    return index >= 0 && index < 42 ? index : -1;
  };

  const renderMonth = (paneMonth: Date) => <>
    <SelectionDisc cell={cellOf(paneMonth)} reduced={reducedMotion} />
    <div className={styles.grid} role="grid" aria-label={formatter.format(paneMonth)}>
    {makeWeeks(paneMonth).map((week) => <div key={dateKey(week[0]!)} className={styles.week} role="row">
      {week.map((date) => {
        const key = dateKey(date);
        const selected = sameDay(date, value);
        const isToday = sameDay(date, today);
        return <button
          key={key}
          type="button"
          role="gridcell"
          data-date={key}
          aria-label={marked.has(key) ? `${date.toLocaleDateString(locale, { dateStyle: "full" })}, ${markedLabel}` : date.toLocaleDateString(locale, { dateStyle: "full" })}
          data-marked={marked.has(key) || undefined}
          aria-selected={selected}
          aria-current={isToday ? "date" : undefined}
          tabIndex={key === tabbableKey ? 0 : -1}
          disabled={isDisabled(date)}
          style={numberDelay(key)}
          className={cx(styles.day, !sameMonth(date, paneMonth) && styles.outside, selected && styles.selected, isToday && styles.today)}
          onFocus={() => setFocusedDate(date)}
          onKeyDown={(event) => onDayKeyDown(event, date)}
          onClick={() => onChange?.(date)}
        ><span className={styles.dayNumber}>{date.getDate()}</span></button>;
      })}
    </div>)}
    </div>
  </>;

  return <section className={cx(styles.calendar, className)} aria-labelledby={titleId}>
      <div className={styles.header}>
        <h2 className={styles.heading}>
          <span id={titleId} className={styles.srOnly}>{monthLabel}</span>
          {monthPicker && month ? <button ref={titleButtonRef} type="button" className={styles.titleButton} aria-label={picking ? `${pickerYear}, back to days` : `${monthLabel}, choose month`} aria-expanded={picking} onClick={() => setPickerYear(picking ? null : month.getFullYear())}>
            <span className={styles.title} aria-hidden="true"><span className={styles.titleRow}>{picking ? pickerYear : monthLabel}</span></span>
            <Icon icon={ArrowDown01Icon} size={iconSize.sm} />
          </button> : <span className={styles.title} aria-hidden="true">
            <AnimatePresence initial={false} custom={direction}>
              {month && <motion.span key={monthKey} className={styles.titleRow} custom={direction} variants={reducedMotion ? titleFade : titleSlide} initial="enter" animate="center" exit="exit">{monthLabel}</motion.span>}
            </AnimatePresence>
          </span>}
        </h2>
        <span className={styles.srOnly} aria-live="polite">{changed ? monthLabel : ""}</span>
        <div className={styles.navigation}>
          {showToday && <Button type="button" variant="ghost" size="sm" className={styles.todayButton} aria-disabled={todayIdle || undefined} aria-label={today ? `Today, ${today.toLocaleDateString(locale, { dateStyle: "full" })}` : "Today"} onClick={goToToday}>Today</Button>}
          <Button iconOnly type="button" variant="ghost" size="sm" className={styles.navButton} aria-label={picking ? "Previous year" : "Previous month"} aria-disabled={(picking ? previousYearDisabled : previousDisabled) || undefined} onClick={() => { if (picking) { if (!previousYearDisabled) setPickerYear(pickerYear - 1); } else if (!previousDisabled && previousMonth) changeMonth(previousMonth); }}><Icon icon={ArrowLeft01Icon} size={iconSize.md} /></Button>
          <Button iconOnly type="button" variant="ghost" size="sm" className={styles.navButton} aria-label={picking ? "Next year" : "Next month"} aria-disabled={(picking ? nextYearDisabled : nextDisabled) || undefined} onClick={() => { if (picking) { if (!nextYearDisabled) setPickerYear(pickerYear + 1); } else if (!nextDisabled && nextMonth) changeMonth(nextMonth); }}><Icon icon={ArrowRight01Icon} size={iconSize.md} /></Button>
        </div>
      </div>
      <div className={styles.body} data-picking={picking || undefined}>
      <div className={styles.days} inert={picking || undefined}>
      <div className={styles.weekdays} aria-hidden="true">{weekdays.map((day, index) => <span key={`${day}-${index}`}>{day.slice(0, 2)}</span>)}</div>
      <div className={styles.monthViewport} ref={viewportRef} onPointerDown={onSwipeStart} onPointerMove={onSwipeMove} onPointerUp={onSwipeEnd} onPointerCancel={onSwipeEnd}
        onClickCapture={(event) => { if (swiped.current) { swiped.current = false; event.preventDefault(); event.stopPropagation(); } }}>
        <motion.div className={styles.swipeLayer} style={{ x: swipeX }}>
          {month ? <AnimatePresence initial={false} custom={direction}><MonthPane key={monthKey} direction={direction} reduced={reducedMotion}>{renderMonth(month)}</MonthPane></AnimatePresence>
            : <div className={styles.monthBody} aria-hidden="true"><div className={styles.grid}>{Array.from({ length: 6 }, (_, week) => <div key={week} className={styles.week}>{Array.from({ length: 7 }, (_, day) => <span key={day} className={styles.placeholderDay} />)}</div>)}</div></div>}
        </motion.div>
      </div>
      </div>
      <AnimatePresence initial={false}>
      {picking && <MonthGrid key="months" ref={monthsRef} reduced={reducedMotion} label={`Months of ${pickerYear}`} onKeyDown={onMonthKeyDown}>
        <GlideHighlight selector="button:focus-visible" hover="button:not(:disabled)" className={styles.monthGlide} />
        <ElasticIndicator selector='button[aria-pressed="true"]' instant className={styles.monthMark} />
        {Array.from({ length: 12 }, (_, index) => {
          const target = new Date(pickerYear, index, 1);
          const shownNow = sameMonth(target, month);
          return <button key={index} type="button" aria-pressed={shownNow} aria-current={sameMonth(target, today) ? "date" : undefined} aria-label={formatter.format(target)} tabIndex={shownNow || (month?.getFullYear() !== pickerYear && index === 0) ? 0 : -1} disabled={!monthAllowed(target)} onClick={() => chooseMonth(target)}><span>{shortMonth.format(target)}</span></button>;
        })}
      </MonthGrid>}
      </AnimatePresence>
      </div>
    </section>;
}

export { addDays, addMonths, sameDay, startOfDay };
