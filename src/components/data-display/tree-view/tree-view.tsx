"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { delay, distance, duration, easing, iconSize } from "../../../design-system/tokens/tokens";
import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import type { Variants } from "motion/react";
import { flushSync } from "react-dom";
import { ArrowRight01Icon, File02Icon, Folder01Icon, FolderOpenIcon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { GlideHighlight } from "../../../design-system/motion/indicator";
import styles from "./tree-view.module.css";

export interface TreeNode {
  id: string;
  label: string;
  children?: TreeNode[];
  icon?: ReactNode;
  /** A short mark at the end of the row, such as "Edited" or a file size. */
  meta?: ReactNode;
}

export interface TreeViewProps {
  nodes: TreeNode[];
  defaultExpandedIds?: string[];
  expandedIds?: string[];
  onExpandedChange?: (expandedIds: string[]) => void;
  onSelect?: (node: TreeNode) => void;
  "aria-label"?: string;
  /** Shows how many items a closed folder holds. */
  showCount?: boolean;
  /** The row selected on the first render. */
  defaultSelectedId?: string;
  /** Drops the border and padding, for a tree that already sits inside a surface. */
  bare?: boolean;
  /** Turns on reordering among siblings: drag a row, or Alt with the arrow keys. Receives the whole tree in its new order. */
  onReorder?: (nodes: TreeNode[]) => void;
}

type VisibleNode = {
  node: TreeNode;
  depth: number;
  parentId?: string;
  position: number;
  setSize: number;
};

/** The tree with one child of `parentId` moved from one position to another. */
function moveNode(nodes: TreeNode[], parentId: string | undefined, from: number, to: number): TreeNode[] {
  const move = (list: TreeNode[]) => {
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
  };
  if (parentId === undefined) return move(nodes);
  return nodes.map(node => !node.children ? node : { ...node, children: node.id === parentId ? move(node.children) : moveNode(node.children, parentId, from, to) });
}

/** One sibling with everything open under it: the unit that moves during a drag. */
type Block = { rows: HTMLElement[]; top: number; height: number };
type Drag = { id: string; parentId?: string; from: number; to: number; pointer: number; startY: number; offset: number; blocks: Block[]; active: boolean; timer: number };

/** A row is 36px plus the 2px gap above it; both collapse together, so nothing snaps when a row leaves. */
const still = { duration: 0 } as const;
const fadeIn = { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.enter] } as const;
const fadeOut = { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } as const;
const blur = (px: number) => `blur(${px}px)`;
/** A toggle that adds or removes more rows than this happens at once: animating hundreds of heights drops frames. */
const BULK = 60;

function flatten(nodes: TreeNode[], expanded: ReadonlySet<string>, depth = 1, parentId?: string): VisibleNode[] {
  return nodes.flatMap((node, index) => [
    { node, depth, parentId, position: index + 1, setSize: nodes.length },
    ...(node.children && expanded.has(node.id) ? flatten(node.children, expanded, depth + 1, node.id) : []),
  ]);
}

function fileTone(label: string, classNames: Record<string, string>) {
  const name = label.toLowerCase();
  if (name.endsWith(".tsx") || name.endsWith(".ts")) return classNames.typescript;
  if (name.endsWith(".css")) return classNames.stylesheet;
  if (name.endsWith(".md")) return classNames.markdown;
  if (name.endsWith(".json")) return classNames.json;
  return classNames.file;
}

/** Same markup with or without reduced motion, so the server render always hydrates cleanly; only the transition changes. */
function FolderIcon({ open, reduced }: { open: boolean; reduced: boolean }) {
  return <AnimatePresence initial={false} mode="popLayout">
    <motion.span
      key={open ? "open" : "closed"}
      className={styles.folderGlyph}
      initial={reduced ? false : { opacity: 0, scale: .9, filter: blur(motionTokens.blur.subtle) }}
      animate={{ opacity: 1, scale: 1, filter: blur(0) }}
      exit={reduced ? { opacity: 0, transition: still } : { opacity: 0, scale: .9, filter: blur(motionTokens.blur.subtle), transition: fadeOut }}
      transition={reduced ? still : { ...motionTokens.spring.snappy, opacity: fadeIn, filter: fadeIn }}
    >{open ? <Icon icon={FolderOpenIcon} size={iconSize.md} /> : <Icon icon={Folder01Icon} size={iconSize.md} />}</motion.span>
  </AnimatePresence>;
}

/**
 * The selection fill glides between rows through a shared layoutId. A row that is leaving drops its fill at once: left
 * in place, it held the row's exit open, so the row stayed in the tree with pointer events off and the next click on it
 * after reopening its folder did nothing.
 */
function Selection({ layoutId, reduced }: { layoutId: string; reduced: boolean }) {
  const present = useIsPresent();
  if (!present) return null;
  return <motion.span aria-hidden="true" layoutId={layoutId} className={styles.selection} transition={reduced ? still : motionTokens.spring.morph} />;
}

export function TreeView({ nodes, defaultExpandedIds = [], expandedIds, onExpandedChange, onSelect, "aria-label": ariaLabel = "File tree", showCount = true, defaultSelectedId, bare = false, onReorder }: TreeViewProps) {
  const reduced = useReducedMotion() ?? false;
  const selectionLayoutId = `tree-selection-${useId()}`;
  const [internalExpanded, setInternalExpanded] = useState(() => new Set(defaultExpandedIds));
  const [focusedId, setFocusedId] = useState<string | null>(defaultSelectedId ?? nodes[0]?.id ?? null);
  const [keyboardSelection, setKeyboardSelection] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(defaultSelectedId ?? null);
  const refs = useRef(new Map<string, HTMLButtonElement>());
  /** Letters typed in quick succession, for jumping to a row by name. */
  const typed = useRef({ text: "", at: 0 });
  const treeRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  /** Set by a finished drag, so the click that ends it does not also open a folder. */
  const dropped = useRef(false);
  const [announcement, setAnnouncement] = useState("");
  const expanded = expandedIds ? new Set(expandedIds) : internalExpanded;
  const visible = flatten(nodes, expanded);
  const [shown, setShown] = useState({ count: visible.length, bulk: false });
  if (shown.count !== visible.length) setShown({ count: visible.length, bulk: Math.abs(visible.length - shown.count) > BULK });
  const bulk = shown.bulk;
  const rowMotion: Variants = {
    enter: { height: 0, opacity: 0, x: -6, overflow: "hidden" },
    shown: { height: "auto", opacity: 1, x: 0, pointerEvents: "auto", transitionEnd: { overflow: "visible" }, transition: reduced || bulk ? still : { height: motionTokens.spring.smooth, opacity: fadeIn, x: motionTokens.spring.smooth } },
    // Leaving rows read custom from the presence group, so they learn about a bulk change made after they rendered.
    leave: (instant: boolean) => reduced || instant ? { opacity: 0, transition: still } : { height: 0, opacity: 0, x: -4, overflow: "hidden", pointerEvents: "none", transition: { height: motionTokens.spring.smooth, opacity: fadeOut, x: fadeOut } },
  };
  const focusableId = visible.some(({ node }) => node.id === focusedId) ? focusedId : (visible[0]?.node.id ?? null);

  function setExpanded(next: Set<string>) {
    if (!expandedIds) setInternalExpanded(next);
    onExpandedChange?.([...next]);
  }

  function toggle(node: TreeNode) {
    if (!node.children?.length) return;
    const next = new Set(expanded);
    if (next.has(node.id)) next.delete(node.id); else next.add(node.id);
    setExpanded(next);
  }

  function focus(id: string) {
    setFocusedId(id);
    const row = refs.current.get(id);
    if (row) row.focus();
    else requestAnimationFrame(() => refs.current.get(id)?.focus());
  }

  function select(node: TreeNode, keyboard = false) {
    setKeyboardSelection(keyboard);
    setSelectedId(node.id);
    onSelect?.(node);
  }

  function typeAhead(key: string, index: number, at: number) {
    const fresh = at - typed.current.at > 600;
    const text = (fresh ? "" : typed.current.text) + key.toLowerCase();
    typed.current = { text, at };
    // A single letter pressed again walks on to the next match; a longer word may stay on the current row.
    const from = text.length === 1 ? index + 1 : index;
    const match = [...visible.slice(from), ...visible.slice(0, from)].find(({ node }) => node.label.toLowerCase().startsWith(text));
    if (match) focus(match.node.id);
  }

  function reorder(item: { node: TreeNode; parentId?: string }, from: number, to: number, size: number) {
    setKeyboardSelection(true);
    onReorder?.(moveNode(nodes, item.parentId, from, to));
    setAnnouncement(`Moved ${item.node.label} to position ${to + 1} of ${size}`);
  }

  function startDrag(event: ReactPointerEvent<HTMLButtonElement>, item: VisibleNode) {
    dropped.current = false;
    if (!onReorder || item.setSize < 2 || event.button !== 0 || drag.current) return;
    const touch = event.pointerType === "touch";
    const state: Drag = { id: item.node.id, parentId: item.parentId, from: item.position - 1, to: item.position - 1, pointer: event.pointerId, startY: event.clientY, offset: 0, blocks: [], active: false, timer: 0 };
    drag.current = state;
    const siblings = visible.filter(other => other.parentId === item.parentId && other.depth === item.depth);
    const lift = () => {
      state.blocks = siblings.map(sibling => {
        const at = visible.indexOf(sibling);
        let end = at + 1;
        while (end < visible.length && visible[end]!.depth > sibling.depth) end++;
        const rows = visible.slice(at, end).map(entry => refs.current.get(entry.node.id)!.parentElement!);
        return { rows, top: rows[0]!.offsetTop, height: rows.reduce((sum, row) => sum + row.offsetHeight, 0) };
      });
      state.active = true;
      treeRef.current?.setAttribute("data-dragging", "");
      const carried = state.blocks[state.from]!.rows;
      carried.forEach((row, at) => row.setAttribute("data-lifted", [at === 0 && "first", at === carried.length - 1 && "last"].filter(Boolean).join(" ")));
    };
    // A finger scrolls the page unless it rests on a row first.
    if (touch) state.timer = window.setTimeout(lift, delay.tooltip * 1000);

    const move = (next: PointerEvent) => {
      if (next.pointerId !== state.pointer) return;
      const travel = next.clientY - state.startY;
      if (!state.active) {
        if (touch) { if (Math.abs(travel) > distance.md) finish(false); return; }
        if (Math.abs(travel) <= distance.sm) return;
        lift();
      }
      const own = state.blocks[state.from]!;
      const first = state.blocks[0]!, last = state.blocks[state.blocks.length - 1]!;
      state.offset = Math.max(first.top - own.top, Math.min(last.top + last.height - own.top - own.height, travel));
      // A sibling gives way once the leading edge of the dragged block passes its middle.
      state.to = state.blocks.reduce((to, block, at) => {
        const middle = block.top + block.height / 2;
        if (at > state.from && own.top + own.height + state.offset > middle) return Math.max(to, at);
        if (at < state.from && own.top + state.offset < middle) return Math.min(to, at);
        return to;
      }, state.from);
      state.blocks.forEach((block, at) => {
        const shift = at === state.from ? state.offset : at > state.from && at <= state.to ? -own.height : at < state.from && at >= state.to ? own.height : 0;
        block.rows.forEach(row => { row.style.translate = `0 ${shift}px`; });
      });
    };
    const hold = (next: TouchEvent) => { if (state.active) next.preventDefault(); };
    const up = (next: PointerEvent) => { if (next.pointerId === state.pointer) finish(next.type === "pointerup"); };
    const escape = (next: globalThis.KeyboardEvent) => { if (next.key === "Escape" && state.active) { next.preventDefault(); finish(false); } };
    const stop = () => {
      window.clearTimeout(state.timer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("touchmove", hold);
      window.removeEventListener("keydown", escape, true);
      drag.current = null;
    };
    const finish = (commit: boolean) => {
      stop();
      if (!state.active) return;
      dropped.current = true;
      const own = state.blocks[state.from]!;
      const to = commit ? state.to : state.from;
      // How far the block travels in the new order; the rest of the pointer offset settles after the commit.
      const landed = to > state.from ? state.blocks.slice(state.from + 1, to + 1).reduce((sum, block) => sum + block.height, 0)
        : -state.blocks.slice(to, state.from).reduce((sum, block) => sum + block.height, 0);
      const rest = state.offset - landed;
      treeRef.current?.removeAttribute("data-dragging");
      if (to !== state.from) flushSync(() => reorder(item, state.from, to, item.setSize));
      state.blocks.forEach(block => block.rows.forEach(row => { row.style.translate = ""; }));
      own.rows.forEach(row => {
        const done = () => row.removeAttribute("data-lifted");
        if (reduced || !row.animate || !rest) { done(); return; }
        row.animate([{ translate: `0 ${rest}px` }, { translate: "0 0" }], { duration: duration.standard * 1000, easing: `cubic-bezier(${easing.standard.join(",")})` }).finished.then(done, done);
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("touchmove", hold, { passive: false });
    window.addEventListener("keydown", escape, true);
    cancel.current = stop;
  }
  /** Removes the window listeners if the tree unmounts mid drag. */
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, item: VisibleNode, index: number) {
    const { node } = item;
    if (onReorder && event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      const to = item.position - 1 + (event.key === "ArrowUp" ? -1 : 1);
      if (to >= 0 && to < item.setSize) {
        flushSync(() => reorder(item, item.position - 1, to, item.setSize));
        refs.current.get(node.id)?.focus();
      }
      return;
    }
    if (event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey) { typeAhead(event.key, index, event.timeStamp); return; }
    if (event.key === "ArrowDown") { event.preventDefault(); focus(visible[Math.min(index + 1, visible.length - 1)]!.node.id); return; }
    if (event.key === "ArrowUp") { event.preventDefault(); focus(visible[Math.max(index - 1, 0)]!.node.id); return; }
    if (event.key === "Home") { event.preventDefault(); focus(visible[0]!.node.id); return; }
    if (event.key === "End") { event.preventDefault(); focus(visible[visible.length - 1]!.node.id); return; }
    if (event.key === "ArrowRight" && node.children?.length) {
      event.preventDefault();
      if (!expanded.has(node.id)) toggle(node);
      else if (visible[index + 1]?.parentId === node.id) focus(visible[index + 1]!.node.id);
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      if (node.children?.length && expanded.has(node.id)) toggle(node);
      else if (item.parentId) focus(item.parentId);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      select(node, true);
      if (node.children?.length) toggle(node);
    }
  }

  const tree = <div ref={treeRef} className={styles.tree} data-bare={bare || undefined} data-reorderable={onReorder ? "" : undefined} role="tree" aria-label={ariaLabel} aria-multiselectable="false">
    <GlideHighlight className={styles.glide} hover="[role=treeitem]" />
    <AnimatePresence initial={false} mode="sync" custom={bulk}>
      {visible.map((item, index) => {
        const hasChildren = Boolean(item.node.children?.length);
        const isExpanded = hasChildren && expanded.has(item.node.id);
        const isSelected = selectedId === item.node.id;
        return <motion.div
          key={item.node.id}
          className={styles.row}
          custom={bulk}
          variants={rowMotion}
          initial={reduced || bulk ? false : "enter"}
          animate="shown"
          exit="leave"
        >
          <button
            ref={element => { if (element) refs.current.set(item.node.id, element); else refs.current.delete(item.node.id); }}
            type="button"
            className={styles.item}
            title={item.node.label}
            role="treeitem"
            aria-level={item.depth}
            aria-posinset={item.position}
            aria-setsize={item.setSize}
            aria-expanded={hasChildren ? isExpanded : undefined}
            aria-selected={isSelected}
            tabIndex={focusableId === item.node.id ? 0 : -1}
            aria-keyshortcuts={onReorder && item.setSize > 1 ? "Alt+ArrowUp Alt+ArrowDown" : undefined}
            onPointerDown={event => startDrag(event, item)}
            style={{ "--tree-depth": item.depth } as CSSProperties}
            onFocus={() => setFocusedId(item.node.id)}
            onKeyDown={event => onKeyDown(event, item, index)}
            onClick={event => {
              if (dropped.current && event.detail) { dropped.current = false; return; }
              setFocusedId(item.node.id); select(item.node); if (hasChildren) toggle(item.node);
            }}
          >
            {isSelected && <Selection layoutId={selectionLayoutId} reduced={reduced || keyboardSelection} />}
            {Array.from({ length: item.depth - 1 }, (_, level) => <span key={level} aria-hidden="true" className={styles.branch} style={{ "--guide": level } as CSSProperties} />)}
            <motion.span
              className={styles.disclosure}
              aria-hidden="true"
              initial={false}
              animate={{ rotate: isExpanded ? 90 : 0 }}
              transition={reduced ? still : motionTokens.spring.snappy}
            >{hasChildren ? <Icon icon={ArrowRight01Icon} size={iconSize.sm} /> : null}</motion.span>
            <span className={[styles.icon, hasChildren ? styles.folder : fileTone(item.node.label, styles)].join(" ")} aria-hidden="true">
              {item.node.icon ?? (hasChildren ? <FolderIcon open={isExpanded} reduced={reduced} /> : <Icon icon={File02Icon} size={iconSize.md} />)}
            </span>
            <span className={styles.label}>{item.node.label}</span>
            {item.node.meta && <span className={styles.meta}>{item.node.meta}</span>}
            {showCount && hasChildren && !isExpanded && <span className={styles.count} data-after={item.node.meta ? "" : undefined} aria-hidden="true">{item.node.children!.length}</span>}
          </button>
        </motion.div>;
      })}
    </AnimatePresence>
  </div>;
  return onReorder ? <>{tree}<span className={styles.srOnly} role="status">{announcement}</span></> : tree;
}

export default TreeView;
