"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { Button } from "../../actions/button/button";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { DragDropVerticalIcon } from "@hugeicons/core-free-icons";
import { Icon as Glyph } from "../../../utilities/arc/icons";
import { Reorder, useDragControls, useMotionValue } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { AnimatedCounter } from "../animated-counter/animated-counter";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import styles from "./reorderable-list.module.css";

export type ReorderableItem = {
  id: string;
  title: string;
  detail?: string;
  /** Trailing content, such as an owner's avatar or an estimate. */
  meta?: ReactNode;
};

const settle = { bounceStiffness: motionTokens.spring.resize.stiffness, bounceDamping: motionTokens.spring.resize.damping };

export function ReorderableList({ items, onReorder, label = "Reorder items" }: { items: ReorderableItem[]; onReorder: (items: ReorderableItem[]) => void; label?: string }) {
  const [moved, setMoved] = useState<string | null>(null);
  const handles = useRef(new Map<string, HTMLButtonElement>());
  const [announcement, setAnnouncement] = useState("");
  // Escape during a drag puts the list back as it was when the row was picked up, and ignores the rest of that drag.
  const grabbed = useRef<ReorderableItem[] | null>(null);
  const cancelled = useRef(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !grabbed.current) return;
      cancelled.current = true;
      onReorder(grabbed.current);
      setAnnouncement("Reorder cancelled");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onReorder]);
  useEffect(() => {
    if (!moved) return;
    // Reordering moves DOM nodes, which can drop focus. Keep it on the handle that was moved.
    const handle = handles.current.get(moved);
    if (handle && document.activeElement !== handle) handle.focus();
    const timer = window.setTimeout(() => setMoved(null), 260);
    return () => window.clearTimeout(timer);
  }, [moved, items]);
  function move(id: string, to: -1 | 1 | "top" | "bottom") {
    const index = items.findIndex(item => item.id === id);
    const next = to === "top" ? 0 : to === "bottom" ? items.length - 1 : index + to;
    if (next < 0 || next >= items.length || next === index) return;
    const copy = [...items];
    const [moving] = copy.splice(index, 1);
    copy.splice(next, 0, moving!);
    setAnnouncement(`${moving!.title} moved to position ${next + 1} of ${items.length}`);
    setMoved(id);
    onReorder(copy);
  }
  return <><Reorder.Group axis="y" values={items} onReorder={next => { if (!cancelled.current) onReorder(next); }} className={styles.list} aria-label={label}>
    {items.map((item, index) => <Row key={item.id} item={item} index={index} count={items.length} onMove={move} lifted={moved === item.id} onGrab={() => { grabbed.current = itemsRef.current; cancelled.current = false; }} onRelease={() => { grabbed.current = null; cancelled.current = false; }} handleRef={element => { if (element) handles.current.set(item.id, element); else handles.current.delete(item.id); }} />)}
  </Reorder.Group>
  <span className={styles.srOnly} role="status">{announcement}</span></>;
}

function Row({ item, index, count, onMove, lifted, onGrab, onRelease, handleRef }: { onGrab: () => void; onRelease: () => void; item: ReorderableItem; index: number; count: number; onMove: (id: string, to: -1 | 1 | "top" | "bottom") => void; lifted: boolean; handleRef: (element: HTMLButtonElement | null) => void }) {
  const controls = useDragControls();
  const reduced = useReducedMotion() ?? false;
  const [dragging, setDragging] = useState(false);
  // Show the active row before the drag threshold, even on a short press.
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (!pressed) return;
    const release = () => setPressed(false);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => { window.removeEventListener("pointerup", release); window.removeEventListener("pointercancel", release); };
  }, [pressed]);
  const raised = dragging || lifted || pressed;
  // Reduced motion: the row still follows the pointer, but lands in its slot at once instead of gliding there.
  const y = useMotionValue(0);
  // A mouse can pick a row up anywhere. Touch keeps the handle, so the list still scrolls under a finger.
  const grab = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0 || (event.target as HTMLElement).closest("button, a, input")) return;
    event.preventDefault();
    setPressed(true);
    controls.start(event);
  };
  return <Reorder.Item value={item} dragControls={controls} dragListener={false} dragMomentum={false} dragTransition={settle} data-lifted={raised || undefined}
    style={{ y }}
    onDragStart={() => { onGrab(); setDragging(true); }} onDragEnd={() => { onRelease(); setDragging(false); if (reduced) y.jump(0); }}
    transition={reduced ? { duration: 0 } : motionTokens.spring.smooth} className={styles.slot}>
    {/* The shell is what moves; the card inside is what lifts, so the lift never disturbs the layout measurement. */}
    <div className={styles.row} onPointerDown={grab}>
    <Button variant="ghost" size="sm" ref={handleRef} type="button" className={styles.handle} aria-label={`Reorder ${item.title}. Position ${index + 1} of ${count}. Use arrow keys.`} aria-keyshortcuts="ArrowUp ArrowDown Home End" onPointerDown={event => { if (event.button === 0) setPressed(true); controls.start(event); }} onKeyDown={event => { if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); onMove(item.id, event.key === "ArrowUp" ? -1 : 1); } if (event.key === "Home" || event.key === "End") { event.preventDefault(); onMove(item.id, event.key === "Home" ? "top" : "bottom"); } }}><Glyph icon={DragDropVerticalIcon} /></Button>
    <span className={styles.copy}><strong>{item.title}</strong>{item.detail && <small>{item.detail}</small>}</span>
    {item.meta && <span className={styles.meta}>{item.meta}</span>}
    <span className={styles.position} aria-hidden="true"><AnimatedCounter value={index + 1} /></span>
    </div>
  </Reorder.Item>;
}
