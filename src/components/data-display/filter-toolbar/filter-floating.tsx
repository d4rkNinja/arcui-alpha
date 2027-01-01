"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { animate, motion, useIsPresent, useMotionValue, type MotionValue } from "motion/react";
import { distance, scale } from "../../../design-system/tokens/tokens";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import styles from "./filter-toolbar.module.css";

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
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void; panelRef?: RefObject<HTMLDivElement | null>; id?: string; role?: string; "aria-labelledby"?: string; "aria-label"?: string; "data-size"?: string;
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
