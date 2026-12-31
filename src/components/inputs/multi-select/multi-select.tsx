"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { ScrollArea } from "../../disclosure/scroll-area/scroll-area";
import { iconSize } from "../../../design-system/tokens/tokens";
import { Button } from "../../actions/button/button";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import type { Variants } from "motion/react";
import { ArrowDown01Icon as ChevronDown, Cancel01Icon as X } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { GlideHighlight } from "../../../design-system/motion/indicator";
import styles from "./multi-select.module.css";

export interface MultiSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface MultiSelectProps {
  label: string;
  options: MultiSelectOption[];
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  placeholder?: string;
  description?: string;
  /** Most chips shown before the rest fold into "+N". By default the field shows as many as fit its width. */
  maxVisible?: number;
  /** Offers select all and clear above the options. On by default. */
  selectAll?: boolean;
  disabled?: boolean;
  /** Message under the field when the choice needs fixing. Marks the field invalid. */
  error?: string;
  className?: string;
}

const enter = motionTokens.ease.enter;
const standard = motionTokens.ease.standard;
/** Each chip sits in a slot whose width opens and collapses on a spring, so neighbours travel with it and nothing overlaps. */
const slot: Variants = {
  hidden: { width: 0, opacity: 0 },
  shown: { width: "auto", opacity: 1, transition: { width: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast, ease: enter } } },
  gone: { width: 0, opacity: 0, transition: { width: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.instant, ease: standard } } },
};
/** The chip itself grows in from .9 with a soft blur and shrinks back as it leaves. */
const chip: Variants = {
  hidden: { scale: 0.9, filter: `blur(${motionTokens.blur.subtle}px)` },
  shown: { scale: 1, filter: "blur(0px)", transition: { ...motionTokens.spring.snappy, filter: { duration: motionTokens.duration.standard, ease: enter } } },
  gone: { scale: 0.9, filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.instant, ease: standard } },
};
/** Reduced motion keeps short crossfades; resting states match the moving variants so server and client markup agree. */
const fade: Variants = { hidden: { opacity: 0 }, shown: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: motionTokens.duration.instant } }, gone: { opacity: 0, transition: { duration: motionTokens.duration.instant } } };
const slotFade: Variants = { hidden: { opacity: 0 }, shown: { width: "auto", opacity: 1, transition: { duration: motionTokens.duration.instant } }, gone: { opacity: 0, transition: { duration: motionTokens.duration.instant } } };
const chipStill: Variants = { hidden: { scale: 1, filter: "blur(0px)" }, shown: { scale: 1, filter: "blur(0px)" }, gone: { scale: 1, filter: "blur(0px)" } };
/** The overflow count rolls: a larger number rises from below, a smaller one drops from above. */
const roll: Variants = {
  hidden: (direction: number) => ({ opacity: 0, y: `${direction * 0.5}em`, filter: `blur(${motionTokens.blur.subtle}px)` }),
  shown: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: motionTokens.duration.standard, ease: enter } },
  gone: (direction: number) => ({ opacity: 0, y: `${direction * -0.5}em`, filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.instant, ease: standard } }),
};

/** A check that draws itself when an option is picked and retracts when it is removed. */
function CheckMark({ reduce }: { reduce: boolean | null }) {
  return <svg className={styles.check} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <motion.path d="M4 12.5 9 17.5 20 6.5" initial={reduce ? { opacity: 0 } : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} exit={reduce ? { opacity: 0 } : { pathLength: 0, opacity: 0 }} transition={reduce ? { duration: motionTokens.duration.instant } : { pathLength: { duration: motionTokens.duration.standard, ease: enter }, opacity: { duration: motionTokens.duration.instant } }} />
  </svg>;
}

export function MultiSelect({ label, options, value, defaultValue = [], onValueChange, placeholder = "Select options", description, maxVisible, selectAll = true, disabled = false, error, className }: MultiSelectProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const valueId = `${id}-value`;
  const rootRef = useRef<HTMLDivElement>(null);
  const [internal, setInternal] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const selected = value ?? internal;
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const labelFor = (item: string) => options.find((option) => option.value === item)?.label ?? item;
  // Chips are measured on a hidden ruler, so the field shows every one that fits instead of a fixed pair.
  const valueRef = useRef<HTMLSpanElement>(null);
  const rulerRef = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState<number | null>(null);
  const labels = selected.map(labelFor);
  const measureKey = labels.join("\u0000");
  useEffect(() => {
    const box = valueRef.current, ruler = rulerRef.current;
    if (!box || !ruler || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const room = box.clientWidth;
      const widths = Array.from(ruler.children, (node) => (node as HTMLElement).offsetWidth + parseFloat(getComputedStyle(node).marginRight || "0"));
      const more = widths.pop() ?? 0;
      if (!room || !widths.length) { setFit(null); return; }
      let used = 0, count = 0;
      for (const width of widths) {
        const rest = count + 1 < widths.length ? more : 0;
        if (used + width + rest > room) break;
        used += width; count += 1;
      }
      setFit(Math.max(1, count));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [measureKey]);
  const shownCount = Math.min(fit ?? maxVisible ?? 2, maxVisible ?? Number.POSITIVE_INFINITY);
  const visible = selected.slice(0, shownCount).map((item) => ({ value: item, label: labelFor(item) }));
  const remaining = Math.max(0, selected.length - visible.length);
  // A closed menu forgets its highlight, so the next open starts clean instead of on a stale hovered row.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) { setWasOpen(open); if (!open) setActiveIndex(-1); }
  const [previousRemaining, setPreviousRemaining] = useState(remaining);
  const [countDirection, setCountDirection] = useState(1);
  if (previousRemaining !== remaining) { setPreviousRemaining(remaining); setCountDirection(remaining > previousRemaining ? 1 : -1); }

  useEffect(() => {
    const close = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const update = (next: string[]) => { if (value === undefined) setInternal(next); onValueChange?.(next); };
  const toggle = (option: MultiSelectOption) => {
    if (disabled || option.disabled) return;
    update(selectedSet.has(option.value) ? selected.filter((item) => item !== option.value) : [...selected, option.value]);
  };
  const clear = () => { update([]); rootRef.current?.querySelector<HTMLButtonElement>("[aria-haspopup]")?.focus(); };
  const enabled = options.map((option, index) => option.disabled ? -1 : index).filter((index) => index >= 0);
  const enabledValues = options.filter((option) => !option.disabled).map((option) => option.value);
  const allSelected = enabledValues.length > 0 && enabledValues.every((item) => selectedSet.has(item));
  const chooseAll = () => { if (!disabled) update(allSelected ? [] : enabledValues); };
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (open && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") { event.preventDefault(); chooseAll(); return; }
    if ((event.key === "Enter" || event.key === " ") && open && enabled.includes(activeIndex)) { event.preventDefault(); toggle(options[activeIndex]!); return; }
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpen(!open); setActiveIndex(enabled[0] ?? -1); return; }
    if (event.key === "Escape" || event.key === "Tab") { setOpen(false); return; }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && enabled.length) {
      event.preventDefault(); setOpen(true);
      const current = enabled.indexOf(activeIndex);
      const next = current < 0 ? (event.key === "ArrowDown" ? 0 : enabled.length - 1) : event.key === "ArrowDown" ? (current + 1) % enabled.length : (current - 1 + enabled.length) % enabled.length;
      setActiveIndex(enabled[next]!);
    }
  };
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const option = document.getElementById(`${id}-option-${activeIndex}`);
    const list = option?.parentElement;
    if (!option || !list) return;
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
    }
  }, [open, activeIndex, id]);
  const reduce = useReducedMotion();

  return <div ref={rootRef} className={[styles.field, className].filter(Boolean).join(" ")}>
    <span id={labelId} className={styles.label}>{label}</span>
    <div className={styles.control}><button type="button" role="combobox" className={`${styles.trigger} ${selected.length ? styles.hasClear : ""}`} disabled={disabled} aria-labelledby={`${labelId} ${valueId}`} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} aria-haspopup="listbox" aria-expanded={open} aria-activedescendant={open && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined} aria-controls={`${id}-listbox`} onClick={() => setOpen((current) => !current)} onKeyDown={onKeyDown}>
      <span id={valueId} className={styles.srOnly}>{selected.length ? selected.map(labelFor).join(", ") : placeholder}</span>
      <span ref={valueRef} className={styles.value} aria-hidden="true">
        {/* Text comes from CSS, so the ruler adds no second copy of the labels to the document. */}
        <span ref={rulerRef} className={styles.ruler}>
          {labels.map((text, index) => <span key={index} className={`v2-badge ${styles.chip}`} data-text={text} />)}
          <span className={styles.more} data-text={`+${selected.length}`} />
        </span>
        <AnimatePresence initial={false}>
          {visible.map((item) => <motion.span key={`chip-${item.value}`} className={styles.slot} variants={reduce ? slotFade : slot} initial="hidden" animate="shown" exit="gone"><motion.span className={`v2-badge ${styles.chip}`} variants={reduce ? chipStill : chip}>{item.label}</motion.span></motion.span>)}
          {remaining > 0 && <motion.span key="more" className={styles.slot} variants={reduce ? slotFade : slot} initial="hidden" animate="shown" exit="gone"><motion.span className={styles.more} variants={reduce ? chipStill : chip}>+<span className={styles.count}><AnimatePresence initial={false} custom={countDirection}><motion.span key={remaining} custom={countDirection} variants={reduce ? fade : roll} initial="hidden" animate="shown" exit="gone">{remaining}</motion.span></AnimatePresence></span></motion.span></motion.span>}
          {!selected.length && <motion.span key="placeholder" className={styles.placeholder} variants={fade} initial="hidden" animate="shown" exit="gone">{placeholder}</motion.span>}
        </AnimatePresence>
      </span>
      <Icon icon={ChevronDown} size={iconSize.md} className={styles.chevron} />
    </button>
    {selected.length > 0 && !disabled && <Button type="button" size="sm" variant="ghost" aria-label="Clear selections" className={styles.clear} onClick={clear}><Icon icon={X} size={iconSize.sm} /></Button>}
    <AnimatePresence initial={false}>
      {open && <motion.div className={styles.menu}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: .97, filter: `blur(${motionTokens.blur.soft}px)` }}
        animate={{ opacity: 1, y: 0, scale: 1, ...(reduce ? {} : { filter: "blur(0px)", transitionEnd: { filter: "none" } }), transition: reduce ? { duration: motionTokens.duration.instant } : { ...motionTokens.spring.snappy, opacity: { duration: motionTokens.duration.fast, ease: enter }, filter: { duration: motionTokens.duration.fast, ease: enter } } }}
        exit={{ opacity: 0, ...(reduce ? {} : { y: -4, scale: .98, filter: `blur(${motionTokens.blur.subtle}px)` }), transition: { duration: motionTokens.duration.instant, ease: standard } }}>
        {selectAll && options.length > 1 && <div className={styles.menuHead}>
          <span className={styles.countLabel}>{selected.length} of {options.length} selected</span>
          <span className={styles.menuActions}>
            <button type="button" tabIndex={-1} className={styles.menuAction} disabled={allSelected} onMouseDown={event => event.preventDefault()} onClick={chooseAll}>Select all</button>
            <button type="button" tabIndex={-1} className={styles.menuAction} disabled={!selected.length} onMouseDown={event => event.preventDefault()} onClick={clear}>Clear</button>
          </span>
        </div>}
        <ScrollArea fade={0} viewportTabIndex={-1} id={`${id}-listbox`} viewportClassName={styles.listbox} role="listbox" aria-label={label} aria-multiselectable="true">
          <GlideHighlight className={styles.glide} selector='[data-active="true"]' hover={`.${styles.option}`} />
          {!options.length && <p className={styles.empty}>No options</p>}
          {options.map((option, index) => <button type="button" role="option" id={`${id}-option-${index}`} tabIndex={-1} onMouseDown={event => event.preventDefault()} aria-selected={selectedSet.has(option.value)} aria-disabled={option.disabled || undefined} key={option.value} className={styles.option} data-active={activeIndex === index || undefined} disabled={option.disabled} onPointerMove={() => { if (activeIndex !== index) setActiveIndex(index); }} onClick={() => toggle(option)}>
            <span className={styles.box} aria-hidden="true"><AnimatePresence initial={false}>{selectedSet.has(option.value) && <CheckMark key="check" reduce={reduce} />}</AnimatePresence></span><span>{option.label}</span>
          </button>)}
        </ScrollArea>
      </motion.div>}
    </AnimatePresence>
    </div>
    {error ? <span id={`${id}-error`} className={styles.error} role="alert">{error}</span> : description && <span className={styles.description}>{description}</span>}
  </div>;
}

export default MultiSelect;