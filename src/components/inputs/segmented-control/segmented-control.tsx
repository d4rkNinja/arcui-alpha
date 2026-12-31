"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Transition } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { ElasticIndicator } from "../../../design-system/motion/indicator";
import styles from "./segmented-control.module.css";

export interface Segment { value: string; label: string; /** Optional content after the label, such as a badge. */ accessory?: ReactNode; /** Optional glyph before the label. */ icon?: ReactNode; /** This option cannot be chosen; arrow keys step over it. */ disabled?: boolean; }
export interface SegmentedControlProps {
  options: Segment[];
  value: string;
  onValueChange: (value: string) => void;
  label?: string;
  /** Called when the pointer or focus reaches an option, before it is chosen. Use it to start loading what that option shows. */
  onOptionIntent?: (value: string) => void;
  /** Stretch to the container's width and share it equally between the segments, like an iOS segmented control on a phone. */
  fullWidth?: boolean;
  className?: string;
  /** Keep the current choice visible but stop it changing. */
  disabled?: boolean;
  /** Pass { duration: 0 } to move the indicator without travel. */
  indicatorTransition?: Transition;
  /** `lg` is a taller control with roomier segments, for a view switch that leads a page. Defaults to "md". */
  size?: "md" | "lg";
  /** What happens when the segments are wider than the container. "compact" tightens padding, then type, and wraps onto a second row if that is not enough, so every option stays in view. "scroll" keeps one row and scrolls. Defaults to "compact". */
  overflow?: "compact" | "scroll";
}

export default function SegmentedControl({ options, value, onValueChange, label, onOptionIntent, fullWidth, className, indicatorTransition, size = "md", overflow = "compact", disabled = false }: SegmentedControlProps) {
  const id = useId();
  const reduced = useReducedMotion();
  const [keyboard, setKeyboard] = useState(false);
  const track = useRef<HTMLDivElement>(null);

  const labels = options.map(option => option.label).join("|");

  // When the options are wider than the container, the track scrolls inside itself. Edges fade only on the side with more to see.
  useLayoutEffect(() => {
    const node = track.current;
    if (!node) return;
    const frame = node.parentElement;
    // Tighten one step at a time until the segments fit. Each pass starts from the full size, so a wider container gives it back.
    const wrapped = () => {
      const buttons = node.querySelectorAll<HTMLElement>("button");
      return buttons.length > 1 && buttons[buttons.length - 1]!.offsetTop > buttons[0]!.offsetTop + 1;
    };
    const fit = () => {
      if (!frame) return;
      frame.removeAttribute("data-tight");
      frame.removeAttribute("data-wrapped");
      if (overflow !== "compact") return;
      for (let step = 1; step <= 2 && (wrapped() || node.scrollWidth > node.clientWidth); step++) frame.setAttribute("data-tight", String(step));
      // Still two rows: give the labels their size back and let each row share the width.
      if (wrapped()) { frame.removeAttribute("data-tight"); frame.setAttribute("data-wrapped", ""); }
    };
    const edges = () => {
      const rest = node.scrollWidth - node.clientWidth - node.scrollLeft;
      node.toggleAttribute("data-fade-start", node.scrollLeft > 1);
      node.toggleAttribute("data-fade-end", rest > 1);
    };
    const refit = () => { fit(); edges(); };
    refit();
    node.addEventListener("scroll", edges, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(refit);
    observer?.observe(node);
    // A control that has already tightened does not change size when its surroundings widen, so watch those too.
    if (frame?.parentElement) observer?.observe(frame.parentElement);
    return () => { node.removeEventListener("scroll", edges); observer?.disconnect(); };
  }, [labels, overflow, size]);

  // The selected option is always scrolled fully into view, with a little room so it clears the fade.
  const first = useRef(true);
  useEffect(() => {
    const node = track.current;
    const button = node?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!node || !button || node.scrollWidth <= node.clientWidth) { first.current = false; return; }
    const room = 20, start = button.offsetLeft - room, end = button.offsetLeft + button.offsetWidth + room - node.clientWidth;
    const left = node.scrollLeft > start ? start : node.scrollLeft < end ? end : node.scrollLeft;
    if (left !== node.scrollLeft) node.scrollTo({ left: Math.max(0, left), behavior: first.current || reduced || keyboard ? "auto" : "smooth" });
    first.current = false;
  }, [value, reduced, keyboard]);

  // Arrow keys, Home and End move the selection like a tab list; only the selected option is a tab stop.
  const selectedIndex = Math.max(0, options.findIndex(option => option.value === value));
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const enabled = options.filter(option => !option.disabled);
    const at = enabled.findIndex(option => option.value === options[selectedIndex]?.value);
    const last = enabled.length - 1;
    const target = event.key === "ArrowRight" || event.key === "ArrowDown" ? (at === last ? 0 : at + 1)
      : event.key === "ArrowLeft" || event.key === "ArrowUp" ? (at <= 0 ? last : at - 1)
        : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    const next = enabled[target];
    if (!next) return;
    event.preventDefault();
    setKeyboard(true);
    onValueChange(next.value);
    track.current?.querySelector<HTMLElement>(`[data-value="${CSS.escape(next.value)}"]`)?.focus({ preventScroll: true });
  };

  return <div className={`${styles.root} ${className ?? ""}`} role="group" aria-label={label} data-full-width={fullWidth || undefined} data-size={size} data-overflow={overflow} data-disabled={disabled || undefined}>
    <div ref={track} className={styles.track}>
      <ElasticIndicator selector={'[aria-pressed="true"]'} instant={reduced || keyboard || indicatorTransition?.duration === 0} className={styles.selection} />
      {options.map((option, index) => <button key={option.value} id={`${id}-${option.value}`} className={styles.button} type="button" data-value={option.value} aria-pressed={value === option.value} disabled={disabled || option.disabled} tabIndex={index === selectedIndex ? 0 : -1} onClick={event => { setKeyboard(event.detail === 0); onValueChange(option.value); }} onKeyDown={onKeyDown} onPointerEnter={onOptionIntent ? () => onOptionIntent(option.value) : undefined} onFocus={onOptionIntent ? () => onOptionIntent(option.value) : undefined}>
        <span className={styles.label}>{option.icon && <span className={styles.icon} aria-hidden="true">{option.icon}</span>}{option.label}{option.accessory}</span>
      </button>)}
    </div>
  </div>;
}
