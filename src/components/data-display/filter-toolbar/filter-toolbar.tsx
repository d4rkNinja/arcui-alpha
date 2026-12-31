"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { delay, distance, iconSize, scale } from "../../../design-system/tokens/tokens";
import { Button } from "../../actions/button/button";
import { AnimatedCounter } from "../animated-counter/animated-counter";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent, PointerEvent as ReactPointerEvent, ReactNode, Ref } from "react";
import { flushSync } from "react-dom";
import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { AnimatePresence, animate, motion, useDragControls, useMotionValue, type MotionValue } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { morphFade, motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { Floating, MenuSurface, useFollowHeight, type EditFilter, type FilterMenuProps } from "./filter-menu";
import { FilterSheet } from "./filter-sheet";
import { filterOperators, operatorLabel, useMediaQuery } from "./filter-shared";
import type { FilterChip, FilterField } from "./filter-shared";
import styles from "./filter-toolbar.module.css";

export type { FilterChip, FilterField, FilterOption, FilterOperator, FilterDraft } from "./filter-shared";
export { filterOperators };
export { FilterMenu } from "./filter-menu";
export type { FilterMenuProps };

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
export interface FilterToolbarProps {
  filters: FilterChip[];
  onRemove: (id: string) => void;
  onClearAll?: () => void;
  /** Extra controls, placed before the search. */
  children?: ReactNode;
  label?: string;
  /** "plain" drops the border and padding, for a toolbar that already sits inside a card. */
  variant?: "surface" | "plain";
  /** Adds an Add filter trigger that opens a field, condition and value panel. Under 640px it becomes a Filters button and a bottom sheet. */
  addFilter?: { fields: FilterField[]; onAdd: (filter: FilterChip, field: FilterField) => void; label?: string; align?: "start" | "end" };
  /** Adds a search that grows from an icon. It stays open while it has text. */
  search?: FilterToolbarSearch;
  /** How many records match. Announced politely whenever it changes. */
  resultCount?: number;
  /** Chips shown before the rest gather under a "+N" button. Defaults to 4. */
  maxVisible?: number;
  /** Lets people rearrange chips by dragging them, or with Alt and the left or right arrow keys. Receives the new order. */
  onReorder?: (filters: FilterChip[]) => void;
  /** Control height for the toolbar and everything in it. Follows the page density when omitted. */
  density?: "compact" | "default" | "comfortable";
  /** Use the bottom sheet under 640px. Set false to keep the popover. Defaults to true. */
  sheet?: boolean;
}

const still = { duration: 0 };
/** A finger rests this long on a chip before it lifts, so a swipe across chips still scrolls the page. */
const LONG_PRESS = delay.tooltip * 1000;
/** A finger may drift this far, in px, while resting. */
const DRIFT = 8;

/** Keep changing values on the same baseline while their slot resizes. */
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

function describeChange(before: FilterChip[], after: FilterChip[]) {
  const text = (filter: FilterChip) => filter.value ? `${filter.label}: ${filter.value}` : filter.label;
  const removed = before.filter(old => !after.some(filter => filter.id === old.id));
  if (!after.length && removed.length > 1) return "All filters cleared";
  const added = after.filter(filter => !before.some(old => old.id === filter.id));
  const changed = after.filter(filter => before.some(old => old.id === filter.id && (old.value !== filter.value || old.operator !== filter.operator)));
  return [...added.map(filter => `Added ${text(filter)}`), ...changed.map(filter => `${filter.label} changed to ${filter.value ?? "any"}`), ...removed.map(filter => `Removed ${text(filter)}`)].join(". ");
}

/** The search icon that grows into an input. Width is one motion value, so a quick toggle reverses from where it is. */
function ToolbarSearch({ search, onOpenChange }: { search: FilterToolbarSearch; onOpenChange: (open: boolean) => void }) {
  const { value, onChange, label = "Search", placeholder = label, maxWidth = 13 } = search;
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
    const target = () => {
      if (!expanded) return rest() + 2;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      return Math.max(rest(), Math.min(maxWidth * rem, node.clientWidth));
    };
    const travel = () => animate(width as MotionValue<number>, target(), { ...motionTokens.spring.resize, onComplete: () => { if (!expanded) width.jump("auto"); } });
    if (first.current || reduced) { if (expanded) width.jump(target()); else width.jump("auto"); first.current = false; }
    else {
      if (width.get() === "auto") width.jump(rest() + 2);
      travel();
    }
    if (!expanded || typeof ResizeObserver === "undefined") return;
    // The room can change while the field is still travelling (the hint beside it hides), so it retargets.
    const observer = new ResizeObserver(() => { if (width.isAnimating()) travel(); else width.jump(target()); });
    observer.observe(node);
    return () => observer.disconnect();
  }, [expanded, maxWidth, reduced, width]);
  function expand() { setOpen(true); window.requestAnimationFrame(() => input.current?.focus({ preventScroll: true })); }
  function collapse(restore: boolean) { setOpen(false); if (restore) toggle.current?.focus({ preventScroll: true }); }
  return <div ref={cell} className={styles.searchCell} data-open={expanded || undefined}>
    <motion.div className={styles.search2} style={{ width }} data-expanded={expanded || undefined}>
      <button ref={toggle} type="button" className={styles.searchToggle} data-search-toggle="" aria-label={label} aria-expanded={expanded} tabIndex={expanded ? -1 : 0} onClick={expand}><Icon icon={Search01Icon} size={iconSize.md} /></button>
      <input ref={input} type="search" role="searchbox" className={styles.searchInput} aria-label={label} placeholder={placeholder} value={value} tabIndex={expanded ? 0 : -1} inert={!expanded} autoComplete="off"
        onChange={event => onChange(event.target.value)}
        onBlur={() => { if (!value) setOpen(false); }}
        onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (value) onChange(""); else collapse(true); } }} />
      <AnimatePresence initial={false}>
        {value ? <motion.button key="x" type="button" className={styles.searchClear} aria-label={`Clear ${label.toLowerCase()}`} initial={reduced ? false : { opacity: 0, scale: scale.enter }} animate={{ opacity: 1, scale: 1 }} exit={reduced ? { opacity: 0, transition: still } : { opacity: 0, scale: scale.exit, transition: { duration: motionTokens.duration.instant } }} transition={reduced ? still : motionTokens.spring.snappy}
          onClick={() => { onChange(""); input.current?.focus({ preventScroll: true }); }}><Icon icon={Cancel01Icon} size={iconSize.sm} /></motion.button> : null}
      </AnimatePresence>
    </motion.div>
  </div>;
}

const chipParts = (filter: FilterChip, field: FilterField | undefined) => {
  const operator = operatorLabel(field, filter.operator);
  return { operator, text: [filter.label, operator, filter.value].filter(Boolean).join(" ") };
};

/** The "+N" button and the list of chips that did not fit. */
function OverflowMenu({ hidden, fields, onEdit, onRemove }: { hidden: FilterChip[]; fields: FilterField[]; onEdit: EditFilter; onRemove: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => { if (!hidden.length) setOpen(false); }, [hidden.length]);
  useEffect(() => {
    if (!open) return;
    const down = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [open]);
  return <span ref={root} className={styles.more} onBlur={event => { const next = event.relatedTarget as Node | null; if (open && next && !root.current?.contains(next)) setOpen(false); }}>
    <Button ref={trigger} variant="ghost" size="sm" type="button" className={styles.moreTrigger} data-more="" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`${hidden.length} more ${hidden.length === 1 ? "filter" : "filters"}`}
      onClick={() => setOpen(value => !value)}><span className={styles.inline}>+<AnimatedCounter value={hidden.length} size="sm" /></span></Button>
    <AnimatePresence>
      {open && <Floating key="more" id={id} role="dialog" aria-label="More filters" rootRef={root} anchor={() => trigger.current} align="start"
        onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus({ preventScroll: true, focusVisible: true } as FocusOptions); } }}>
        <ul className={styles.moreList}>
          <AnimatePresence initial={false}>
            {hidden.map(filter => {
              const field = fields.find(entry => entry.id === filter.id), { text } = chipParts(filter, field);
              return <motion.li key={filter.id} className={styles.moreRow} exit={{ opacity: 0, height: 0 }} transition={motionTokens.spring.collapse}>
                <button type="button" className={styles.moreEdit} disabled={!field} aria-label={`Edit ${text}`} title={text} onClick={event => { if (field && trigger.current) { setOpen(false); onEdit(field, trigger.current, event.detail === 0); } }}>{text}</button>
                <button type="button" className={styles.moreRemove} aria-label={`Remove ${filter.label}${filter.value ? `: ${filter.value}` : ""}`} onClick={() => onRemove(filter.id)}><Icon icon={Cancel01Icon} size={iconSize.sm} /></button>
              </motion.li>;
            })}
          </AnimatePresence>
        </ul>
      </Floating>}
    </AnimatePresence>
  </span>;
}

interface ChipProps {
  ref?: Ref<HTMLSpanElement>;
  filter: FilterChip;
  field: FilterField | undefined;
  /** Place in the clear-all sweep. */
  order: number;
  sweeping: boolean;
  editing: boolean;
  reorderable: boolean;
  dragged: boolean;
  hintId: string;
  onEdit: (button: HTMLElement, keyboard: boolean) => void;
  onRemove: (event: MouseEvent<HTMLButtonElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onDragStart: () => void;
  onDrag: (x: number, y: number) => void;
  onDragEnd: () => void;
}

/** One applied filter. The label edits it, the cross removes it, and the whole chip can be picked up and moved. */
function Chip({ ref, filter, field, order, sweeping, editing, reorderable, dragged, hintId, onEdit, onRemove, onKeyDown, onDragStart, onDrag, onDragEnd }: ChipProps) {
  const reduced = useReducedMotion() ?? false;
  const controls = useDragControls();
  const moved = useRef(false);
  const [lifted, setLifted] = useState(false);
  const release = useRef<(() => void) | null>(null);
  useEffect(() => () => release.current?.(), []);
  const { operator, text } = chipParts(filter, field);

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

  const body = <>
    {field?.icon ? <span className={styles.chipIcon} aria-hidden="true">{field.icon}</span> : null}
    <span className={styles.chipField}>{filter.label}</span>{" "}
    {operator ? <><span className={styles.operator}>{operator}</span>{" "}</> : null}
    {filter.value ? <span className={styles.value}><MorphText text={filter.value} /></span> : null}
  </>;

  return <motion.span ref={ref} className={styles.chip} data-chip={filter.id} data-editing={editing || undefined} data-dragging={dragged || lifted || undefined} data-reorder={reorderable || undefined}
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
    // A drag ends with a click on the same element; it must not open the editor.
    onClickCapture={event => { if (moved.current && event.detail > 0) { event.preventDefault(); event.stopPropagation(); } }}>
    {field ? <button type="button" className={styles.chipLabel} data-chip-edit={filter.id} aria-haspopup="dialog" aria-expanded={editing} title={text}
      aria-label={`Edit ${filter.label}${operator ? ` ${operator}` : ""}: ${filter.value ?? ""}`} aria-describedby={reorderable ? hintId : undefined} onKeyDown={onKeyDown}
      onClick={event => onEdit(event.currentTarget, event.detail === 0)}>{body}</button>
      : <span className={styles.chipLabel} title={text}>{body}</span>}
    <button type="button" className={styles.chipRemove} data-chip-remove={filter.id} aria-label={`Remove ${filter.label}${filter.value ? `: ${filter.value}` : ""}`} aria-describedby={reorderable ? hintId : undefined}
      onKeyDown={onKeyDown} onClick={onRemove}>
      <Icon icon={Cancel01Icon} size={iconSize.sm} />
    </button>
  </motion.span>;
}

type PendingFocus = { index: number } | { id: string; kind: "edit" | "remove" };

export function FilterToolbar({ filters, onRemove, onClearAll, children, label = "Active filters", addFilter, variant = "surface", search, resultCount, maxVisible = 4, onReorder, density, sheet = true }: FilterToolbarProps) {
  const reduced = useReducedMotion() ?? false;
  const root = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), tray = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const edit = useRef<EditFilter | null>(null);
  const pendingFocus = useRef<PendingFocus | null>(null);
  const hintId = useId();
  const [sweeping, setSweeping] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [sheetState, setSheetState] = useState<{ open: boolean; field?: string }>({ open: false });
  /** Ids in their order while a chip is being dragged. */
  const [drag, setDrag] = useState<{ id: string; order: string[] } | null>(null);
  const dragRef = useRef(drag);
  const compact = useMediaQuery("(max-width: 639px)");
  const useSheet = compact && sheet && !!addFilter;
  const [seen, setSeen] = useState(filters);
  const [message, setMessage] = useState("");
  if (seen !== filters) { setSeen(filters); const next = describeChange(seen, filters); if (next) setMessage(next); }

  const hasBar = !!(addFilter || search || children);
  const height = useFollowHeight(inner, reduced);
  // The tray clips only while its height is moving, so menus and a lifted chip are free the rest of the time.
  useEffect(() => {
    const node = tray.current;
    if (!node) return;
    const clip = () => { node.style.overflow = "clip"; };
    const free = () => { node.style.overflow = ""; };
    const stop = [height.on("animationStart", clip), height.on("animationComplete", free), height.on("animationCancel", free)];
    return () => stop.forEach(off => off());
  }, [height]);

  // A removed chip hands focus to its neighbor, or to the add trigger once the list is empty.
  // A chip moved with the keyboard keeps focus where it lands.
  useLayoutEffect(() => {
    const pending = pendingFocus.current, node = root.current;
    if (!pending || !node) return;
    pendingFocus.current = null;
    let target: HTMLElement | null = null;
    if ("id" in pending) target = node.querySelector<HTMLElement>(`[data-chip-${pending.kind}="${CSS.escape(pending.id)}"]`) ?? node.querySelector<HTMLElement>("[data-more]");
    else {
      const next = filters[Math.min(pending.index, filters.length - 1)];
      target = next && pending.index >= 0 ? node.querySelector<HTMLElement>(`[data-chip-remove="${CSS.escape(next.id)}"]`) ?? node.querySelector<HTMLElement>("[data-more]") : node.querySelector<HTMLElement>("[data-filter-trigger]");
    }
    target?.focus({ preventScroll: true });
  }, [filters]);

  const fields = addFilter?.fields ?? [];
  const ordered = drag ? [...drag.order.flatMap(id => filters.filter(filter => filter.id === id)), ...filters.filter(filter => !drag.order.includes(filter.id))] : filters;
  const limit = Math.max(1, maxVisible);
  const shown = ordered.length > limit ? ordered.slice(0, limit - 1) : ordered, hidden = ordered.slice(shown.length);
  const reorderable = !!onReorder && filters.length > 1;

  const onEdit: EditFilter = (field, button, keyboard) => { if (useSheet) setSheetState({ open: true, field: field.id }); else edit.current?.(field, button, keyboard); };

  function remove(index: number, id: string, fromControl: boolean) {
    if (fromControl) pendingFocus.current = { index };
    onRemove(id);
  }
  /** Moves a chip one step and says where it went. */
  function shift(id: string, step: number, kind: "edit" | "remove") {
    const from = filters.findIndex(filter => filter.id === id), to = Math.max(0, Math.min(filters.length - 1, from + step));
    if (from < 0 || from === to || !onReorder) return;
    const next = [...filters];
    const [moving] = next.splice(from, 1);
    next.splice(to, 0, moving!);
    pendingFocus.current = { id, kind };
    onReorder(next);
    setMessage(`${moving!.label} moved to position ${to + 1} of ${next.length}`);
  }
  function chipKey(event: KeyboardEvent<HTMLButtonElement>, filter: FilterChip, index: number) {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const horizontal = event.key === "ArrowRight" ? (rtl ? -1 : 1) : event.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
    if (event.altKey && horizontal && onReorder) {
      event.preventDefault();
      shift(filter.id, horizontal, event.currentTarget.hasAttribute("data-chip-remove") ? "remove" : "edit");
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); remove(index, filter.id, true); }
  }
  function roving(event: KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    const target = event.target as HTMLElement;
    if (!keys.includes(event.key) || event.defaultPrevented || event.altKey || target instanceof HTMLInputElement || !target.closest("[data-chip-edit], [data-chip-remove]")) return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-chip-edit], [data-chip-remove]"));
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl", index = items.indexOf(target);
    const step = event.key === "ArrowRight" ? (rtl ? -1 : 1) : event.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
    const next = event.key === "Home" ? items[0] : event.key === "End" ? items.at(-1) : items[Math.min(items.length - 1, Math.max(0, index + step))];
    event.preventDefault();
    next?.focus({ preventScroll: false });
  }

  const startDrag = (id: string) => { const next = { id, order: filters.map(filter => filter.id) }; dragRef.current = next; setDrag(next); };
  /** Swaps in the dragged chip once the pointer passes the middle of another. Layout offsets ignore chips still in motion. */
  function moveDrag(x: number, y: number) {
    const state = dragRef.current, host = list.current;
    if (!state || !host) return;
    const box = host.getBoundingClientRect(), px = x - box.left, py = y - box.top;
    const chips = Array.from(host.querySelectorAll<HTMLElement>("[data-chip]"));
    const self = chips.find(chip => chip.dataset.chip === state.id);
    const over = chips.find(chip => chip !== self && px >= chip.offsetLeft && px <= chip.offsetLeft + chip.offsetWidth && py >= chip.offsetTop && py <= chip.offsetTop + chip.offsetHeight);
    if (!self || !over) return;
    const from = state.order.indexOf(state.id), to = state.order.indexOf(over.dataset.chip!);
    if (to < 0 || from === to) return;
    const middle = over.offsetLeft + over.offsetWidth / 2, sameRow = Math.abs(over.offsetTop - self.offsetTop) < over.offsetHeight / 2;
    const rtl = getComputedStyle(host).direction === "rtl";
    if (sameRow && ((from < to) !== rtl ? px < middle : px > middle)) return;
    const order = [...state.order];
    order.splice(from, 1);
    order.splice(to, 0, state.id);
    dragRef.current = { id: state.id, order };
    setDrag(dragRef.current);
  }
  function endDrag() {
    const state = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!state) return;
    const next = state.order.flatMap(id => filters.filter(filter => filter.id === id));
    if (next.every((filter, index) => filter.id === filters[index]?.id)) return;
    onReorder?.(next);
    const at = next.findIndex(filter => filter.id === state.id);
    setMessage(`${next[at]!.label} moved to position ${at + 1} of ${next.length}`);
  }

  function clearAll() {
    pendingFocus.current = { index: -1 };
    flushSync(() => setSweeping(true));
    onClearAll?.();
    // If nothing was cleared, do not leave the sweep armed for the next single removal.
    window.setTimeout(() => setSweeping(false), motionTokens.duration.slow * 2000);
  }

  const live = [message, resultCount !== undefined ? `${resultCount} ${resultCount === 1 ? "result" : "results"}` : ""].filter(Boolean).join(". ");

  const empty = <AnimatePresence initial={false}>
    {filters.length ? null : <motion.span key="empty" className={hasBar ? styles.hint : styles.empty} {...morphFade(reduced)}>No filters applied</motion.span>}
  </AnimatePresence>;

  // On a phone Clear all takes the place of the empty hint beside the trigger, so it never wraps onto a line of its own.
  const clearInBar = compact && hasBar;
  // Without a filter trigger to carry it, the count sits inside Clear all.
  const clearButton = <Button variant="ghost" size="sm" className={styles.clear} type="button" onClick={clearAll}>Clear all{addFilter ? null : <span className={styles.count} aria-hidden="true"><span className={styles.inline}><AnimatedCounter value={filters.length} size="sm" /></span></span>}</Button>;

  return <div ref={root} className={styles.toolbar} data-toolbar="" data-variant={variant} data-bar={hasBar || undefined} data-compact={compact || undefined} data-searching={searching || undefined} data-density={density} role="group" aria-label={label}>
    {hasBar && <div className={styles.bar}>
      <div className={styles.lead}>
        {addFilter ? (useSheet
          ? <FilterSheet fields={addFilter.fields} active={filters} onSelect={addFilter.onAdd} onRemove={onRemove} label="Filters" condensed={searching} open={sheetState.open} focusField={sheetState.field} onOpenChange={open => setSheetState(open ? { open } : { open: false })} />
          : <MenuSurface editRef={edit} fields={addFilter.fields} onSelect={addFilter.onAdd} onReset={onRemove} active={filters} label={addFilter.label} align={addFilter.align ?? "start"} count={filters.length} onEditingChange={setEditing} />) : null}
        <div className={styles.hintSlot}>
          {empty}
          <AnimatePresence initial={false} mode="popLayout">
            {clearInBar && filters.length ? <motion.span key="clear" className={styles.clearSlot} {...morphFade(reduced)}>{clearButton}</motion.span> : null}
          </AnimatePresence>
        </div>
      </div>
      <div className={styles.tail}>
        {children}
        {search ? <ToolbarSearch search={search} onOpenChange={setSearching} /> : null}
      </div>
    </div>}
    <motion.div ref={tray} className={styles.tray} style={{ height }}>
      <div ref={inner} className={styles.trayInner}>
        <div ref={list} className={styles.chips} onKeyDown={roving}>
          <AnimatePresence initial={false} mode={sweeping ? "sync" : "popLayout"} onExitComplete={() => setSweeping(false)}>
            {shown.map((filter, index) => {
              const field = fields.find(entry => entry.id === filter.id);
              return <Chip key={filter.id} filter={filter} field={field} order={index} sweeping={sweeping} editing={editing === filter.id} reorderable={reorderable} dragged={drag?.id === filter.id} hintId={hintId}
                onEdit={(button, keyboard) => { if (field) onEdit(field, button, keyboard); }}
                onRemove={event => remove(index, filter.id, document.activeElement === event.currentTarget)}
                onKeyDown={event => chipKey(event, filter, index)}
                onDragStart={() => startDrag(filter.id)} onDrag={moveDrag} onDragEnd={endDrag} />;
            })}
            {hidden.length ? <motion.span key="more" className={styles.moreSlot} layout={reduced ? false : "position"} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: reduced ? still : { duration: motionTokens.duration.exit } }} transition={reduced ? still : { layout: motionTokens.spring.resize }}>
              <OverflowMenu hidden={hidden} fields={fields} onEdit={onEdit} onRemove={onRemove} />
            </motion.span> : null}
            {filters.length && !clearInBar ? <motion.span key="end" className={styles.end} data-slot="clear" layout={reduced ? false : "position"} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: reduced ? still : { duration: motionTokens.duration.exit } }} transition={reduced ? still : { layout: motionTokens.spring.resize }}>
              {clearButton}
            </motion.span> : null}
          </AnimatePresence>
          {!hasBar && empty}
        </div>
      </div>
    </motion.div>
    {reorderable && <span id={hintId} className={styles.srOnly}>Drag, or press Alt and an arrow key, to reorder.</span>}
    <span className={styles.srOnly} role="status">{live}</span>
  </div>;
}

export default FilterToolbar;
