"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, type MotionValue } from "motion/react";
import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { iconSize, scale } from "../../../design-system/tokens/tokens";
import { Icon } from "../../../utilities/arc/icons";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import styles from "./filter-toolbar.module.css";

/** A search that waits as an icon and grows into an input. It filters; it does not list results. */
export interface FilterToolbarSearch {
  value: string;
  onChange: (value: string) => void;
  /** Names the button and the input. */
  label?: string;
  placeholder?: string;
  /** The widest the input grows on a wide toolbar, in rem. */
  maxWidth?: number;
}

const still = { duration: 0 };

/** The search button that grows into an input. Width is one motion value, so a quick toggle reverses from where it is. */
export function ToolbarSearch({ search, onOpenChange }: { search: FilterToolbarSearch; onOpenChange: (open: boolean) => void }) {
  const { value, onChange, label = "Search", placeholder = label, maxWidth = 15 } = search;
  const reduced = useReducedMotion() ?? false;
  const [open, setOpen] = useState(!!value);
  const cell = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), toggle = useRef<HTMLButtonElement>(null);
  const width = useMotionValue<number | "auto">("auto");
  const expanded = open || !!value;
  const first = useRef(true);
  useEffect(() => { onOpenChange(expanded); }, [expanded, onOpenChange]);
  useLayoutEffect(() => {
    const node = cell.current;
    if (!node) return;
    const rest = () => toggle.current?.offsetHeight ?? 0;
    const row = node.parentElement!;
    /** The bar's free room: its width less whatever sits beside the search. */
    const room = () => {
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      return Array.from(row.children).reduce((free, child) => child === node || !(child as HTMLElement).offsetWidth ? free : free - (child as HTMLElement).offsetWidth - gap, row.clientWidth);
    };
    const target = () => {
      if (!expanded) return rest();
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      return Math.max(rest(), Math.min(maxWidth * rem, room()));
    };
    const travel = () => animate(width as MotionValue<number>, target(), { ...motionTokens.spring.resize, onComplete: () => { if (!expanded) width.jump("auto"); } });
    if (first.current || reduced) { if (expanded) width.jump(target()); else width.jump("auto"); first.current = false; }
    else {
      if (width.get() === "auto") width.jump(rest());
      travel();
    }
    if (!expanded || typeof ResizeObserver === "undefined") return;
    // The room can change while the field is still travelling (its neighbours fold away), so it retargets.
    const observer = new ResizeObserver(() => { if (width.isAnimating()) travel(); else width.jump(target()); });
    observer.observe(row);
    for (const child of row.children) if (child !== node) observer.observe(child);
    return () => observer.disconnect();
  }, [expanded, maxWidth, reduced, width]);
  function expand() { setOpen(true); window.requestAnimationFrame(() => input.current?.focus({ preventScroll: true })); }
  function collapse(restore: boolean) { setOpen(false); if (restore) toggle.current?.focus({ preventScroll: true }); }
  return <div ref={cell} className={styles.searchCell} data-open={expanded || undefined}>
    <motion.div className={styles.searchShell} style={{ width }} data-expanded={expanded || undefined}>
      <button ref={toggle} type="button" className={styles.searchToggle} data-search-toggle="" aria-label={label} aria-expanded={expanded} tabIndex={expanded ? -1 : 0} onClick={expand}><Icon icon={Search01Icon} size={iconSize.md} /></button>
      <input ref={input} type="search" role="searchbox" className={styles.searchInput} aria-label={label} placeholder={placeholder} value={value} tabIndex={expanded ? 0 : -1} inert={!expanded} autoComplete="off"
        onChange={event => onChange(event.target.value)}
        onBlur={event => { if (!value && !cell.current?.contains(event.relatedTarget as Node | null)) setOpen(false); }}
        onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (value) onChange(""); else collapse(true); } }} />
      <AnimatePresence initial={false}>
        {expanded && <motion.button key="x" type="button" className={styles.searchClear} aria-label={value ? `Clear ${label.toLowerCase()}` : "Close search"} initial={reduced ? false : { opacity: 0, scale: scale.enter }} animate={{ opacity: 1, scale: 1 }} exit={reduced ? { opacity: 0, transition: still } : { opacity: 0, scale: scale.exit, transition: { duration: motionTokens.duration.instant } }} transition={reduced ? still : motionTokens.spring.snappy}
          // Pressing it must not blur the input first, which would fold the field before the click lands.
          onMouseDown={event => event.preventDefault()}
          onBlur={event => { if (!value && !cell.current?.contains(event.relatedTarget as Node | null)) setOpen(false); }}
          onClick={event => { if (value) { onChange(""); input.current?.focus({ preventScroll: true }); } else collapse(event.detail === 0); }}><Icon icon={Cancel01Icon} size={iconSize.sm} /></motion.button>}
      </AnimatePresence>
    </motion.div>
  </div>;
}
