"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent, PointerEvent as ReactPointerEvent, ReactNode, Ref } from "react";
import { AnimatePresence, animate, motion, useDragControls, useMotionValue, type MotionValue } from "motion/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { delay, distance, iconSize, scale } from "../../../design-system/tokens/tokens";
import { Icon } from "../../../utilities/arc/icons";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { morphFade, motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import type { EditTarget } from "./filter-menu";
import { fromIso, operatorLabel } from "./filter-shared";
import type { FilterChip, FilterField } from "./filter-shared";
import styles from "./filter-toolbar.module.css";

const still = { duration: 0 };
/** A finger rests this long on a chip before it lifts, so a swipe across chips still scrolls the page. */
const LONG_PRESS = delay.tooltip * 1000;
/** A finger may drift this far, in px, while resting. */
const DRIFT = 8;

/** Keeps a changing value on the same baseline while its slot resizes. */
function MorphText({ text }: { text: string }) {
  const reduced = useReducedMotion() ?? false;
  const measure = useRef<HTMLSpanElement>(null);
  const width = useMotionValue<number | "auto">("auto");
  useLayoutEffect(() => {
    const node = measure.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    let last: string | null = null;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const next = Math.ceil(entry.borderBoxSize?.[0]?.inlineSize ?? node.offsetWidth), changed = last !== null && last !== node.textContent;
      last = node.textContent;
      if (changed && !reduced) animate(width as MotionValue<number>, next, motionTokens.spring.resize); else width.jump(next);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [reduced, width]);
  return <motion.span className={styles.morphText} style={{ width }}>
    <span ref={measure} className={styles.measure} aria-hidden="true">{text}</span>
    <AnimatePresence mode="popLayout" initial={false}><motion.span key={text} className={styles.morphValue} {...morphFade(reduced)}>{text}</motion.span></AnimatePresence>
  </motion.span>;
}

export const chipParts = (filter: FilterChip, field: FilterField | undefined) => {
  const operator = operatorLabel(field, filter.operator);
  return { operator, text: [filter.label, operator, filter.value].filter(Boolean).join(" ") };
};

const shortDay = (day: string) => fromIso(day).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** Keeps a chip short: a range inside one year drops the year, and three or more choices show two and how many more.
 *  The accessible name and tooltip keep the full value. */
const shortValue = (filter: FilterChip) => {
  if (filter.date && filter.dateEnd && filter.date.slice(0, 4) === filter.dateEnd.slice(0, 4)) return `${shortDay(filter.date)} to ${filter.date.slice(0, 7) === filter.dateEnd.slice(0, 7) ? Number(filter.dateEnd.slice(8)) : shortDay(filter.dateEnd)}`;
  const parts = filter.values && filter.values.length > 2 ? filter.value?.split(", ") : undefined;
  return parts && parts.length === filter.values!.length ? `${parts.slice(0, 2).join(", ")} +${parts.length - 2}` : filter.value ?? "";
};

export interface ChipProps {
  ref?: Ref<HTMLSpanElement>;
  filter: FilterChip;
  field: FilterField | undefined;
  /** Place in the clear-all sweep. */
  order: number;
  sweeping: boolean;
  /** The segment whose panel is open. */
  editing: EditTarget | null;
  reorderable: boolean;
  dragged: boolean;
  hintId: string;
  onEdit: (button: HTMLElement, keyboard: boolean, target: EditTarget) => void;
  onRemove: (event: MouseEvent<HTMLButtonElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onDragStart: () => void;
  onDrag: (x: number, y: number) => void;
  onDragEnd: () => void;
}

/** One applied filter, read left to right: field, condition, value, remove. The condition and the value each open
 *  their own editor, and the whole chip can be picked up and moved. */
export function Chip({ ref, filter, field, order, sweeping, editing, reorderable, dragged, hintId, onEdit, onRemove, onKeyDown, onDragStart, onDrag, onDragEnd }: ChipProps) {
  const reduced = useReducedMotion() ?? false;
  const controls = useDragControls();
  const moved = useRef(false);
  const [lifted, setLifted] = useState(false);
  const release = useRef<(() => void) | null>(null);
  useEffect(() => () => release.current?.(), []);
  const { operator, text } = chipParts(filter, field);
  const removeName = `Remove ${filter.label}${filter.value ? `: ${filter.value}` : ""}`;
  const describedBy = reorderable ? hintId : undefined;

  function pointerDown(event: ReactPointerEvent<HTMLSpanElement>) {
    moved.current = false;
    if (!reorderable || event.button !== 0 || (event.target as HTMLElement).closest("[data-chip-remove]")) return;
    if (event.pointerType !== "touch") { controls.start(event); return; }
    // Touch: rest to lift. Until then the page scrolls as usual.
    release.current?.();
    const native = event.nativeEvent, x = event.clientX, y = event.clientY;
    let held = false;
    const scroll = (next: TouchEvent) => { if (held && next.cancelable) next.preventDefault(); };
    const move = (next: PointerEvent) => { if (!held && Math.hypot(next.clientX - x, next.clientY - y) > DRIFT) done(); };
    const timer = window.setTimeout(() => { held = true; moved.current = true; setLifted(true); controls.start(native); }, LONG_PRESS);
    function done() {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", done);
      window.removeEventListener("pointercancel", done);
      window.removeEventListener("touchmove", scroll);
      setLifted(false);
      release.current = null;
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", done);
    window.addEventListener("pointercancel", done);
    window.addEventListener("touchmove", scroll, { passive: false });
    release.current = done;
  }

  const name = <>
    {field?.icon ? <span className={styles.chipIcon} aria-hidden="true">{field.icon}</span> : null}
    <span className={styles.chipName}>{filter.label}</span>
  </>;
  const value: ReactNode = filter.value ? <MorphText text={shortValue(filter)} /> : null;
  const editName = `Edit ${filter.label}${operator ? ` ${operator}` : ""}: ${filter.value ?? ""}`;
  // A field with nothing to show beside its name is edited from the name itself.
  const nameEdits = !!field && !filter.value;

  return <motion.span ref={ref} className={styles.chip} role="group" aria-label={text} data-chip={filter.id} data-editing={editing ?? undefined} data-dragging={dragged || lifted || undefined} data-reorder={reorderable || undefined}
    layout={reduced && !reorderable ? false : "position"}
    initial={reduced ? false : { opacity: 0, scale: scale.enter, y: -distance.md }}
    animate={{ opacity: 1, scale: lifted ? scale.drag : 1, y: 0 }}
    exit={reduced ? { opacity: 0, transition: still } : { opacity: 0, scale: scale.press, y: distance.sm, transition: { duration: motionTokens.duration.exit, delay: sweeping ? Math.min(order, 8) * motionTokens.stagger.item : 0 } }}
    transition={reduced ? still : { ...motionTokens.spring.snappy, layout: motionTokens.spring.resize }}
    drag={reorderable} dragListener={false} dragControls={controls} dragSnapToOrigin dragMomentum={false}
    // The floating shadow comes from CSS on data-dragging, so nothing is left behind after the drop.
    whileDrag={{ scale: scale.drag }}
    onDragStart={() => { moved.current = true; onDragStart(); }}
    onDrag={event => { const pointer = event as PointerEvent; onDrag(pointer.clientX, pointer.clientY); }}
    onDragEnd={() => { onDragEnd(); window.setTimeout(() => { moved.current = false; }, 0); }}
    onPointerDown={pointerDown}
    // A drag ends with a click on the same element; it must not open an editor.
    onClickCapture={event => { if (moved.current && event.detail > 0) { event.preventDefault(); event.stopPropagation(); } }}>
    {nameEdits
      ? <button type="button" className={styles.chipField} data-chip-edit={filter.id} aria-haspopup="dialog" aria-expanded={editing === "value"} aria-label={editName} aria-describedby={describedBy} onKeyDown={onKeyDown} onClick={event => onEdit(event.currentTarget, event.detail === 0, "value")}>{name}</button>
      : <span className={styles.chipField}>{name}</span>}
    {operator ? (field
      ? <button type="button" className={styles.chipCondition} data-chip-condition={filter.id} aria-haspopup="dialog" aria-expanded={editing === "condition"} aria-label={`Condition for ${filter.label}: ${operator}`} title={operator} aria-describedby={describedBy} onKeyDown={onKeyDown} onClick={event => onEdit(event.currentTarget, event.detail === 0, "condition")}>{operator}</button>
      : <span className={styles.chipCondition}>{operator}</span>) : null}
    {value ? (field
      ? <button type="button" className={styles.chipValue} data-chip-edit={filter.id} aria-haspopup="dialog" aria-expanded={editing === "value"} title={text} aria-label={editName} aria-describedby={describedBy} onKeyDown={onKeyDown} onClick={event => onEdit(event.currentTarget, event.detail === 0, "value")}>{value}</button>
      : <span className={styles.chipValue} title={text}>{value}</span>) : null}
    <button type="button" className={styles.chipRemove} data-chip-remove={filter.id} aria-label={removeName} aria-describedby={describedBy}
      onKeyDown={onKeyDown} onClick={onRemove}>
      <Icon icon={Cancel01Icon} size={iconSize.sm} />
    </button>
  </motion.span>;
}
