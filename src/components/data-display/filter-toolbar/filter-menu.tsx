"use client";

import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, RefObject } from "react";
import { AnimatePresence, motion, useIsPresent, type HTMLMotionProps } from "motion/react";
import { ArrowLeft01Icon, FilterIcon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { distance } from "../../../design-system/tokens/tokens";
import { Button } from "../../actions/button/button";
import { AnimatedCounter } from "../animated-counter/animated-counter";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { FieldEditor, MenuList, type Row } from "./filter-editor";
import { Floating, useFollowHeight } from "./filter-floating";
import { chipFromDraft, draftFromChip, operatorLabel, toOption, optionText } from "./filter-shared";
import type { FilterChip, FilterDraft, FilterField } from "./filter-shared";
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

/** What a chip asks the menu to open: its value editor, or just the list of conditions. */
export type EditTarget = "value" | "condition";
export type EditFilter = (field: FilterField, button: HTMLElement, keyboard: boolean, target?: EditTarget) => void;

/** The number of applied filters, inside the trigger. It opens its own width, so the button grows instead of jumping. */
export function CountBadge({ count }: { count: number }) {
  const reduced = useReducedMotion() ?? false;
  return <AnimatePresence initial={false}>
    {count > 0 && <motion.span key="count" className={styles.badgeSlot} initial={reduced ? false : { width: 0, opacity: 0 }} animate={{ width: "auto", opacity: 1 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { width: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : motionTokens.spring.resize}>
      <span className={styles.badge}><span className={styles.inline}><AnimatedCounter value={count} size="sm" /></span><span className={styles.srOnly}> active</span></span>
    </motion.span>}
  </AnimatePresence>;
}

/** One page of the panel. A page on its way out is inert, so focus and pointers only ever reach the new one. */
function Step({ ref, children, ...props }: HTMLMotionProps<"div">) {
  const present = useIsPresent();
  return <motion.div ref={ref} {...props} data-step="" data-leaving={present ? undefined : ""} inert={!present}>{children}</motion.div>;
}

type Session = { key: number; fieldId: string | null; focus: "first" | "last" | "panel"; direct: boolean; target: EditTarget };

function Panel({ fields, active, onSelect, onReset, onDismiss, session, label, rootRef, anchor, align, panelId }: FilterMenuProps & { panelId: string; onReset?: (id: string) => void;
  session: Session; onDismiss: (restore: false | "keyboard" | "pointer") => void; rootRef: RefObject<HTMLElement | null>; anchor: () => HTMLElement | null;
}) {
  const reduced = useReducedMotion() ?? false;
  const id = useId(), panel = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const [fieldId, setFieldId] = useState<string | null>(session.fieldId);
  const [dir, setDir] = useState<1 | -1>(1);
  const [draft, setDraft] = useState<FilterDraft>(() => {
    const start = fields.find(entry => entry.id === session.fieldId);
    return start ? draftFromChip(start, active?.find(chip => chip.id === start.id)) : { values: [], text: "" };
  });
  const [labels] = useState(() => new Map<string, string>());
  fields.forEach(entry => (entry.options ?? []).map(toOption).forEach(option => labels.set(option.value, optionText(option))));
  const wantFocus = useRef<"first" | "last" | "panel" | { key: string } | null>(session.focus);
  const field = fields.find(entry => entry.id === fieldId) ?? null;
  const chip = active?.find(entry => entry.id === fieldId);
  const titleId = `${id}title-${fieldId ?? "fields"}`;
  const height = useFollowHeight(inner, reduced);

  function enter(entry: FilterField | undefined, keyboard: boolean) {
    if (!entry) return;
    wantFocus.current = keyboard ? "first" : "panel";
    setDraft(draftFromChip(entry, active?.find(option => option.id === entry.id)));
    setDir(1);
    setFieldId(entry.id);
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
  function complete(next: FilterDraft, keyboard: boolean) {
    if (!field) return;
    const entry = chipFromDraft(field, next, labels);
    if (entry) emit(entry, keyboard);
  }
  function patch(change: Partial<FilterDraft>) {
    if (!field) return;
    const operator = change.operator;
    setDraft(previous => ({ ...previous, ...change, ...(operator && field.type === "date" && operator !== "between" ? { dateEnd: undefined } : {}) }));
    // A single choice that is already applied follows the condition at once, so "is" to "is not" is one tap.
    if (operator && (field.type ?? "select") === "select" && chip?.value) onSelect({ ...chip, operator }, field);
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
    const checked = items.find(item => item.getAttribute("aria-checked") === "true");
    const target = request === "first" ? checked ?? items[0] : request === "last" ? items.at(-1) : items.find(item => item.dataset.row === request.key) ?? items[0];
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
    meta: currentText(entry) ? <span className={styles.metaValue} title={currentText(entry)}>{currentText(entry)}</span> : undefined }));
  // The leaving step clears quickly and the arriving one follows, so two lists are never read on top of each other.
  const leaving = { duration: reduced ? 0 : motionTokens.duration.instant };
  const step = { initial: reduced ? { opacity: 0 } : (d: number) => ({ opacity: 0, x: d * distance.xl }), animate: { opacity: 1, x: 0 }, exit: reduced ? { opacity: 0, transition: leaving } : (d: number) => ({ opacity: 0, x: d * -distance.xl, transition: leaving }) };
  const arriving = reduced ? { duration: 0 } : { ...motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast, delay: motionTokens.duration.instant } };
  const variants = { initial: step.initial as never, animate: step.animate, exit: step.exit as never };
  const multi = field?.type === "multi", text = field?.type === "text";

  return <Floating panelRef={panel} rootRef={rootRef} anchor={anchor} align={align} id={panelId} role="dialog" aria-labelledby={titleId} onKeyDown={onKeyDown} data-size={fields.some(entry => entry.type === "date") ? "wide" : undefined}>
    <div className={styles.head}>
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <motion.div key={field?.id ?? "fields"} className={styles.heading} custom={dir} variants={variants} initial="initial" animate="animate" exit="exit" transition={arriving}>
          {field && !session.direct && <Button variant="ghost" size="sm" type="button" className={styles.back} aria-label="Back to fields" onClick={event => back(event.detail === 0)}><Icon icon={ArrowLeft01Icon} className={styles.flip} /></Button>}
          {field?.icon ? <span className={styles.itemIcon} aria-hidden="true">{field.icon}</span> : null}
          <span className={styles.title} id={titleId}>{field ? field.label : label}</span>
        </motion.div>
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {field && chip && onReset && <motion.span key="reset" className={styles.reset} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: leaving }} transition={{ duration: reduced ? 0 : motionTokens.duration.fast }}>
          <Button variant="ghost" size="xs" type="button" aria-label={`Reset ${field.label}`} onClick={event => { onReset(field.id); onDismiss(event.detail === 0 ? "keyboard" : "pointer"); }}>Reset</Button>
        </motion.span>}
      </AnimatePresence>
    </div>
    <motion.div className={styles.stage} style={{ height }}>
      <div ref={inner}>
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <Step key={field?.id ?? "fields"} className={styles.step} custom={dir} variants={variants} initial="initial" animate="animate" exit="exit" transition={arriving}>
            {!field ? <MenuList rows={fieldRows} labelledBy={titleId} onChoose={(row, keyboard) => enter(fields.find(entry => entry.id === row.key), keyboard)} />
              : <>
                <FieldEditor field={field} draft={draft} onDraft={patch} onComplete={complete} labels={labels} labelledBy={titleId} onBack={session.direct ? undefined : back} />
                {(multi || text) && <div className={styles.apply}>
                  {multi && <span role="status" className={styles.selected}><span className={styles.inline}><AnimatedCounter value={draft.values.length} size="sm" /></span> selected</span>}
                  <Button size="sm" type="button" disabled={text ? !draft.text.trim() : !draft.values.length} onClick={event => complete(draft, event.detail === 0)}>Apply</Button>
                </div>}
              </>}
          </Step>
        </AnimatePresence>
      </div>
    </motion.div>
  </Floating>;
}

/** The short list a chip's condition segment opens. Picking one applies it at once. */
function ConditionPanel({ field, chip, onPick, onDismiss, rootRef, anchor, panelId }: { field: FilterField; chip: FilterChip; onPick: (operator: string, keyboard: boolean) => void; onDismiss: (restore: false | "keyboard" | "pointer") => void; rootRef: RefObject<HTMLElement | null>; anchor: () => HTMLElement | null; panelId: string }) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = panel.current;
    (node?.querySelector<HTMLElement>('[aria-checked="true"]') ?? node?.querySelector<HTMLElement>("[data-row]"))?.focus({ preventScroll: true });
  }, []);
  const rows: Row[] = (field.operators ?? []).map(entry => ({ key: entry.value, label: entry.label, checked: entry.value === chip.operator }));
  return <Floating panelRef={panel} rootRef={rootRef} anchor={anchor} align="start" id={panelId} role="dialog" aria-label={`${field.label} condition`} data-size="slim"
    onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onDismiss("keyboard"); } }}>
    <MenuList rows={rows} label={`${field.label} condition`} radio onChoose={(row, keyboard) => onPick(row.key, keyboard)} />
  </Floating>;
}

/** An Add filter button that opens a panel beside it: pick a field, then a condition and values. The panel
 *  never covers its trigger, and it renders in place, so keep ancestors free of overflow clipping. */
export function FilterMenu(props: FilterMenuProps) {
  return <MenuSurface {...props} />;
}

export function MenuSurface({ editRef, fields, onSelect, onReset, active = [], label = "Add filter", align = "end", count = 0, condensed, onEditingChange }: FilterMenuProps & {
  editRef?: RefObject<EditFilter | null>; onReset?: (id: string) => void; count?: number;
  /** Show the icon and count only, to give a neighbouring search the room. */
  condensed?: boolean;
  /** The field being edited from a chip, and which of its parts. */
  onEditingChange?: (editing: { id: string; target: EditTarget } | null) => void;
}) {
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), origin = useRef<HTMLElement | null>(null);
  const reduced = useReducedMotion() ?? false;
  const [session, setSession] = useState<Session | null>(null);
  const counter = useRef(0);
  const sessionRef = useRef<Session | null>(null);
  useEffect(() => { sessionRef.current = session; onEditingChange?.(session?.direct && session.fieldId ? { id: session.fieldId, target: session.target } : null); }, [onEditingChange, session]);
  const id = useId();
  const anchor = useCallback(() => (origin.current?.isConnected ? origin.current : trigger.current), []);
  const open = useCallback((next: Omit<Session, "key">, from: HTMLElement | null) => { origin.current = from; counter.current += 1; setSession({ ...next, key: counter.current }); }, []);
  const dismiss = useCallback((restore: false | "keyboard" | "pointer") => {
    if (!sessionRef.current) return;
    const button = trigger.current, target = origin.current?.isConnected ? origin.current : button;
    sessionRef.current = null;
    setSession(null);
    if (restore && target) target.focus({ preventScroll: true, focusVisible: restore === "keyboard" } as FocusOptions);
    origin.current = null;
  }, []);
  useImperativeHandle(editRef, () => (field, button, keyboard, target = "value") => {
    const current = sessionRef.current;
    // Pressing the segment that is already open closes it.
    if (current && current.fieldId === field.id && current.target === target && origin.current === button) { dismiss(keyboard ? "keyboard" : "pointer"); return; }
    open({ fieldId: field.id, focus: keyboard ? "first" : "panel", direct: true, target }, button);
  });

  useEffect(() => {
    if (!session) return;
    const onPointerDown = (event: PointerEvent) => {
      const node = root.current, hit = event.target as Element | null;
      if (!node || (hit && node.contains(hit))) return;
      // A press on a chip segment reopens on that field, so it must not be swallowed as a plain outside press.
      if (hit?.closest?.("[data-chip-edit], [data-chip-condition]")) return;
      dismiss(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [dismiss, session]);

  const conditionField = session?.target === "condition" ? fields.find(entry => entry.id === session.fieldId) : undefined;
  const conditionChip = conditionField ? active.find(entry => entry.id === conditionField.id) : undefined;
  function pickCondition(operator: string, keyboard: boolean) {
    if (!conditionField || !conditionChip) return;
    const labels = new Map((conditionField.options ?? []).map(toOption).map(option => [option.value, optionText(option)]));
    if (conditionChip.values) conditionChip.values.forEach((key, index) => { if (!labels.has(key)) labels.set(key, conditionChip.value?.split(", ")[index] ?? key); });
    const draft = draftFromChip(conditionField, conditionChip);
    const next = chipFromDraft(conditionField, { ...draft, operator, dateEnd: operator === "between" ? draft.dateEnd : undefined }, labels);
    // "Is between" needs an end date first, so it goes on to the calendar with the new condition in place.
    if (!next) { onSelect({ ...conditionChip, operator }, conditionField); open({ fieldId: conditionField.id, focus: "first", direct: true, target: "value" }, origin.current); return; }
    if (conditionField.type === "date" && operator !== "between") delete next.dateEnd;
    onSelect(next, conditionField);
    dismiss(keyboard ? "keyboard" : "pointer");
  }

  return <div ref={root} className={styles.menu} data-state={session ? "open" : "closed"}
    onBlur={event => { const next = event.relatedTarget as Node | null; if (sessionRef.current && next && !root.current?.contains(next) && !(next as Element).closest?.("[data-chip-edit], [data-chip-condition]")) dismiss(false); }}>
    <Button variant="secondary" size="sm" ref={trigger} type="button" className={styles.trigger} data-filter-trigger="" aria-haspopup="dialog" aria-expanded={!!session && !session.direct} aria-controls={session && !session.direct ? `${id}panel` : undefined} aria-label={condensed ? `${label}${count ? `, ${count} active` : ""}` : undefined}
      onClick={event => { if (session && !session.direct) dismiss(event.detail === 0 ? "keyboard" : "pointer"); else open({ fieldId: null, focus: event.detail === 0 ? "first" : "panel", direct: false, target: "value" }, null); }}
      onKeyDown={event => { if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); open({ fieldId: null, focus: event.key === "ArrowDown" ? "first" : "last", direct: false, target: "value" }, null); } }}>
      <span className={styles.face}><Icon icon={FilterIcon} />
        <motion.span className={styles.fold} initial={false} animate={{ width: condensed ? 0 : "auto", opacity: condensed ? 0 : 1, marginRight: condensed ? -distance.md : 0 }} transition={reduced ? { duration: 0 } : motionTokens.spring.resize}>{label}</motion.span>
        <CountBadge count={count} /></span>
    </Button>
    <AnimatePresence>
      {session && (conditionField && conditionChip
        ? <ConditionPanel key={`${session.key}condition`} field={conditionField} chip={conditionChip} onPick={pickCondition} onDismiss={dismiss} rootRef={root} anchor={anchor} panelId={`${id}panel`} />
        : <Panel key={session.key} fields={fields} active={active} onSelect={onSelect} onReset={onReset} label={label} session={session} onDismiss={dismiss} panelId={`${id}panel`} rootRef={root} anchor={anchor} align={align} />)}
    </AnimatePresence>
  </div>;
}
