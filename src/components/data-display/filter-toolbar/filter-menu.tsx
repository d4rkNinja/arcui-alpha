"use client";

import { Calendar } from "../../inputs/calendar/calendar";
import { SearchField } from "../../inputs/search-field/search-field";
import { ScrollArea } from "../../disclosure/scroll-area/scroll-area";
import { ElasticIndicator, GlideHighlight } from "../../../design-system/motion/indicator";
import { distance, scale } from "../../../design-system/tokens/tokens";
import { Button } from "../../actions/button/button";
import { AnimatedCounter } from "../animated-counter/animated-counter";
import { useCallback, useEffect, useImperativeHandle, useId, useLayoutEffect, useRef, useState } from "react";
import type { FocusEvent, KeyboardEvent, MouseEvent, ReactNode, RefObject } from "react";
import { ArrowLeft01Icon, ArrowRight01Icon, Add01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { AnimatePresence, animate, motion, useIsPresent, useMotionValue, type HTMLMotionProps, type MotionValue } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { chipFromDraft, draftFromChip, fromIso, isoDay, operatorLabel, optionText, useFieldOptions } from "./filter-shared";
import type { FilterChip, FilterDraft, FilterField, FilterOption } from "./filter-shared";
import styles from "./filter-toolbar.module.css";

export interface FilterMenuProps {
  fields: FilterField[];
  /** Receives a chip whose id is the field id, so a second pick for a field replaces the first. */
  onSelect: (filter: FilterChip, field: FilterField) => void;
  /** Applied filters. Each field shows its current value and the value step marks it. */
  active?: FilterChip[];
  label?: string;
  /** The trigger edge the panel lines up with. It flips or shifts when the viewport, or a clipping ancestor, has no room. */
  align?: "start" | "end";
}

export type EditFilter = (field: FilterField, button: HTMLElement, keyboard: boolean) => void;

/** The room the panel may use: the viewport, narrowed on each axis by any ancestor that clips that axis. */
export function roomFor(node: HTMLElement) {
  const room = { left: 0, top: 0, right: document.documentElement.clientWidth, bottom: window.innerHeight };
  for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (style.overflowX === "visible" && style.overflowY === "visible") continue;
    const box = parent.getBoundingClientRect();
    if (style.overflowX !== "visible") { room.left = Math.max(room.left, box.left); room.right = Math.min(room.right, box.right); }
    if (style.overflowY !== "visible") { room.top = Math.max(room.top, box.top); room.bottom = Math.min(room.bottom, box.bottom); }
  }
  return room;
}

/** Springs a wrapper to the height of its content; the first measure and reduced motion jump. */
export function useFollowHeight(content: RefObject<HTMLElement | null>, reduced: boolean) {
  const height = useMotionValue<number | "auto">("auto");
  useLayoutEffect(() => {
    const node = content.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    let known = false;
    const observer = new ResizeObserver(() => {
      const next = node.offsetHeight;
      if (!known || reduced) { known = true; height.jump(next); return; }
      animate(height as MotionValue<number>, next, motionTokens.spring.resize);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [content, height, reduced]);
  return height;
}

type Place = { left: number; top?: number; bottom?: number; maxHeight: number; maxWidth: number; origin: string; up: boolean };

/** An anchored panel that opens below (or above) its anchor, grows from the anchor point, and never covers it.
 *  Its parent must be `position: relative`; the panel is placed in px against that parent. */
export function Floating({ rootRef, anchor, align = "end", className, children, onKeyDown, panelRef, ...rest }: {
  rootRef: RefObject<HTMLElement | null>; anchor: () => HTMLElement | null; align?: "start" | "end"; className?: string; children: ReactNode;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void; panelRef?: RefObject<HTMLDivElement | null>; id?: string; role?: string; "aria-labelledby"?: string; "aria-label"?: string; "data-wide"?: string;
}) {
  const reduced = useReducedMotion() ?? false;
  const own = useRef<HTMLDivElement>(null), node = panelRef ?? own;
  const present = useIsPresent();
  const up = useRef<boolean | null>(null);
  const [place, setPlace] = useState<Place>({ left: 0, top: 0, maxHeight: 480, maxWidth: 640, origin: "0px 0px", up: false });
  const fit = useCallback(() => {
    const panel = node.current, root = rootRef.current, el = anchor();
    if (!panel || !root || !el) return;
    const room = roomFor(root), gutter = 12, gap = 6;
    const a = el.getBoundingClientRect(), r = root.getBoundingClientRect();
    const maxWidth = Math.max(0, room.right - room.left - gutter * 2);
    const w = Math.min(panel.offsetWidth, maxWidth), natural = panel.scrollHeight + 2;
    const below = room.bottom - a.bottom - gap - gutter, above = a.top - room.top - gap - gutter;
    if (up.current === null) up.current = below < Math.min(natural, 280) && above > below;
    const flip = up.current;
    const rtl = getComputedStyle(root).direction === "rtl";
    const edge = (align === "end") !== rtl ? a.right - w : a.left;
    const left = Math.min(Math.max(edge, room.left + gutter), Math.max(room.left + gutter, room.right - gutter - w));
    const next: Place = {
      left: Math.round(left - r.left), maxWidth, up: flip,
      top: flip ? undefined : Math.round(a.bottom + gap - r.top), bottom: flip ? Math.round(r.bottom - a.top + gap) : undefined,
      maxHeight: Math.max(160, Math.floor(flip ? above : below)),
      origin: `${Math.round(Math.min(Math.max(a.left + a.width / 2 - left, 0), w))}px ${flip ? "100%" : "0px"}`,
    };
    setPlace(previous => previous.left === next.left && previous.top === next.top && previous.bottom === next.bottom && previous.maxHeight === next.maxHeight && previous.maxWidth === next.maxWidth && previous.origin === next.origin ? previous : next);
  }, [align, anchor, node, rootRef]);
  useLayoutEffect(() => {
    fit();
    const panel = node.current;
    if (!present || !panel || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    observer.observe(panel);
    window.addEventListener("resize", fit);
    return () => { observer.disconnect(); window.removeEventListener("resize", fit); };
  }, [fit, node, present]);
  const shift = reduced ? 0 : place.up ? distance.sm : -distance.sm;
  return <motion.div ref={node} className={[styles.floating, className].filter(Boolean).join(" ")} data-y={place.up ? "up" : "down"} inert={!present}
    style={{ left: place.left, top: place.top, bottom: place.bottom, maxHeight: place.maxHeight, maxWidth: place.maxWidth, transformOrigin: place.origin }}
    initial={reduced ? { opacity: 0 } : { opacity: 0, scale: scale.enter, y: shift }} animate={{ opacity: 1, scale: 1, y: 0 }}
    exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: scale.exit, y: shift / 2, transition: { duration: motionTokens.duration.exit, ease: [...motionTokens.ease.exit] as [number, number, number, number] } }}
    transition={reduced ? { duration: 0 } : { ...motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.instant, ease: "linear" } }} tabIndex={-1} onKeyDown={onKeyDown} {...rest}>{children}</motion.div>;
}

/** A tick that draws itself when a choice is taken and undraws when it is dropped. */
export function DrawnTick({ on }: { on: boolean }) {
  return <span className={styles.check} data-on={on || undefined} aria-hidden="true">
    <svg viewBox="0 0 16 16" focusable="false"><path d="M3.5 8.5 6.5 11.5 12.5 5" pathLength={1} /></svg>
  </span>;
}

/** The number of applied filters, inside the trigger. It opens its own width, so the button grows instead of jumping. */
export function CountBadge({ count }: { count: number }) {
  const reduced = useReducedMotion() ?? false;
  return <AnimatePresence initial={false}>
    {count > 0 && <motion.span key="count" className={styles.badgeSlot} initial={reduced ? false : { width: 0, opacity: 0 }} animate={{ width: "auto", opacity: 1 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { width: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : motionTokens.spring.resize}>
      <span className={styles.badge}><span className={styles.inline}><AnimatedCounter value={count} size="sm" /></span><span className={styles.srOnly}> active</span></span>
    </motion.span>}
  </AnimatePresence>;
}

export type Row = { key: string; label: string; icon?: ReactNode; meta?: ReactNode; checked?: boolean; drill?: boolean };

/** A roving list with one highlight that glides under the pointer and jumps with the keyboard. */
export function MenuList({ rows, labelledBy, onChoose, onBack, radio, multi }: { rows: Row[]; labelledBy: string; onChoose: (row: Row, keyboard: boolean) => void; onBack?: (keyboard: boolean) => void; radio?: boolean; multi?: boolean }) {
  const present = useIsPresent();
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [current, setCurrent] = useState(() => Math.max(0, rows.findIndex(row => row.checked)));
  const items = () => Array.from(list.current?.querySelectorAll<HTMLElement>("[data-row]") ?? []);
  const move = (item: HTMLElement | undefined) => {
    const node = list.current;
    if (!item || !node) return;
    item.focus({ preventScroll: true });
    if (item.offsetTop < node.scrollTop) node.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > node.scrollTop + node.clientHeight) node.scrollTop = item.offsetTop + item.offsetHeight - node.clientHeight;
  };
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const all = items(), index = all.indexOf(document.activeElement as HTMLElement);
    const go = (next: number) => { event.preventDefault(); move(all[next]); };
    const rtl = list.current ? getComputedStyle(list.current).direction === "rtl" : false;
    const forward = rtl ? "ArrowLeft" : "ArrowRight", backward = rtl ? "ArrowRight" : "ArrowLeft";
    if (event.key === "ArrowDown") return go(index < 0 ? 0 : (index + 1) % all.length);
    if (event.key === "ArrowUp") return go(index < 0 ? all.length - 1 : (index - 1 + all.length) % all.length);
    if (event.key === "Home") return go(0);
    if (event.key === "End") return go(all.length - 1);
    if (event.key === forward && index >= 0 && rows[index]?.drill) { event.preventDefault(); onChoose(rows[index], true); return; }
    if (event.key === backward && onBack) { event.preventDefault(); onBack(true); return; }
    if (event.key.length === 1 && /\S/.test(event.key) && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const now = performance.now();
      typed.current = { text: now - typed.current.at < 700 ? typed.current.text + event.key.toLowerCase() : event.key.toLowerCase(), at: now };
      const offset = index + (typed.current.text.length > 1 ? 0 : 1);
      const match = [...all.slice(offset), ...all.slice(0, offset)].find(item => (item.dataset.text ?? "").toLowerCase().startsWith(typed.current.text));
      if (match) go(all.indexOf(match));
    }
  }
  function onFocus(event: FocusEvent<HTMLDivElement>) {
    const item = (event.target as HTMLElement).closest<HTMLElement>("[data-row]");
    if (item) setCurrent(items().indexOf(item));
  }
  return <ScrollArea viewportRef={list} viewportTabIndex={-1} fade={0} viewportClassName={styles.list} role="menu" aria-labelledby={labelledBy} data-current={present ? "" : undefined} onKeyDown={onKeyDown} onFocus={onFocus}>
    <GlideHighlight className={styles.highlight} selector="[data-row]:focus-visible" hover="[data-row]" />
    {rows.map((row, index) => <button key={row.key} type="button" className={styles.item} role={multi ? "menuitemcheckbox" : radio ? "menuitemradio" : "menuitem"} aria-checked={radio || multi ? !!row.checked : undefined}
      tabIndex={index === Math.min(current, rows.length - 1) ? 0 : -1} data-row={row.key} data-text={row.label}
      onClick={(event: MouseEvent<HTMLButtonElement>) => onChoose(row, event.detail === 0)}>
      {row.icon ? <span className={styles.itemIcon} aria-hidden="true">{row.icon}</span> : null}
      <span className={styles.itemLabel}>{row.label}</span>
      {row.meta ? <span className={styles.itemMeta}>{row.meta}</span> : null}
    </button>)}
  </ScrollArea>;
}

/** Operators as one radio group. The pill is a shared-layout element, so it slides between choices and can be interrupted. */
export function OperatorPicker({ field, value, onChange }: { field: FilterField; value: string | undefined; onChange: (value: string) => void }) {
  const operators = field.operators ?? [];
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const step = event.key === "ArrowRight" ? (rtl ? -1 : 1) : event.key === "ArrowLeft" ? (rtl ? 1 : -1) : event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const index = operators.findIndex(entry => entry.value === value);
    const next = operators[(index + step + operators.length) % operators.length];
    if (!next) return;
    onChange(next.value);
    // React clears currentTarget once the handler returns, so keep the group itself.
    const group = event.currentTarget;
    window.requestAnimationFrame(() => group.querySelector<HTMLElement>(`[data-op="${CSS.escape(next.value)}"]`)?.focus({ preventScroll: true }));
  }
  return <div className={styles.ops} role="radiogroup" aria-label={`${field.label} condition`} onKeyDown={onKeyDown}>
    <ElasticIndicator selector='[aria-checked="true"]' className={styles.opPill} />
    {operators.map(entry => {
      const on = entry.value === value;
      return <button key={entry.value} type="button" role="radio" aria-checked={on} data-op={entry.value} data-on={on || undefined} tabIndex={on || (!value && entry === operators[0]) ? 0 : -1} className={styles.op} onClick={() => onChange(entry.value)}>
        {entry.label}
      </button>;
    })}
  </div>;
}

/** Choices for a field: search, async states and a roving list. Shared by the popover step. */
function ValueStep({ field, draft, query, setQuery, labels, titleId, onPick, onApply, onBack, current }: {
  field: FilterField; draft: FilterDraft; query: string; setQuery: (value: string) => void;
  labels: Map<string, string>; titleId: string; onPick: (row: Row, keyboard: boolean) => void; onApply: (keyboard: boolean) => void; onBack: (keyboard: boolean) => void; current?: string;
}) {
  const multi = field.type === "multi", text = field.type === "text";
  const searchable = text || field.searchable !== false || !!field.loadOptions;
  const { options, status, retry } = useFieldOptions(text ? null : field, query);
  options.forEach(option => labels.set(option.value, optionText(option)));
  const rows: Row[] = options.map((entry: FilterOption) => {
    const label = optionText(entry), checked = multi ? draft.values.includes(entry.value) : current === label;
    return { key: entry.value, label, icon: entry.icon ?? field.icon, checked, meta: <>{entry.hint != null ? <span className={styles.hintCount}>{entry.hint}</span> : null}<DrawnTick on={checked} /></> };
  });
  const placeholder = text ? field.label : "Search " + field.label.toLowerCase();
  return <>
    {searchable && <div className={styles.search}>
      <SearchField label={placeholder} value={query} onValueChange={setQuery} placeholder={placeholder} loading={status === "loading" && !!field.loadOptions && !!query}
        onKeyDown={event => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          if (text) onApply(true); else if (rows[0]) onPick(rows[0], true);
        }} />
    </div>}
    {!text && (status === "error"
      ? <div className={styles.note} role="alert"><span>Could not load options</span><Button size="xs" variant="secondary" type="button" onClick={retry}>Try again</Button></div>
      : status === "loading" && !options.length
        ? <div className={styles.skeleton} role="status" aria-label="Loading options"><span /><span /><span /></div>
        : rows.length
          ? <MenuList rows={rows} labelledBy={titleId} radio multi={multi} onChoose={onPick} onBack={onBack} />
          : <p className={styles.note} role="status">No matching options</p>)}
    {(multi || text) && <div className={styles.apply}>
      {multi && <span role="status" className={styles.selected}><span className={styles.inline}><AnimatedCounter value={draft.values.length} size="sm" /></span> selected</span>}
      <Button size="sm" type="button" disabled={text ? !query.trim() : !draft.values.length} onClick={event => onApply(event.detail === 0)}>Apply</Button>
    </div>}
  </>;
}

/** One page of the panel. A page on its way out is inert, so focus and pointers only ever reach the new one. */
function Step({ ref, children, ...props }: HTMLMotionProps<"div">) {
  const present = useIsPresent();
  return <motion.div ref={ref} {...props} data-step="" data-leaving={present ? undefined : ""} inert={!present}>{children}</motion.div>;
}

type Session = { key: number; fieldId: string | null; focus: "first" | "last" | "panel"; direct: boolean };

function Panel({ fields, active, onSelect, onReset, onDismiss, session, label, rootRef, anchor, align, panelId }: FilterMenuProps & { panelId: string; onReset?: (id: string) => void;
  session: Session; onDismiss: (restore: false | "keyboard" | "pointer") => void; rootRef: RefObject<HTMLElement | null>; anchor: () => HTMLElement | null;
}) {
  const reduced = useReducedMotion() ?? false;
  const id = useId(), panel = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const [fieldId, setFieldId] = useState<string | null>(session.fieldId);
  const [dir, setDir] = useState<1 | -1>(1);
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState<Date>();
  const [draft, setDraftState] = useState<FilterDraft>({ values: [], text: "" });
  const labels = useRef(new Map<string, string>()).current;
  const wantFocus = useRef<"first" | "last" | "checked" | "panel" | { key: string } | null>(session.focus);
  const field = fields.find(entry => entry.id === fieldId) ?? null;
  const chip = active?.find(entry => entry.id === fieldId);
  const titleId = `${id}title-${fieldId ?? "fields"}`;
  const height = useFollowHeight(inner, reduced);

  function enter(entry: FilterField | undefined, keyboard: boolean) {
    const existing = active?.find(option => option.id === entry?.id);
    wantFocus.current = keyboard ? "checked" : "panel";
    if (!entry) return;
    if (entry.type === "date") setMonth(existing?.date ? fromIso(existing.date) : entry.initialMonth ?? new Date());
    setQuery(entry.type === "text" ? existing?.value ?? "" : "");
    setDraftState(draftFromChip(entry, existing));
    setDir(1);
    setFieldId(entry.id);
  }
  // A chip edit opens straight on its field.
  const seeded = useRef(false);
  if (!seeded.current) {
    seeded.current = true;
    const start = fields.find(entry => entry.id === session.fieldId);
    if (start) {
      const existing = active?.find(option => option.id === start.id);
      if (start.type === "date") setMonth(existing?.date ? fromIso(existing.date) : start.initialMonth ?? new Date());
      if (start.type === "text") setQuery(existing?.value ?? "");
      setDraftState(draftFromChip(start, existing));
    }
  }
  function back(keyboard: boolean) {
    if (!field) return;
    wantFocus.current = keyboard ? { key: field.id } : "panel";
    setDir(-1);
    setFieldId(null);
  }
  function emit(entry: FilterChip, keyboard: boolean) {
    if (!field) return;
    onSelect(entry, field);
    onDismiss(keyboard ? "keyboard" : "pointer");
  }
  function apply(keyboard: boolean) {
    if (!field) return;
    const next = chipFromDraft(field, { ...draft, text: field.type === "text" ? query : draft.text }, labels);
    if (next) emit(next, keyboard);
  }
  function pick(row: Row, keyboard: boolean) {
    if (!field) return;
    if (field.type === "multi") { setDraftState(previous => ({ ...previous, values: previous.values.includes(row.key) ? previous.values.filter(key => key !== row.key) : [...previous.values, row.key] })); return; }
    const next = chipFromDraft(field, { ...draft, values: [row.key] }, labels);
    if (next) emit(next, keyboard);
  }
  function setOperator(value: string) {
    if (!field) return;
    setDraftState(previous => ({ ...previous, operator: value, ...(field.type === "date" && value !== "between" ? { dateEnd: undefined } : {}) }));
    // A single choice that is already applied follows the operator at once, so "is" to "is not" is one tap.
    if ((field.type ?? "select") === "select" && chip?.value) onSelect({ ...chip, operator: value }, field);
  }
  function chooseDay(date: Date) {
    if (!field) return;
    const day = isoDay(date);
    if (draft.operator === "between") {
      if (!draft.date || draft.dateEnd) { setDraftState(previous => ({ ...previous, date: day, dateEnd: undefined })); return; }
      const next = chipFromDraft(field, { ...draft, dateEnd: day }, labels);
      if (next) emit(next, true);
      return;
    }
    const next = chipFromDraft(field, { ...draft, date: day }, labels);
    if (next) emit(next, true);
  }

  useLayoutEffect(() => {
    const request = wantFocus.current, node = panel.current;
    if (!request || !node) return;
    wantFocus.current = null;
    node.scrollTop = 0;
    if (request === "panel") { node.focus({ preventScroll: true }); return; }
    const step = node.querySelector<HTMLElement>("[data-step]:not([data-leaving])") ?? node;
    const search = step.querySelector<HTMLInputElement>("input");
    if (search && field) { search.focus({ preventScroll: true }); return; }
    const items = Array.from(step.querySelectorAll<HTMLElement>("[data-row]"));
    const target = request === "first" ? items[0] : request === "last" ? items.at(-1) : request === "checked" ? items.find(item => item.getAttribute("aria-checked") === "true") ?? items[0] : items.find(item => item.dataset.row === request.key) ?? items[0];
    (target ?? step.querySelector<HTMLElement>("[data-op][tabindex='0']") ?? node).focus({ preventScroll: true });
  }, [fieldId, field]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      // Escape steps out one level at a time: a drilled field goes back to the list, the list closes.
      if (field && !session.direct) back(true); else onDismiss("keyboard");
      return;
    }
    if (field?.type === "date" || event.target instanceof HTMLInputElement && event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const items = Array.from(panel.current?.querySelectorAll<HTMLElement>("[data-current] [data-row]") ?? []);
      if (!items.length || (event.target as HTMLElement).closest("[data-row]")) return;
      event.preventDefault();
      (event.key === "ArrowDown" ? items[0] : items.at(-1))?.focus({ preventScroll: true });
    }
  }

  const currentText = (entry: FilterField) => { const found = active?.find(option => option.id === entry.id); return found?.value ? [operatorLabel(entry, found.operator), found.value].filter(Boolean).join(" ") : undefined; };
  const fieldRows: Row[] = fields.map(entry => ({ key: entry.id, label: entry.label, icon: entry.icon, drill: true,
    meta: <>{currentText(entry) ? <span className={styles.metaValue} title={currentText(entry)}>{currentText(entry)}</span> : null}<Icon icon={ArrowRight01Icon} className={styles.chevron} /></> }));
  // The leaving step clears quickly and the arriving one follows, so two lists are never read on top of each other.
  const leaving = { duration: reduced ? 0 : motionTokens.duration.instant };
  const step = { initial: reduced ? { opacity: 0 } : (d: number) => ({ opacity: 0, x: d * distance.lg }), animate: { opacity: 1, x: 0 }, exit: reduced ? { opacity: 0, transition: leaving } : (d: number) => ({ opacity: 0, x: d * -distance.lg, transition: leaving }) };
  const arriving = reduced ? { duration: 0 } : { ...motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast, delay: motionTokens.duration.instant } };
  const range = draft.operator === "between" && field?.type === "date";
  return <Floating panelRef={panel} rootRef={rootRef} anchor={anchor} align={align} id={panelId} role="dialog" aria-labelledby={titleId} onKeyDown={onKeyDown} data-wide={fields.some(entry => entry.type === "date") ? "" : undefined}>
    <div className={styles.head}>
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <motion.div key={field?.id ?? "fields"} className={styles.heading} custom={dir} variants={{ initial: step.initial as never, animate: step.animate, exit: step.exit as never }} initial="initial" animate="animate" exit="exit" transition={arriving}>
          {field && !session.direct && <Button variant="ghost" size="sm" type="button" className={styles.back} aria-label="Back to fields" onClick={event => back(event.detail === 0)}><Icon icon={ArrowLeft01Icon} className={styles.flip} /></Button>}
          <span className={styles.title} id={titleId}>{field ? field.label : label}</span>
        </motion.div>
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {field && chip && onReset && <motion.span key="reset" className={styles.reset} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : motionTokens.duration.instant } }} transition={{ duration: reduced ? 0 : motionTokens.duration.fast }}>
          <Button variant="ghost" size="xs" type="button" aria-label={`Reset ${field.label}`} onClick={event => { onReset(field.id); onDismiss(event.detail === 0 ? "keyboard" : "pointer"); }}>Reset</Button>
        </motion.span>}
      </AnimatePresence>
    </div>
    <motion.div className={styles.stage} style={{ height }}>
      <div ref={inner}>
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <Step key={field?.id ?? "fields"} className={styles.step} custom={dir} variants={{ initial: step.initial as never, animate: step.animate, exit: step.exit as never }} initial="initial" animate="animate" exit="exit" transition={arriving}>
            {!field ? <MenuList rows={fieldRows} labelledBy={titleId} onChoose={(row, keyboard) => enter(fields.find(entry => entry.id === row.key), keyboard)} />
              : <>
                {field.operators?.length ? <OperatorPicker field={field} value={draft.operator} onChange={setOperator} /> : null}
                {field.type === "date"
                  ? <div className={styles.calendar}>
                    <Calendar key={field.id} value={draft.date ? fromIso(draft.date) : undefined} month={month} onMonthChange={setMonth} onChange={chooseDay} />
                    {range && <p className={styles.note} role="status">{draft.date && !draft.dateEnd ? "Now pick the end date" : "Pick the start date, then the end date"}</p>}
                  </div>
                  : <ValueStep field={field} draft={draft} query={query} setQuery={setQuery} labels={labels} titleId={titleId} onPick={pick} onApply={apply} onBack={back} current={chip?.value} />}
              </>}
          </Step>
        </AnimatePresence>
      </div>
    </motion.div>
  </Floating>;
}

/** An Add filter button that opens a panel beside it: pick a field, then a condition and values. The panel
 *  never covers its trigger, and it renders in place, so keep ancestors free of overflow clipping. */
export function FilterMenu(props: FilterMenuProps) {
  return <MenuSurface {...props} />;
}

export function MenuSurface({ editRef, fields, onSelect, onReset, active = [], label = "Add filter", align = "end", count = 0, onEditingChange }: FilterMenuProps & {
  editRef?: RefObject<EditFilter | null>; onReset?: (id: string) => void; count?: number;
  /** The field being edited from a chip, or null. */
  onEditingChange?: (id: string | null) => void;
}) {
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), origin = useRef<HTMLElement | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const counter = useRef(0);
  const sessionRef = useRef<Session | null>(null);
  useEffect(() => { sessionRef.current = session; onEditingChange?.(session?.direct ? session.fieldId : null); }, [onEditingChange, session]);
  const id = useId();
  const anchor = useCallback(() => (origin.current?.isConnected ? origin.current : trigger.current), []);
  const open = useCallback((next: Omit<Session, "key">, from: HTMLElement | null) => { origin.current = from; counter.current += 1; setSession({ ...next, key: counter.current }); }, []);
  const dismiss = useCallback((restore: false | "keyboard" | "pointer") => {
    if (!sessionRef.current) return;
    const button = trigger.current, target = origin.current?.isConnected ? origin.current : button;
    setSession(null);
    if (restore && target) target.focus({ preventScroll: true, focusVisible: restore === "keyboard" } as FocusOptions);
    origin.current = null;
  }, []);
  useImperativeHandle(editRef, () => (field, button, keyboard) => open({ fieldId: field.id, focus: keyboard ? "first" : "panel", direct: true }, button));

  useEffect(() => {
    if (!session) return;
    const onPointerDown = (event: PointerEvent) => {
      const node = root.current, hit = event.target as Element | null;
      if (!node || (hit && node.contains(hit))) return;
      // A press on a chip's edit button reopens on that field, so it must not be swallowed as a plain outside press.
      if (hit?.closest?.("[data-chip-edit]")) return;
      dismiss(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [dismiss, session]);

  return <div ref={root} className={styles.menu} data-state={session ? "open" : "closed"}
    onBlur={event => { const next = event.relatedTarget as Node | null; if (sessionRef.current && next && !root.current?.contains(next) && !(next as Element).closest?.("[data-chip-edit]")) dismiss(false); }}>
    <Button variant="secondary" size="sm" ref={trigger} type="button" className={styles.trigger} data-filter-trigger="" aria-haspopup="dialog" aria-expanded={!!session} aria-controls={session ? `${id}panel` : undefined}
      onClick={event => { if (session) dismiss(event.detail === 0 ? "keyboard" : "pointer"); else open({ fieldId: null, focus: event.detail === 0 ? "first" : "panel", direct: false }, null); }}
      onKeyDown={event => { if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); open({ fieldId: null, focus: event.key === "ArrowDown" ? "first" : "last", direct: false }, null); } }}>
      <span className={styles.face}><Icon icon={Add01Icon} />{label}<CountBadge count={count} /></span>
    </Button>
    <AnimatePresence>
      {session && <Panel key={session.key} fields={fields} active={active} onSelect={onSelect} onReset={onReset} label={label} session={session} onDismiss={dismiss} panelId={`${id}panel`} rootRef={root} anchor={anchor} align={align} />}
    </AnimatePresence>
  </div>;
}
