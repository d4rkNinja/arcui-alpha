"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import type { Variants } from "motion/react";
import { Tick02Icon, ArrowDown01Icon as ChevronDown, Clock01Icon as Clock3 } from "@hugeicons/core-free-icons";
import { Icon as Glyph } from "../../../utilities/arc/icons";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { GlideHighlight } from "../../../design-system/motion/indicator";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { collapse, defocus } from "../../../design-system/motion/presets";
import styles from "./time-picker.module.css";

export interface TimePickerProps {
  label: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  description?: string;
  placeholder?: string;
  minuteStep?: 1 | 5 | 10 | 15 | 30;
  format?: "12h" | "24h";
  disabled?: boolean;
  /** Why the chosen time is not accepted, such as an end before its start. Marks the field invalid and replaces the description. */
  error?: string;
  className?: string;
  /** A quiet note beside an option, such as a duration from a start time. */
  getOptionHint?: (value: string) => string | undefined;
}

const pad = (value: number) => String(value).padStart(2, "0");
const toMinutes = (value: string) => { const [h = NaN, m = NaN] = value.split(":").map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 0; };
const enter = motionTokens.ease.enter;
const standard = motionTokens.ease.standard;
const valueFade: Variants = {
  enter: { opacity: 0 },
  center: { opacity: 1, transition: { duration: motionTokens.duration.fast, delay: motionTokens.duration.instant, ease: enter } },
  exit: { opacity: 0, transition: { duration: motionTokens.duration.instant, ease: standard } },
};

export function TimePicker({ label, value, defaultValue = "09:00", onChange, description, placeholder = "Select a time", minuteStep = 15, format = "12h", disabled = false, error, className, getOptionHint }: TimePickerProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const valueId = `${id}-value`;
  const errorId = `${id}-error`;
  const rootRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pointerMove = useRef(false);
  const centerOnOpen = useRef(false);
  /** Digits typed within a second of each other jump to the matching time: "14" or "230". */
  const typed = useRef({ text: "", at: 0 });
  const [internal, setInternal] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const selected = value ?? internal;
  const reduce = useReducedMotion();
  const options = Array.from({ length: Math.ceil(1440 / minuteStep) }, (_, index) => { const minutes = index * minuteStep; const hour = Math.floor(minutes / 60); const minute = minutes % 60; return `${pad(hour)}:${pad(minute)}`; });
  const display = (raw: string) => { const minutes = toMinutes(raw); const hour = Math.floor(minutes / 60); const minute = minutes % 60; return format === "24h" ? `${pad(hour)}:${pad(minute)}` : `${hour % 12 || 12}:${pad(minute)} ${hour < 12 ? "AM" : "PM"}`; };
  useEffect(() => { const close = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); }; document.addEventListener("pointerdown", close); return () => document.removeEventListener("pointerdown", close); }, []);
  // Runs before paint so the menu's first frame is already centered on the selected time.
  useLayoutEffect(() => {
    if (!open || activeIndex < 0 || pointerMove.current) return;
    // Scroll only the menu, never the page: the selected time opens centered, arrow keys then keep the highlight in view.
    const option = optionRefs.current[activeIndex];
    const menu = option?.parentElement;
    if (!option || !menu) return;
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (centerOnOpen.current) { centerOnOpen.current = false; menu.scrollTop = top - (menu.clientHeight - option.offsetHeight) / 2; }
    else if (top < menu.scrollTop) menu.scrollTop = top;
    else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
  }, [activeIndex, open]);
  const choose = (next: string) => { if (value === undefined) setInternal(next); onChange?.(next); setOpen(false); };
  const openMenu = () => {
    const selectedIndex = options.indexOf(selected);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    pointerMove.current = false;
    centerOnOpen.current = true;
    setOpen(true);
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    pointerMove.current = false;
    if (open && (event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      setActiveIndex(event.key === "Home" ? 0 : options.length - 1);
      return;
    }
    if (event.key === "Tab") { setOpen(false); return; }
    if (event.key === "Escape") { event.preventDefault(); setOpen(false); return; }
    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      const now = event.timeStamp;
      const text = now - typed.current.at < 1000 ? typed.current.text + event.key : event.key;
      typed.current = { text, at: now };
      const match = options.findIndex(option => { const shown = display(option).replace(/\D/g, ""); return shown.startsWith(text); });
      if (match >= 0) { if (!open) openMenu(); pointerMove.current = false; setActiveIndex(match); }
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open && activeIndex >= 0) choose(options[activeIndex]!);
      else openMenu();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) { openMenu(); return; }
      setActiveIndex(index => (index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    }
  };
  return <div ref={rootRef} className={[styles.field, className].filter(Boolean).join(" ")}>
    <span id={labelId} className={styles.label}>{label}</span>
    <div className={styles.anchor}>
      <button type="button" className={styles.trigger} disabled={disabled} aria-labelledby={`${labelId} ${valueId}`} role="combobox" aria-activedescendant={open ? `${id}-option-${activeIndex}` : undefined} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-listbox`} aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} onClick={() => open ? setOpen(false) : openMenu()} onKeyDown={onKeyDown}>
        <Glyph icon={Clock3} />
        <span id={valueId} className={styles.srOnly}>{selected ? display(selected) : placeholder}</span>
        <span className={styles.valueText} aria-hidden="true"><AnimatePresence initial={false}><motion.span key={selected || "placeholder"} className={selected ? styles.value : styles.placeholder} variants={reduce ? undefined : valueFade} initial="enter" animate="center" exit="exit">{selected ? display(selected) : placeholder}</motion.span></AnimatePresence></span>
        <Glyph icon={ChevronDown} className={styles.chevron} />
      </button>
      <AnimatePresence initial={false}>{open && <motion.div id={`${id}-listbox`} className={styles.menu} role="listbox" aria-label={`${label} options`}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: .97, filter: defocus(motionTokens.blur.soft) }}
        animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transitionEnd: { filter: "none" }, transition: reduce ? { duration: 0 } : { ...motionTokens.spring.snappy, opacity: { duration: motionTokens.duration.fast, ease: enter } } }}
        exit={{ opacity: 0, ...(reduce ? {} : { y: -4, scale: .98, filter: defocus(motionTokens.blur.subtle) }), transition: { duration: reduce ? 0 : motionTokens.duration.instant, ease: standard } }}>
        <GlideHighlight selector='[data-active="true"]' className={styles.glide} />
        {options.map((option, index) => <button ref={node => { optionRefs.current[index] = node; }} id={`${id}-option-${index}`} type="button" role="option" tabIndex={-1} onMouseDown={event => event.preventDefault()} aria-selected={option === selected} data-active={activeIndex === index || undefined} data-hour={option.endsWith(":00") || undefined} className={styles.option} key={option} onPointerMove={event => { if (event.pointerType !== "touch" && activeIndex !== index) { pointerMove.current = true; setActiveIndex(index); } }} onClick={() => choose(option)}><span>{display(option)}</span>{getOptionHint?.(option) && <span className={styles.hint}>{getOptionHint(option)}</span>}{option === selected && <Glyph icon={Tick02Icon} />}</button>)}
      </motion.div>}</AnimatePresence>
    </div>
    {description && !error && <span className={styles.description}>{description}</span>}
    <div role="alert">
      <AnimatePresence initial={false}>
        {error && <motion.span key="error" className={styles.errorSlot} {...collapse} transition={reduce ? { duration: 0 } : collapse.transition}><span id={errorId} className={styles.error}>{error}</span></motion.span>}
      </AnimatePresence>
    </div>
  </div>;
}
