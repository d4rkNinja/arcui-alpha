"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { iconSize } from "../../../design-system/tokens/tokens";
import { Button } from "../../actions/button/button";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { ButtonHTMLAttributes, FocusEvent, KeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import type { Variants } from "motion/react";
import { Calendar03Icon, ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { Calendar, type CalendarDateMatcher } from "../calendar/calendar";
import { useToday } from "../../../utilities/arc/use-today";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import styles from "./date-picker.module.css";

export interface DatePickerProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "value" | "onChange"> {
  label: string;
  value?: Date;
  onChange?: (date: Date | undefined) => void;
  description?: string;
  placeholder?: string;
  minDate?: Date;
  maxDate?: Date;
  disabledDates?: CalendarDateMatcher;
  locale?: string;
  format?: Intl.DateTimeFormatOptions;
  /** Adds a Today button to the calendar header. */
  showToday?: boolean;
  /** One-press shortcuts above the calendar, such as "Tomorrow" or "Next Monday". Dates come from the caller. */
  presets?: { label: string; date: Date }[];
  /** Shows how far the picked day is from today, such as "In 3 days", inside the field. */
  showRelative?: boolean;
}

const monthStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const { spring, duration, ease } = motionTokens;
const instant = { duration: 0 };
const crossfade: Variants = {
  enter: { opacity: 0 },
  center: { opacity: 1, transition: { duration: motionTokens.duration.fast, delay: motionTokens.duration.instant, ease: motionTokens.ease.standard } },
  exit: { opacity: 0, transition: { duration: motionTokens.duration.instant } },
};
const instantFade: Variants = { enter: { opacity: 1 }, center: { opacity: 1 }, exit: { opacity: 0, transition: { duration: 0 } } };

export function DatePicker({ label, value, onChange, description, placeholder = "Select a date", minDate, maxDate, disabledDates, locale = "en-US", format = { month: "short", day: "numeric", year: "numeric" }, showToday, presets, showRelative = false, id, className, disabled, ...buttonProps }: DatePickerProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = description ? `${controlId}-description` : undefined;
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => monthStart(value ?? new Date()));
  /** The calendar opens above the field when it does not fit below and there is more room above. */
  const [above, setAbove] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const formatter = new Intl.DateTimeFormat(locale, format);
  const reduce = useReducedMotion() ?? false;
  const time = value?.getTime() ?? null;
  const shown = value ? formatter.format(value) : placeholder;
  const today = useToday();
  const distance = showRelative && value && today ? Math.round((new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime() - today.getTime()) / 864e5) : null;
  const relative = distance === null ? "" : new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(distance, "day");

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) { window.clearTimeout(closeTimer.current); setOpen(false); } };
    document.addEventListener("pointerdown", onPointerDown);
    return () => { document.removeEventListener("pointerdown", onPointerDown); window.clearTimeout(closeTimer.current); };
  }, []);

  useLayoutEffect(() => {
    const popover = popoverRef.current, trigger = triggerRef.current;
    if (!open || !popover || !trigger) return;
    const field = trigger.getBoundingClientRect();
    const roomBelow = window.innerHeight - field.bottom;
    // Above only when it fits there whole: content past the top of the page cannot be scrolled to, content below can.
    const need = popover.offsetHeight + field.height / 2;
    const up = need > roomBelow && need <= field.top;
    setAbove(up);
    // A short screen can fit neither side, so scroll just enough to reach the footer.
    const frame = requestAnimationFrame(() => popover.scrollIntoView?.({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  /** Opening moves focus to the day that owns the tab stop, so arrows work at once; a pointer open shows no ring. */
  useEffect(() => {
    if (open) popoverRef.current?.querySelector<HTMLButtonElement>("[data-present] [data-date][tabindex=\"0\"]")?.focus({ preventScroll: true });
  }, [open]);

  /** Closing hands focus back to the trigger when it was inside the calendar, so keyboard users never land on the page body. */
  const close = () => {
    window.clearTimeout(closeTimer.current);
    if (popoverRef.current?.contains(document.activeElement)) triggerRef.current?.focus();
    setOpen(false);
  };
  /** The calendar always opens on the month of the current value, or today's month. */
  const show = () => { window.clearTimeout(closeTimer.current); setMonth(monthStart(value ?? new Date())); setOpen(true); };
  /** A picked day lets the highlight glide onto it and the footer confirm it, then the calendar returns to the field. */
  const selectDate = (date: Date | undefined) => {
    onChange?.(date);
    window.clearTimeout(closeTimer.current);
    if (reduce || !date) close();
    else closeTimer.current = window.setTimeout(close, motionTokens.duration.standard * 1000);
  };
  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if ((event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") && !open) { event.preventDefault(); show(); }
    if (event.key === "Escape") close();
  };
  /** Tabbing past the popover closes it; focus moving within the field keeps it open. */
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (open && next && !rootRef.current?.contains(next)) { window.clearTimeout(closeTimer.current); setOpen(false); }
  };

  return <div className={[styles.field, className].filter(Boolean).join(" ")} ref={rootRef} onBlur={onBlur}>
    <label className={styles.label} htmlFor={controlId}>{label}</label>
    <div className={styles.anchor}>
      <button {...buttonProps} ref={triggerRef} id={controlId} type="button" disabled={disabled} aria-haspopup="dialog" aria-expanded={open} aria-describedby={hintId} className={styles.trigger} onClick={() => (open ? close() : show())} onKeyDown={onTriggerKeyDown}>
        <Icon icon={Calendar03Icon} size={iconSize.md} />
        <span className={styles.srOnly}>{shown}</span>
        <span className={styles.valueText} aria-hidden="true">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={shown} className={value ? styles.value : styles.placeholder} variants={reduce ? instantFade : crossfade} initial="enter" animate="center" exit="exit">{shown}</motion.span>
          </AnimatePresence>
        </span>
        <AnimatePresence initial={false} mode="popLayout">
          {relative && <motion.span key={relative} className={styles.relative} data-past={distance! < 0 || undefined} variants={reduce ? instantFade : crossfade} initial="enter" animate="center" exit="exit">{relative}</motion.span>}
        </AnimatePresence>
        <Icon icon={ArrowDown01Icon} size={iconSize.md} className={styles.chevron} />
      </button>
      <AnimatePresence>
        {open && <motion.div ref={popoverRef} onAnimationComplete={() => { if (open) popoverRef.current?.scrollIntoView?.({ block: "nearest" }); }} className={styles.popover} data-side={above ? "top" : "bottom"} role="dialog" aria-label={`${label} calendar`} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); close(); } }}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: above ? 4 : -4, scale: .98, filter: `blur(${motionTokens.blur.soft}px)` }}
          animate={{ opacity: 1, y: 0, scale: 1, ...(reduce ? {} : { filter: "blur(0px)", transitionEnd: { filter: "none" } }), transition: reduce ? instant : { ...spring.snappy, opacity: { duration: duration.fast, ease: ease.enter }, filter: { duration: duration.fast, ease: ease.enter } } }}
          exit={{ opacity: 0, ...(reduce ? {} : { y: above ? 6 : -6, scale: .97, filter: `blur(${motionTokens.blur.subtle}px)` }), transition: { duration: reduce ? 0 : motionTokens.duration.exit, ease: ease.standard } }}>
          {presets?.length ? <div className={styles.presets} role="group" aria-label="Shortcuts">{presets.map((preset) => { const blocked = Boolean((minDate && preset.date < minDate) || (maxDate && preset.date > maxDate) || disabledDates?.(preset.date)); const on = value?.toDateString() === preset.date.toDateString(); return <Button key={preset.label} type="button" size="xs" variant={on ? "soft" : "secondary"} aria-pressed={on} disabled={blocked} onClick={() => selectDate(preset.date)}>{preset.label}</Button>; })}</div> : null}
          <Calendar value={value} onChange={selectDate} month={month} onMonthChange={setMonth} minDate={minDate} maxDate={maxDate} disabledDates={disabledDates} locale={locale} showToday={showToday} />
          <div className={styles.footer}><Button size="sm" variant="ghost" type="button" onClick={() => selectDate(undefined)} disabled={!value}>Clear</Button><span className={styles.status}><AnimatePresence initial={false}><motion.span key={time ?? "none"} variants={reduce ? instantFade : crossfade} initial="enter" animate="center" exit="exit">{value ? `Selected ${formatter.format(value)}` : "Choose a day"}</motion.span></AnimatePresence></span></div>
        </motion.div>}
      </AnimatePresence>
    </div>
    {description && <span id={hintId} className={styles.description}>{description}</span>}
  </div>;
}
