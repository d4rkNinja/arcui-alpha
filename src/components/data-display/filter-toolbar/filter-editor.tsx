"use client";

/** The parts that pick a condition and values for one field. The popover and the mobile drawer both use them,
 *  so a field behaves the same in either place. */
import { useRef, useState } from "react";
import type { FocusEvent, KeyboardEvent, MouseEvent, ReactNode } from "react";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { Calendar } from "../../inputs/calendar/calendar";
import { SearchField } from "../../inputs/search-field/search-field";
import { ScrollArea } from "../../disclosure/scroll-area/scroll-area";
import { Button } from "../../actions/button/button";
import { ElasticIndicator, GlideHighlight } from "../../../design-system/motion/indicator";
import { collapse } from "../../../design-system/motion/presets";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { dayText, fromIso, isoDay, optionText, useFieldOptions } from "./filter-shared";
import type { FilterDraft, FilterField, FilterOption } from "./filter-shared";
import styles from "./filter-toolbar.module.css";

/** A tick that draws itself when a choice is taken and undraws when it is dropped. */
export function DrawnTick({ on, box }: { on: boolean; /** Draw a checkbox around the tick. */ box?: boolean }) {
  return <span className={styles.check} data-on={on || undefined} data-box={box || undefined} aria-hidden="true">
    <svg viewBox="0 0 16 16" focusable="false"><path d="M3.5 8.5 6.5 11.5 12.5 5" pathLength={1} /></svg>
  </span>;
}

export type Row = { key: string; label: string; icon?: ReactNode; meta?: ReactNode; checked?: boolean; drill?: boolean };

/** A roving list with one highlight that glides under the pointer and jumps with the keyboard. */
export function MenuList({ rows, labelledBy, label, onChoose, onBack, radio, multi }: { rows: Row[]; labelledBy?: string; label?: string; onChoose: (row: Row, keyboard: boolean) => void; onBack?: (keyboard: boolean) => void; radio?: boolean; multi?: boolean }) {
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
  return <ScrollArea viewportRef={list} viewportTabIndex={-1} fade={0} viewportClassName={styles.list} role="menu" aria-labelledby={labelledBy} aria-label={label} data-current={present ? "" : undefined} onKeyDown={onKeyDown} onFocus={onFocus}>
    <GlideHighlight className={styles.highlight} selector="[data-row]:focus-visible" hover="[data-row]" />
    {rows.map((row, index) => <button key={row.key} type="button" className={styles.item} role={multi ? "menuitemcheckbox" : radio ? "menuitemradio" : "menuitem"} aria-checked={radio || multi ? !!row.checked : undefined}
      tabIndex={index === Math.min(current, rows.length - 1) ? 0 : -1} data-row={row.key} data-text={row.label}
      onClick={(event: MouseEvent<HTMLButtonElement>) => onChoose(row, event.detail === 0)}>
      {multi ? <DrawnTick box on={!!row.checked} /> : null}
      {row.icon ? <span className={styles.itemIcon} aria-hidden="true">{row.icon}</span> : null}
      <span className={styles.itemLabel}>{row.label}</span>
      {row.meta ? <span className={styles.itemMeta}>{row.meta}</span> : null}
      {radio && !multi ? <DrawnTick on={!!row.checked} /> : null}
      {row.drill ? <Icon icon={ArrowRight01Icon} className={styles.chevron} /> : null}
    </button>)}
  </ScrollArea>;
}

/** Operators as one radio group. The pill slides between choices and can be interrupted. */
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

export interface FieldEditorProps {
  field: FilterField;
  draft: FilterDraft;
  onDraft: (patch: Partial<FilterDraft>) => void;
  /** A single choice, a picked day or range, or Enter in a text field finishes the job. */
  onComplete: (draft: FilterDraft, keyboard: boolean) => void;
  /** Remembers option labels by key, for chip text. */
  labels: Map<string, string>;
  /** The element naming the list of choices. */
  labelledBy?: string;
  onBack?: (keyboard: boolean) => void;
}

/** The condition and value controls for one field: a list with search and async states, a calendar, or a text box. */
export function FieldEditor({ field, draft, onDraft, onComplete, labels, labelledBy, onBack }: FieldEditorProps) {
  const reduced = useReducedMotion() ?? false;
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState<Date>(() => draft.date ? fromIso(draft.date) : field.initialMonth ?? new Date());
  const multi = field.type === "multi", text = field.type === "text", date = field.type === "date";
  const list = !text && !date;
  // A short list is quicker to read than to search. Typing still jumps to a choice.
  const searchable = list && (!!field.loadOptions || (field.searchable ?? (field.options?.length ?? 0) > 6));
  const { options, status, retry } = useFieldOptions(list ? field : null, query);
  options.forEach(option => labels.set(option.value, optionText(option)));
  const rows: Row[] = options.map((entry: FilterOption) => ({
    key: entry.value, label: optionText(entry), icon: entry.icon, checked: draft.values.includes(entry.value),
    meta: entry.hint != null ? <span className={styles.hintCount}>{entry.hint}</span> : undefined,
  }));
  function pick(row: Row, keyboard: boolean) {
    if (multi) { onDraft({ values: draft.values.includes(row.key) ? draft.values.filter(key => key !== row.key) : [...draft.values, row.key] }); return; }
    onDraft({ values: [row.key] });
    onComplete({ ...draft, values: [row.key] }, keyboard);
  }
  const range = draft.operator === "between";
  function chooseDay(next: Date) {
    const day = isoDay(next);
    if (range && (!draft.date || draft.dateEnd)) { onDraft({ date: day, dateEnd: undefined }); return; }
    const patch = range ? { dateEnd: day } : { date: day };
    onDraft(patch);
    onComplete({ ...draft, ...patch }, true);
  }
  const status_ = range ? (draft.date && draft.dateEnd ? `${dayText(draft.date)} to ${dayText(draft.dateEnd)}` : draft.date ? `From ${dayText(draft.date)}. Now pick the end date` : "Pick the start date, then the end date") : "";

  return <div className={styles.editor}>
    {field.operators?.length ? <OperatorPicker field={field} value={draft.operator} onChange={operator => onDraft({ operator })} /> : null}
    {date ? <div className={styles.calendar}>
      <Calendar value={draft.date ? fromIso(draft.date) : undefined} month={month} onMonthChange={setMonth} onChange={chooseDay} showToday={false} />
      <AnimatePresence initial={false}>
        {range && <motion.div key="range" className={styles.rangeSlot} {...(reduced ? {} : collapse)}><p className={styles.note} role="status">{status_}</p></motion.div>}
      </AnimatePresence>
    </div> : text ? <div className={styles.search}>
      <SearchField label={field.label} hideLabel value={draft.text} onValueChange={value => onDraft({ text: value })} placeholder={field.label}
        onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); onComplete(draft, true); } }} />
    </div> : <>
      {searchable && <div className={styles.search}>
        <SearchField label={`Search ${field.label.toLowerCase()}`} hideLabel value={query} onValueChange={setQuery} placeholder={`Search ${field.label.toLowerCase()}`} loading={status === "loading" && !!field.loadOptions}
          onKeyDown={event => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (rows[0]) pick(rows[0], true);
          }} />
      </div>}
      {status === "error"
        ? <div className={styles.note} role="alert"><span>Could not load options</span><Button size="xs" variant="secondary" type="button" onClick={retry}>Try again</Button></div>
        : status === "loading" && !options.length
          ? <div className={styles.skeleton} role="status" aria-label="Loading options"><span /><span /><span /></div>
          : rows.length
            // Old choices stay readable and dimmed while a newer search is on its way.
            ? <div className={styles.results} data-stale={status === "loading" || undefined}><MenuList rows={rows} labelledBy={labelledBy} label={labelledBy ? undefined : field.label} radio multi={multi} onChoose={pick} onBack={onBack} /></div>
            : <p className={styles.note} role="status">No matching options</p>}
    </>}
  </div>;
}
