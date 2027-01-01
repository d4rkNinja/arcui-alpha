"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { Button } from "../../actions/button/button";

import { Fragment, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode, RefObject } from "react";
import { Icon } from "../../../utilities/arc/icons";
import { ArrowDown01Icon, ArrowUp02Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence, animate, motion, useMotionValue, type Transition, type Variants } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { collapse } from "../../../design-system/motion/presets";
import { useRowFlow } from "./row-flow";
import { Pagination } from "../../navigation/pagination/pagination";
import styles from "./sortable-data-table.module.css";

export type SortDirection = "asc" | "desc";
export type SortState = { key: string; direction: SortDirection };

export type DataColumn<T> = {
  key: string;
  label: string;
  sortable?: boolean;
  render?: (value: unknown, row: T) => ReactNode;
  /** Right-aligns the column with tabular numerals. Detected when every value is a number. */
  numeric?: boolean;
  /** Fixed width such as 120 or "20%". Other columns are measured once and held, so sorting never reflows them. */
  width?: number | string;
};

export type SortableDataTableProps<T extends Record<string, unknown>> = {
  rows: T[];
  columns: DataColumn<T>[];
  rowKey: keyof T | ((row: T) => string);
  caption?: string;
  emptyMessage?: string;
  /** Sort applied on the first render. */
  defaultSort?: SortState;
  onSortChange?: (sort: SortState) => void;
  /** Adds a checkbox column, row click selection, and a count line with a clear action. */
  selectable?: boolean;
  selectedKeys?: string[];
  defaultSelectedKeys?: string[];
  onSelectionChange?: (keys: string[]) => void;
  /** Noun for the count line, as in "6 projects". */
  itemName?: { one: string; other: string };
  /** Actions for the selected rows, shown in the heading (or the footer bar) while anything is selected. */
  bulkActions?: (keys: string[]) => ReactNode;
  /** Caps the height of the table. The header stays put while rows scroll under it. */
  maxHeight?: number | string;
  /** Shows placeholder rows while the data is on its way. */
  loading?: boolean;
  /** A heading inside the table's surface. With it, the count and the selection actions live in the heading and there is no footer bar. */
  title?: ReactNode;
  /** A short note after the count under the title. */
  description?: ReactNode;
  /** A row of filters or search under the heading. Filter `rows` yourself; the table moves what stays. */
  toolbar?: ReactNode;
  /** Content shown under a row when its disclosure button is opened. Adds the button column. */
  renderDetail?: (row: T) => ReactNode;
  /** Rows per page. Leave empty to show every row. */
  pageSize?: number;
};

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const isEmpty = (value: unknown) => value == null || value === "";
const comparable = (value: unknown) => value instanceof Date ? value.getTime() : value;
const blur = (px: number) => `blur(${px}px)`;
const enter: Transition = { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] };
const leave: Transition = { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] };
const instant: Transition = { duration: 0 };
/** Changing text rises in from the side it is moving toward and lifts away on the other. */
const rise: Variants = {
  enter: (direction: number) => ({ opacity: 0, y: `${.3 * direction}em`, filter: blur(motionTokens.blur.soft) }),
  shown: { opacity: 1, y: "0em", filter: blur(0), transition: enter },
  gone: (direction: number) => ({ opacity: 0, y: `${-.3 * direction}em`, filter: blur(motionTokens.blur.subtle), transition: leave }),
};
/** Reduced motion keeps the same properties as rise (no travel, no blur) so the server and a reduced-motion client render identical styles. */
const fade: Variants = { enter: { opacity: 0, y: "0em", filter: blur(0) }, shown: { opacity: 1, y: "0em", filter: blur(0), transition: instant }, gone: { opacity: 0, y: "0em", filter: blur(0), transition: instant } };
/** Check and dash share three points, so the header box morphs between all and some. */
const checkPath = "M4.25 9.25 L7.25 12.25 L13.75 5.75";
const dashPath = "M4.75 9 L9 9 L13.25 9";

/** Text that changes in place. The slot eases to the new width, so the words beside it never jump. */
function Swap({ value, direction, reduced, className }: { value: string; direction: number; reduced: boolean; className?: string }) {
  const inner = useRef<HTMLSpanElement>(null);
  const width = useMotionValue<number | string>("auto");
  useLayoutEffect(() => {
    const node = inner.current;
    if (!node) return;
    let settled = false;
    const measure = () => {
      // The layout width, not the painted box: inside a scaled preview or an entering dialog the box is smaller than the
      // words, which would squeeze them into each other.
      const next = parseFloat(getComputedStyle(node).width) || node.offsetWidth;
      if (settled && !reduced) animate(width, next, motionTokens.spring.morph); else width.jump(next);
      settled = true;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [reduced, width]);
  return <motion.span className={[styles.swap, className].filter(Boolean).join(" ")} style={{ width }}>
    <span ref={inner} className={styles.swapInner}>
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.span key={value} className={styles.swapText} custom={direction} variants={reduced ? fade : rise} initial="enter" animate="shown" exit="gone">{value}</motion.span>
      </AnimatePresence>
    </span>
  </motion.span>;
}

/** The arrow fades in where a column becomes sorted and flips on a spring when the direction changes. */
function SortGlyph({ active, descending, reduced }: { active: boolean; descending: boolean; reduced: boolean }) {
  const rotate = useMotionValue(descending ? 180 : 0);
  const seen = useRef({ active, hiddenAt: -Infinity });
  useLayoutEffect(() => {
    const state = seen.current;
    if (active) {
      // Turn only while the arrow is visible; a freshly shown arrow starts pointing the right way.
      const visible = state.active || performance.now() - state.hiddenAt < 160;
      if (visible && !reduced) animate(rotate, descending ? 180 : 0, motionTokens.spring.snappy);
      else rotate.jump(descending ? 180 : 0);
    } else if (state.active) state.hiddenAt = performance.now();
    state.active = active;
  }, [active, descending, reduced, rotate]);
  const transition: Transition = reduced ? instant : active ? { opacity: enter, filter: enter, scale: motionTokens.spring.snappy } : { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] };
  return <span className={styles.sortIcon} aria-hidden="true">
    <Icon icon={ArrowUp02Icon} className={styles.sortHint} />
    <motion.span className={styles.sortArrow} style={{ rotate }} initial={false} animate={active ? { opacity: 1, scale: 1, filter: blur(0) } : { opacity: 0, scale: .6, filter: blur(motionTokens.blur.subtle) }} transition={transition}><Icon icon={ArrowUp02Icon} /></motion.span>
  </span>;
}

function SelectBox({ checked, mixed = false, label, nav, reduced, onToggle, inputRef }: { checked: boolean; mixed?: boolean; label: string; nav: "head" | "row"; reduced: boolean; onToggle: (extend: boolean) => void; inputRef?: RefObject<HTMLInputElement | null> }) {
  const local = useRef<HTMLInputElement>(null);
  const ref = inputRef ?? local;
  const on = checked || mixed;
  useLayoutEffect(() => { if (ref.current) ref.current.indeterminate = mixed; }, [mixed, ref]);
  const opacity: Transition = { duration: on ? motionTokens.duration.instant : motionTokens.duration.fast, ease: [...motionTokens.ease.standard] };
  return <label className={styles.selectHit}>
    <input ref={ref} type="checkbox" className={styles.selectInput} checked={checked} aria-label={label} data-nav={nav} onChange={event => onToggle((event.nativeEvent as MouseEvent).shiftKey === true)} />
    <span className={styles.selectBox} data-on={on || undefined} aria-hidden="true">
      <motion.span className={styles.selectFill} initial={false} animate={{ opacity: on ? 1 : 0, scale: on ? 1 : .6 }} transition={reduced ? { duration: 0 } : { scale: motionTokens.spring.snappy, opacity }} />
      <svg className={styles.selectMark} viewBox="0 0 18 18" fill="none" focusable="false">
        <motion.path initial={false} animate={{ d: mixed ? dashPath : checkPath, pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }} transition={reduced ? { duration: 0 } : { d: motionTokens.spring.morph, pathLength: motionTokens.spring.snappy, opacity }} stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  </label>;
}

export function SortableDataTable<T extends Record<string, unknown>>({ rows, columns, rowKey, caption = "Data table", emptyMessage = "No rows to show", defaultSort, onSortChange, selectable = false, selectedKeys, defaultSelectedKeys, onSelectionChange, itemName = { one: "row", other: "rows" }, bulkActions, maxHeight, loading = false, title, description, toolbar, renderDetail, pageSize }: SortableDataTableProps<T>) {
  const reduced = useReducedMotion() ?? false;
  const tableRef = useRef<HTMLTableElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const anchor = useRef<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const detailId = useId();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [requestedPage, setPage] = useState(1);
  const [sort, setSort] = useState<SortState | null>(defaultSort ?? null);
  const [announcement, setAnnouncement] = useState("");
  const [internalSelection, setInternalSelection] = useState<string[]>(defaultSelectedKeys ?? []);
  const selection = useMemo(() => new Set(selectedKeys ?? internalSelection), [internalSelection, selectedKeys]);

  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    return rows.map((row, index) => ({ row, index })).sort((a, b) => {
      const left = comparable(a.row[sort.key]);
      const right = comparable(b.row[sort.key]);
      // Empty values stay at the bottom in both directions.
      if (isEmpty(left) || isEmpty(right)) return isEmpty(left) === isEmpty(right) ? a.index - b.index : isEmpty(left) ? 1 : -1;
      const result = typeof left === "number" && typeof right === "number" ? left - right : collator.compare(String(left), String(right));
      return (sort.direction === "asc" ? result : -result) || a.index - b.index;
    }).map(entry => entry.row);
  }, [rows, sort]);

  const numeric = useMemo(() => new Set(columns.filter(column => column.numeric ?? (rows.some(row => typeof row[column.key] === "number") && rows.every(row => typeof row[column.key] === "number" || isEmpty(row[column.key])))).map(column => column.key)), [columns, rows]);
  const getRowKey = (row: T) => String(typeof rowKey === "function" ? rowKey(row) : row[rowKey]);
  const keys = sortedRows.map(getRowKey);
  const selectedCount = keys.filter(key => selection.has(key)).length;
  const allSelected = keys.length > 0 && selectedCount === keys.length;
  const paged = Boolean(pageSize && pageSize > 0);
  const pageCount = paged ? Math.max(1, Math.ceil(keys.length / pageSize!)) : 1;
  const page = Math.min(requestedPage, pageCount);
  const first = paged ? (page - 1) * pageSize! : 0;
  const shownRows = paged ? sortedRows.slice(first, first + pageSize!) : sortedRows;
  const shownKeys = paged ? keys.slice(first, first + pageSize!) : keys;
  const spanAll = columns.length + (selectable ? 1 : 0) + (renderDetail ? 1 : 0);
  useRowFlow(tableRef, scrollerRef, loading ? [] : shownKeys, page, sort ? `${sort.key}:${sort.direction}` : "", loading, reduced);

  // Measure the natural column widths once, then hold them with a fixed layout so nothing reflows while rows move.
  const signature = [selectable ? "select" : "", ...columns.map(column => column.key)].join("\u0000");
  const [locked, setLocked] = useState<{ signature: string; widths: Record<string, number> } | null>(null);
  const widths = locked?.signature === signature ? locked.widths : null;
  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!table || widths || loading) return;
    const measure = () => {
      const total = table.getBoundingClientRect().width;
      if (!total || getComputedStyle(table).display !== "table") return false;
      const next: Record<string, number> = {};
      table.querySelectorAll<HTMLElement>("thead th[data-key]").forEach(cell => { next[cell.dataset.key ?? ""] = cell.getBoundingClientRect().width / total * 100; });
      setLocked({ signature, widths: next });
      return true;
    };
    if (measure()) return;
    const observer = new ResizeObserver(() => { if (measure()) observer.disconnect(); });
    observer.observe(table);
    return () => observer.disconnect();
  }, [loading, signature, widths]);

  const shownCount = selectedCount || keys.length;
  const noun = selectedCount ? "selected" : keys.length === 1 ? itemName.one : itemName.other;
  const [lastCount, setLastCount] = useState(shownCount);
  const [countDirection, setCountDirection] = useState(1);
  if (shownCount !== lastCount) { setLastCount(shownCount); setCountDirection(shownCount > lastCount ? 1 : -1); }

  function sortBy(column: DataColumn<T>) {
    const next: SortState = { key: column.key, direction: sort?.key === column.key && sort.direction === "asc" ? "desc" : "asc" };
    setSort(next);
    setPage(1);
    onSortChange?.(next);
    setAnnouncement(`Sorted by ${column.label}, ${next.direction === "asc" ? "ascending" : "descending"}`);
  }

  function commit(next: Set<string>) {
    const list = keys.filter(key => next.has(key));
    if (selectedKeys === undefined) setInternalSelection(list);
    onSelectionChange?.(list);
    setAnnouncement(list.length ? `${list.length} of ${keys.length} selected` : "Selection cleared");
  }

  function toggleRow(key: string, extend: boolean) {
    const next = new Set(selection);
    const checked = !selection.has(key);
    const from = extend && anchor.current ? keys.indexOf(anchor.current) : -1;
    const to = keys.indexOf(key);
    (from < 0 ? [key] : keys.slice(Math.min(from, to), Math.max(from, to) + 1)).forEach(item => checked ? next.add(item) : next.delete(item));
    anchor.current = key;
    commit(next);
  }

  function clearSelection() {
    commit(new Set());
    selectAllRef.current?.focus();
  }

  function onRowClick(event: ReactMouseEvent<HTMLTableRowElement>, key: string) {
    if (!selectable || (event.target as HTMLElement).closest("a, button, input, label, select, textarea, [role='button'], [contenteditable='true']") || window.getSelection()?.toString()) return;
    toggleRow(key, event.shiftKey);
    // Keep the keyboard path where the pointer left off, so arrows continue from this row.
    event.currentTarget.querySelector<HTMLInputElement>("input[type='checkbox']")?.focus({ preventScroll: true });
  }

  /** Arrows walk the header controls and the row checkboxes; Escape clears the selection. */
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (event.key === "Escape" && selectedCount) {
      event.preventDefault();
      event.stopPropagation();
      if (target.dataset.clear !== undefined) clearSelection(); else commit(new Set());
      return;
    }
    const nav = target.dataset.nav;
    if (!nav) return;
    const list = (name: string) => [...event.currentTarget.querySelectorAll<HTMLElement>(`[data-nav="${name}"]`)];
    const items = list(nav);
    const index = items.indexOf(target);
    const steps: Record<string, [HTMLElement[], number]> = nav === "head"
      ? { ArrowRight: [items, index + 1], ArrowLeft: [items, index - 1], Home: [items, 0], End: [items, items.length - 1], ...(target === selectAllRef.current ? { ArrowDown: [list("row"), 0] } : {}) }
      : { ArrowDown: [items, index + 1], ArrowUp: index === 0 && selectAllRef.current ? [[selectAllRef.current], 0] : [items, index - 1], Home: [items, 0], End: [items, items.length - 1] };
    const step = steps[event.key];
    const next = step?.[0][step[1]];
    if (!next) return;
    event.preventDefault();
    next.focus();
  }

  const count = <>
    <span className={styles.srOnly}>{shownCount.toLocaleString("en-US")} {noun}</span>
    <span className={styles.count} data-active={selectedCount > 0 || undefined} aria-hidden="true">
      <Swap className={styles.number} value={shownCount.toLocaleString("en-US")} direction={countDirection} reduced={reduced} />
      {/* A real space, so the words stay apart however the line is laid out, scaled or copied. */}
      {' '}
      <Swap value={noun} direction={selectedCount ? 1 : -1} reduced={reduced} />
    </span>
  </>;
  function toggleDetail(key: string) {
    setOpen(previous => {
      const next = new Set(previous);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  const actions = selectedCount ? <>
    {bulkActions?.(keys.filter(key => selection.has(key)))}
    <Button type="button" size="sm" variant="ghost" data-clear="" onClick={clearSelection}>Clear selection</Button>
  </> : null;

  return <div className={styles.wrapper} onKeyDown={onKeyDown} aria-busy={loading || undefined}>
    {title || toolbar ? <div className={styles.top}>
      {title ? <div className={styles.heading}>
        <strong>{title}</strong>
        <span className={styles.summary}>{loading ? <span>Loading</span> : count}{' '}{description ? <span className={styles.note}>{description}</span> : null}</span>
      </div> : null}
      <AnimatePresence initial={false}>
        {actions && title ? <motion.div key="actions" className={styles.headActions} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0, transition: reduced ? instant : leave }} transition={reduced ? instant : motionTokens.spring.smooth}>
          <div className={styles.actions}>{actions}</div>
        </motion.div> : null}
      </AnimatePresence>
      {toolbar ? <div className={styles.toolbar}>{toolbar}</div> : null}
    </div> : null}
    <div ref={scrollerRef} className={styles.scroller} style={maxHeight === undefined ? undefined : { maxHeight }} data-capped={maxHeight === undefined ? undefined : ""}>
      <table ref={tableRef} role="table" className={styles.table} data-fixed={widths ? "" : undefined} data-selectable={selectable || undefined} data-expandable={renderDetail ? "" : undefined}>
        <caption>{caption}</caption>
        <colgroup>
          {selectable ? <col className={styles.selectCol} /> : null}
          {columns.map((column, index) => <col key={column.key} style={{ width: column.width !== undefined ? (typeof column.width === "number" ? `${column.width}px` : column.width) : widths && index > 0 ? `${widths[column.key]}%` : undefined }} />)}
          {renderDetail ? <col className={styles.expandCol} /> : null}
        </colgroup>
        <thead role="rowgroup"><tr role="row">
          {selectable ? <th scope="col" role="columnheader" className={styles.selectCell}><SelectBox inputRef={selectAllRef} checked={allSelected} mixed={selectedCount > 0 && !allSelected} label="Select all rows" nav="head" reduced={reduced} onToggle={() => commit(allSelected ? new Set() : new Set(keys))} /></th> : null}
          {columns.map((column, index) => {
            const active = sort?.key === column.key;
            const sortable = column.sortable !== false;
            return <th key={column.key} scope="col" role="columnheader" data-key={column.key} data-primary={index === 0 || undefined} data-sorted={active || undefined} data-numeric={numeric.has(column.key) || undefined} data-sortable={sortable || undefined} aria-sort={!sortable ? undefined : active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}>
              {sortable ? <button className={styles.sortButton} type="button" data-nav="head" onClick={() => sortBy(column)} aria-label={`Sort by ${column.label}${active ? `, currently ${sort.direction === "asc" ? "ascending" : "descending"}` : ""}`}>
                <span className={styles.sortInner}><span>{column.label}</span><SortGlyph active={active} descending={active && sort.direction === "desc"} reduced={reduced} /></span>
              </button> : column.label}
            </th>;
          })}
          {renderDetail ? <th scope="col" role="columnheader" className={styles.expandCell}><span className={styles.srOnly}>Details</span></th> : null}
        </tr></thead>
        <tbody role="rowgroup">{loading ? Array.from({ length: paged ? pageSize! : 5 }, (_, row) => <tr key={`skeleton-${row}`} role="row" data-skeleton="" aria-hidden="true">
          {selectable ? <td role="cell" className={styles.selectCell}><span className={styles.skeleton} data-box="" /></td> : null}
          {columns.map((column, index) => <td key={column.key} role="cell" data-primary={index === 0 || undefined} data-numeric={numeric.has(column.key) || undefined}><span className={styles.skeleton} style={{ width: `${46 + ((row * 3 + index * 7) % 5) * 9}%` }} /></td>)}
          {renderDetail ? <td role="cell" className={styles.expandCell} /> : null}
        </tr>) : shownRows.length ? <>{shownRows.map((row, index) => {
          const key = shownKeys[index]!;
          const selected = selectable && selection.has(key);
          const expanded = Boolean(renderDetail) && open.has(key);
          const name = String(row[columns[0]?.key as string] ?? key);
          const id = `${detailId}-${key.replace(/\W+/g, "-")}`;
          return <Fragment key={key}>
            <tr role="row" data-key={key} data-row={key} data-selected={selected || undefined} data-open={expanded || undefined} onClick={event => onRowClick(event, key)} onMouseDown={event => { if (selectable && event.shiftKey) event.preventDefault(); }}>
              {selectable ? <td role="cell" className={styles.selectCell}><SelectBox checked={selected} label={`Select ${name}`} nav="row" reduced={reduced} onToggle={extend => toggleRow(key, extend)} /></td> : null}
              {columns.map((column, columnIndex) => <td key={column.key} role="cell" data-label={column.label} data-primary={columnIndex === 0 || undefined} data-sorted={sort?.key === column.key || undefined} data-numeric={numeric.has(column.key) || undefined}>{column.render ? column.render(row[column.key], row) : String(row[column.key] ?? "–")}</td>)}
              {renderDetail ? <td role="cell" className={styles.expandCell}><Button type="button" variant="ghost" size="sm" iconOnly data-nav="detail" aria-expanded={expanded} aria-controls={expanded ? id : undefined} aria-label={`Details for ${name}`} onClick={() => toggleDetail(key)}><Icon icon={ArrowDown01Icon} className={styles.chevron} /></Button></td> : null}
            </tr>
            {renderDetail ? <AnimatePresence initial={false}>
              {expanded ? <tr key="detail" role="row" className={styles.detailRow} data-row={key}><td role="cell" className={styles.detailCell} colSpan={spanAll}>
                <motion.div id={id} className={styles.detailClip} {...collapse} {...(reduced ? { initial: false, transition: instant } : null)}><div className={styles.detail}>{renderDetail(row)}</div></motion.div>
              </td></tr> : null}
            </AnimatePresence> : null}
          </Fragment>;
        })}
        {/* The last page keeps the height of a full one, so the page buttons stay under the pointer. */}
        {pageCount > 1 ? Array.from({ length: pageSize! - shownRows.length }, (_, index) => <tr key={`filler-${index}`} role="presentation" className={styles.filler} aria-hidden="true"><td colSpan={spanAll} /></tr>) : null}
        </> : <tr role="row"><td role="cell" className={styles.empty} colSpan={spanAll}>{emptyMessage}</td></tr>}</tbody>
      </table>
    </div>
    {selectable && !title ? <div className={styles.footer} data-active={selectedCount > 0 || undefined}>
      {count}
      <AnimatePresence initial={false}>
        {actions ? <motion.div key="actions" className={styles.actions} initial={reduced ? false : { opacity: 0, y: motionTokens.distance.sm }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: reduced ? instant : leave }} transition={reduced ? instant : motionTokens.spring.snappy}>{actions}</motion.div> : null}
      </AnimatePresence>
    </div> : null}
    {pageCount > 1 && !loading ? <div className={styles.pager}>
      <Pagination page={page} pageCount={pageCount} onPageChange={setPage} total={keys.length} pageSize={pageSize} label={`${caption} pages`} />
    </div> : null}
    <p className={styles.srOnly} role="status">{announcement}</p>
  </div>;
}

export default SortableDataTable;
