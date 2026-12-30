"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { distance, iconSize } from "../../../design-system/tokens/tokens";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { AnimatePresence, animate, motion, useMotionValue } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { useTimeout } from "../../../hooks/use-timers";
import type { ValueAnimationTransition, Variants } from "motion/react";
import { ArrowLeft01Icon, ArrowRight01Icon, CommandIcon, Search01Icon, Cancel01Icon, Eraser01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Button } from "../../../components/actions/button/button";
import { Kbd } from "../../../components/data-display/kbd/kbd";
import { Icon } from "../../../utilities/arc/icons";
import { defocus, pop, swap, transitions } from "../../../design-system/motion/presets";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { cx } from "../../../utilities/cx";
import styles from "./command-palette.module.css";

export interface CommandItem {
  id: string;
  label: string;
  description?: string;
  group?: string;
  keywords?: string[];
  icon?: ReactNode;
  shortcut?: string;
  /** A second page of choices. Choosing this command opens it inside the palette. */
  children?: CommandItem[];
  /** What Enter does, shown in the footer while the command is highlighted. */
  verb?: string;
}
export interface CommandPaletteProps {
  items: CommandItem[];
  placeholder?: string;
  /** Called with the chosen command. For a command chosen on a second page, `parent` is the command that opened it. */
  onSelect?: (item: CommandItem, parent?: CommandItem) => void;
  onClose?: () => void;
  label?: string;
  /** Focus the search field on mount, for a palette that opens on demand. */
  autoFocus?: boolean;
}

type Range = [start: number, end: number];
interface Ranked { item: CommandItem; score: number; ranges: Range[]; order: number }

/** The first index where `word` starts a word of `text`, or -1. */
function wordStart(text: string, word: string) {
  for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + 1)) if (at === 0 || !/[\p{L}\p{N}]/u.test(text.charAt(at - 1))) return at;
  return -1;
}
/** Letters typed in order, starting at a word, within a short span: "dup pr" finds "Duplicate project", "shpr" finds "Share project". */
function subsequence(text: string, word: string): Range[] | null {
  if (word.length < 2) return null;
  for (let start = text.indexOf(word.charAt(0)); start !== -1; start = text.indexOf(word.charAt(0), start + 1)) {
    if (start > 0 && /[\p{L}\p{N}]/u.test(text.charAt(start - 1))) continue;
    const ranges: Range[] = [[start, start + 1]];
    let at = start;
    for (let i = 1; i < word.length && at !== -1; i++) {
      at = text.indexOf(word.charAt(i), at + 1);
      if (at === -1) break;
      const last = ranges[ranges.length - 1];
      if (last && last[1] === at) last[1] = at + 1; else ranges.push([at, at + 1]);
    }
    if (at !== -1 && at - start < word.length * 3) return ranges;
  }
  return null;
}
/** Scores one search word: the label counts most and a prefix ranks first. Descriptions and keywords match only at a word start, so "test" never finds "latest". */
function scoreWord(item: CommandItem, label: string, word: string): { score: number; ranges: Range[] } | null {
  const inLabel = wordStart(label, word);
  if (inLabel === 0) return { score: 100, ranges: [[0, word.length]] };
  if (inLabel > 0) return { score: 80, ranges: [[inLabel, inLabel + word.length]] };
  const inside = word.length >= 3 ? label.indexOf(word) : -1;
  if (inside > 0) return { score: 50, ranges: [[inside, inside + word.length]] };
  if (item.keywords?.some(keyword => wordStart(keyword.toLowerCase(), word) !== -1)) return { score: 40, ranges: [] };
  if (item.description && wordStart(item.description.toLowerCase(), word) !== -1) return { score: 25, ranges: [] };
  const loose = subsequence(label, word);
  return loose ? { score: 10, ranges: loose } : null;
}
/** Every word of the query has to match somewhere; the best matches come first, ties keep the order they were given in. */
function rank(items: CommandItem[], query: string): Ranked[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items.map((item, order) => ({ item, score: 0, ranges: [], order }));
  const ranked: Ranked[] = [];
  items.forEach((item, order) => {
    const label = item.label.toLowerCase();
    let score = 0;
    const ranges: Range[] = [];
    for (const word of words) {
      const match = scoreWord(item, label, word);
      if (!match) return;
      score += match.score;
      ranges.push(...match.ranges);
    }
    ranked.push({ item, score, ranges, order });
  });
  return ranked.sort((a, b) => b.score - a.score || a.order - b.order);
}
/** The label with its matched letters marked. */
function Highlighted({ text, ranges }: { text: string; ranges: Range[] }) {
  if (!ranges.length) return text;
  const marked = new Array<boolean>(text.length).fill(false);
  for (const [start, end] of ranges) for (let i = start; i < end; i++) marked[i] = true;
  const parts: ReactNode[] = [];
  for (let i = 0; i < text.length;) {
    let end = i;
    while (end < text.length && marked[end] === marked[i]) end++;
    parts.push(marked[i] ? <mark key={i} className={styles.match}>{text.slice(i, end)}</mark> : text.slice(i, end));
    i = end;
  }
  return parts;
}
/** "⌘ K" or "Shift+D" becomes one keycap per key. */
const keysOf = (shortcut: string) => shortcut.split(/\s+|\+(?=.)/).filter(Boolean);

/** Pages slide the way you are going. A direction of 0 (keyboard) swaps them at once. */
const pageVariants: Variants = {
  enter: (direction: number) => (direction ? { opacity: 0, x: distance.lg * direction } : { opacity: 1, x: 0 }),
  shown: (direction: number) => ({ opacity: 1, x: 0, transition: direction ? transitions.page : { duration: 0 } }),
  exit: (direction: number) => ({ opacity: 0, x: -distance.lg * direction, transition: direction ? transitions.exit : { duration: 0 } }),
};

export function CommandPalette({ items, placeholder = "Search commands", onSelect, onClose, label = "Command palette", autoFocus = false }: CommandPaletteProps) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [pageId, setPageId] = useState<string | null>(null);
  const [direction, setDirection] = useState(0);
  const [done, setDone] = useState<{ label: string; count: number } | null>(null);
  const [listHeight, setListHeight] = useState<number | "auto">("auto");
  const reduced = useReducedMotion();
  const later = useTimeout();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const lastPointer = useRef({ x: -1, y: -1 });
  const highlightShown = useRef(false);
  /** How the highlight travels to the next active row: gliding after the pointer, a short exact slide for one arrow step, or landing at once. */
  const travel = useRef<"glide" | "step" | "jump">("glide");
  const highlightY = useMotionValue(0);
  const highlightHeight = useMotionValue(0);
  const highlightOpacity = useMotionValue(0);
  const page = items.find(item => item.id === pageId && item.children);
  const source = page?.children ?? items;
  // Groups follow their best match, and the list reads top to bottom in that order, so arrow keys walk what you see.
  const { groupedItems, filtered, rangesById } = useMemo(() => {
    const grouped = new Map<string, Ranked[]>();
    for (const entry of rank(source, query)) {
      const group = entry.item.group ?? "Actions";
      grouped.set(group, [...(grouped.get(group) ?? []), entry]);
    }
    const flat: CommandItem[] = [];
    const groups = [...grouped.entries()].map(([group, entries]) => [group, entries.map(({ item }) => ({ item, index: flat.push(item) - 1 }))] as const);
    return { groupedItems: groups, filtered: flat, rangesById: new Map([...grouped.values()].flat().map(entry => [entry.item.id, entry.ranges])) };
  }, [source, query]);
  // The first result is active until the pointer or the arrow keys pick another, so Enter always has a target.
  const safeActiveIndex = filtered.length ? Math.min(activeIndex ?? 0, filtered.length - 1) : -1;
  const active = filtered[safeActiveIndex];
  const activeId = active?.id;
  const domId = (id: string) => `${inputId}-${page?.id ?? "root"}-${id}`;

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  useEffect(() => {
    const focusShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener("keydown", focusShortcut);
    return () => document.removeEventListener("keydown", focusShortcut);
  }, []);

  // The results frame follows the list height, so filtering closes or opens the gap instead of snapping.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const observer = new ResizeObserver(([entry]) => setListHeight(Math.round(entry?.borderBoxSize?.[0]?.blockSize ?? list.offsetHeight)));
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  // One highlight follows the active result: it glides for the pointer and for single arrow steps, lands at once after typing, wrapping or a page change, and fades in when it first appears.
  const activeDomId = activeId ? domId(activeId) : null;
  useLayoutEffect(() => {
    const node = activeDomId ? document.getElementById(activeDomId) : null;
    if (!node) {
      highlightShown.current = false;
      animate(highlightOpacity, 0, { duration: reduced ? 0 : motionTokens.duration.instant });
      return;
    }
    const move: ValueAnimationTransition<number> = !highlightShown.current || reduced || travel.current === "jump" ? { duration: 0 } : travel.current === "step" ? motionTokens.spring.precise : motionTokens.spring.snappy;
    // Rows sit inside positioned groups, so their offset is summed up to the list (layout transforms stay out of it).
    let top = 0;
    for (let element: HTMLElement | null = node; element && element !== listRef.current; element = element.offsetParent as HTMLElement | null) top += element.offsetTop + (element === node ? 0 : element.clientTop);
    animate(highlightY, top, move);
    animate(highlightHeight, node.offsetHeight, move);
    animate(highlightOpacity, 1, { duration: reduced ? 0 : motionTokens.duration.instant });
    highlightShown.current = true;
    // Inert catalogue previews must never scroll the surrounding page.
    if (!node.closest("[inert]")) node.scrollIntoView({ block: "nearest" });
  }, [activeDomId, filtered, reduced, highlightY, highlightHeight, highlightOpacity]);

  function reset() {
    setQuery("");
    setActiveIndex(null);
  }
  function open(item: CommandItem, byKeyboard: boolean) {
    travel.current = "jump";
    setDirection(byKeyboard || reduced ? 0 : 1);
    setPageId(item.id);
    setDone(null);
    reset();
  }
  function back(byKeyboard: boolean) {
    if (!page) return;
    travel.current = "jump";
    setDirection(byKeyboard || reduced ? 0 : -1);
    setPageId(null);
    setQuery("");
    setActiveIndex(Math.max(0, rank(items, "").findIndex(entry => entry.item.id === page.id)));
  }
  function choose(item: CommandItem, byKeyboard: boolean) {
    if (item.children?.length) {
      open(item, byKeyboard);
    } else {
      onSelect?.(item, page);
      setDone(current => ({ label: page ? `${page.label}: ${item.label}` : item.label, count: (current?.count ?? 0) + 1 }));
      later(() => setDone(null), 2600);
      travel.current = "jump";
      setDirection(0);
      setPageId(null);
      reset();
    }
    inputRef.current?.focus();
  }
  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    // One step slides; wrapping from end to end, Home and End land at once, so the mark never streaks across the list.
    if (event.key === "Home" || event.key === "End") travel.current = "jump";
    if (event.key === "ArrowDown") travel.current = safeActiveIndex + 1 < filtered.length ? "step" : "jump";
    if (event.key === "ArrowUp") travel.current = safeActiveIndex > 0 ? "step" : "jump";
    if (event.key === "ArrowDown") { event.preventDefault(); setActiveIndex((safeActiveIndex + 1) % Math.max(filtered.length, 1)); }
    if (event.key === "ArrowUp") { event.preventDefault(); setActiveIndex((safeActiveIndex - 1 + filtered.length) % Math.max(filtered.length, 1)); }
    if (event.key === "Home" && !query) { event.preventDefault(); setActiveIndex(0); }
    if (event.key === "End" && !query) { event.preventDefault(); setActiveIndex(Math.max(filtered.length - 1, 0)); }
    // Right opens a second page from the end of the query; Left and Backspace on an empty query go back.
    if (event.key === "ArrowRight" && active?.children && event.currentTarget.selectionStart === query.length) { event.preventDefault(); open(active, true); }
    if ((event.key === "Backspace" || event.key === "ArrowLeft") && !query && page) { event.preventDefault(); back(true); }
    if (event.key === "Enter" && active) { event.preventDefault(); choose(active, true); }
    if (event.key === "Escape") {
      event.preventDefault();
      if (query) reset();
      else if (page) back(true);
      else onClose?.();
    }
  }

  const verb = active?.verb ?? (active?.children ? "Open" : "Run");

  return <motion.div className={styles.palette} initial={reduced ? false : { opacity: 0, y: distance.sm, filter: defocus() }} animate={{ opacity: 1, y: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } }} transition={reduced ? { duration: 0 } : { default: motionTokens.spring.snappy, opacity: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.enter] } }}>
    <div className={styles.searchRow}>
      {page
        ? <motion.button key={page.id} type="button" className={styles.crumb} aria-label={`Back from ${page.label}`} onClick={() => { back(false); inputRef.current?.focus(); }} {...(reduced || !direction ? {} : pop)}><Icon icon={ArrowLeft01Icon} size={iconSize.sm} /><span>{page.label}</span></motion.button>
        : <span className={styles.searchIcon}><Icon icon={Search01Icon} size={iconSize.lg} /></span>}
      <label className={styles.visuallyHidden} htmlFor={inputId}>{label}</label>
      {/* reuse-ok: chromeless combobox inside the palette frame; Input and SearchField add a visible label and field border */}
      <input ref={inputRef} id={inputId} role="combobox" aria-autocomplete="list" title={placeholder} aria-expanded="true" aria-controls={`${inputId}-results`} aria-activedescendant={activeId ? domId(activeId) : undefined} value={query} onChange={event => { travel.current = "jump"; setQuery(event.target.value); setActiveIndex(null); setDone(null); }} onKeyDown={handleKeyDown} placeholder={page ? `Search ${page.label.toLowerCase()}` : placeholder} autoComplete="off" spellCheck={false} />
      <Button iconOnly variant="ghost" size="sm" className={styles.clearButton} type="button" aria-label="Clear search" hidden={!query} onClick={() => { reset(); inputRef.current?.focus(); }}><Icon icon={Eraser01Icon} /></Button>
      {/* accessibility-fix: keep the visible Esc label inside the accessible name for WCAG 2.5.3. */}
      {onClose ? <Button size="sm" variant="ghost" className={styles.closeButton} type="button" aria-label="Esc to close command palette" onClick={onClose}><span className={styles.escape}>Esc</span><Icon icon={Cancel01Icon} className={styles.closeIcon} /></Button> : null}
      <Kbd size="sm" keys="mod+k" className={styles.commandKey} />
    </div>
    {/* Typing updates the rows in place at once; only the frame height follows, on the snappy spring, so nothing slides under the highlight. */}
    <motion.div className={styles.resultsFrame} initial={false} animate={{ height: listHeight }} transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}>
      <div ref={listRef} id={`${inputId}-results`} className={styles.results} role="listbox" aria-label={page ? `${page.label} choices` : "Command results"}>
        {/* reuse-ok: the highlight picks its travel per move (glide, exact step or instant); GlideHighlight cannot switch between them */}
        <motion.span className={styles.highlight} style={{ y: highlightY, height: highlightHeight, opacity: highlightOpacity }} aria-hidden="true" />
        <AnimatePresence mode="popLayout" initial={false} custom={direction}>
          <motion.div key={page?.id ?? "root"} className={styles.page} custom={direction} variants={pageVariants} initial="enter" animate="shown" exit="exit">
            {filtered.length ? groupedItems.map(([group, entries]) => <div className={styles.group} role="group" aria-label={group} key={group}>
              <span className={styles.groupHeading} aria-hidden="true">{group}</span>
              {/* reuse-ok: a listbox option is one full-width row with icon, copy and keys; Button centres one label */}
              {entries.map(({ item, index }) => <button key={item.id} id={domId(item.id)} className={cx(styles.result, index === safeActiveIndex && styles.activeResult)} type="button" role="option" tabIndex={-1} aria-selected={index === safeActiveIndex} onClick={event => choose(item, event.detail === 0)} onPointerMove={event => {
                // Ignore the synthetic moves browsers send while the list scrolls under a still pointer.
                if (event.clientX === lastPointer.current.x && event.clientY === lastPointer.current.y) return;
                lastPointer.current = { x: event.clientX, y: event.clientY };
                travel.current = "glide";
                if (index !== safeActiveIndex) setActiveIndex(index);
              }}>
                <span className={styles.itemIcon} aria-hidden="true">{item.icon ?? <Icon icon={CommandIcon} />}</span>
                <span className={styles.resultCopy}><span className={styles.resultLabel}><Highlighted text={item.label} ranges={rangesById.get(item.id) ?? []} /></span>{item.description && <span className={styles.resultDescription}>{item.description}</span>}</span>
                {item.shortcut && <Kbd size="sm" keys={keysOf(item.shortcut)} className={styles.shortcut} />}
                {item.children && <span className={styles.more} aria-hidden="true"><Icon icon={ArrowRight01Icon} size={iconSize.md} /></span>}
              </button>)}
            </div>) : <div className={styles.empty}>
              <span><Icon icon={Search01Icon} size={iconSize.lg} /></span>
              <strong>No results for “{query.trim()}”</strong>
              <small>Try a shorter word, or clear the search.</small>
              <Button size="sm" variant="secondary" type="button" onClick={() => { reset(); inputRef.current?.focus(); }}>Clear search</Button>
            </div>}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
    {/* Key hints are decoration for sighted keyboard users; the combobox roles already announce the same behaviour. */}
    <div className={styles.footer}>
      <AnimatePresence mode="popLayout" initial={false}>
        {done
          ? <motion.span key={`done-${done.count}`} className={styles.done} {...(reduced ? {} : swap(1))}><span className={styles.tick} aria-hidden="true"><Icon icon={Tick02Icon} size={iconSize.sm} /></span><span>{done.label}</span></motion.span>
          : <motion.span key="hints" className={styles.hints} aria-hidden="true" {...(reduced ? {} : swap(1))}>
              {active && <span><Kbd size="sm" keys="enter" />{verb}</span>}
              <span><Kbd size="sm" keys={["up", "down"]} />Move</span>
              {(query || page || onClose) && <span><Kbd size="sm" keys="esc" />{query ? "Clear" : page ? "Back" : "Close"}</span>}
            </motion.span>}
      </AnimatePresence>
      <span className={styles.count} aria-hidden="true">{filtered.length} {page ? (filtered.length === 1 ? "choice" : "choices") : filtered.length === 1 ? "command" : "commands"}</span>
    </div>
    <span className={styles.visuallyHidden} role="status" aria-live="polite">{done ? `Ran ${done.label}` : query.trim() ? filtered.length ? `${filtered.length} ${filtered.length === 1 ? "result" : "results"}` : "No results" : ""}</span>
  </motion.div>;
}

export default CommandPalette;
