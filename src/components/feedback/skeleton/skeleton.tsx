"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, animate, motion, useMotionValue, type AnimationPlaybackControls } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import styles from "./skeleton.module.css";

export interface SkeletonProps {
  label?: string;
  lines?: number;
  avatar?: boolean;
  className?: string;
  /** Content to reveal once loading finishes. With children, the placeholder crossfades into them. */
  children?: ReactNode;
  /** Keeps the placeholder visible while true. Only used together with children. */
  loading?: boolean;
  /** The shape being waited for. "rows" draws `lines` list rows, "card" a media card, "stats" a row of figures. */
  variant?: "text" | "rows" | "card" | "stats";
}

/** Follows its content height. After `morphKey` changes, the height springs from the old size to the new one and then returns to auto, so passive reflows (a resize, a font swap) follow instantly. It clips only while moving, so focus rings stay visible at rest. */
function HeightFrame({ className, busy, reduce, children }: { className?: string; busy: boolean; reduce: boolean | null; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const height = useMotionValue<number | "auto">("auto");
  const changedAt = useRef(0);
  useLayoutEffect(() => { changedAt.current = performance.now(); }, [busy]);
  useEffect(() => {
    const node = content.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    let last: number | undefined;
    let controls: AnimationPlaybackControls | undefined;
    const settle = () => { height.jump("auto"); if (frame.current) Object.assign(frame.current.style, { overflow: "", height: "auto" }); };
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const next = entry.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight;
      const current = height.get();
      const from = typeof current === "number" ? current : last;
      last = next;
      controls?.stop();
      if (reduce || from === undefined || from === next || performance.now() - changedAt.current > 120) return settle();
      // Pin the old height before this frame paints, then spring to the new one.
      if (frame.current) Object.assign(frame.current.style, { overflow: "hidden", height: `${from}px` });
      controls = animate(height, [from, next], { ...motionTokens.spring.smooth, onComplete: settle });
    });
    observer.observe(node);
    return () => { observer.disconnect(); controls?.stop(); };
  }, [height, reduce]);
  return <motion.div ref={frame} className={className} aria-busy={busy} style={{ height }}>
    <div ref={content} className={styles.frame}>{children}</div>
  </motion.div>;
}

export function Skeleton({ label = "Loading content", lines = 3, avatar = false, className, children, loading = true, variant = "text" }: SkeletonProps) {
  const reduce = useReducedMotion();
  const count = Math.min(Math.max(Math.floor(lines), 1), 6);
  // Each block dims a beat after the one before it, so the wait reads as one wave travelling down the shape.
  const block = (className: string | undefined, index: number, key?: number) => <span key={key} className={[styles.block, className].filter(Boolean).join(" ")} style={{ "--index": index } as CSSProperties} />;
  const list = Array.from({ length: count }, (_, index) => index);
  const shape = () => {
    if (variant === "rows") return <span className={styles.rows} aria-hidden="true">{list.map(index => <span className={styles.row} key={index}>
      {block(styles.avatar, index * 2)}<span className={styles.lines}>{block(styles.line, index * 2 + 1)}{block(styles.line, index * 2 + 2)}</span>{block(styles.chip, index * 2 + 2)}
    </span>)}</span>;
    if (variant === "card") return <span className={styles.card} aria-hidden="true">{block(styles.media, 0)}<span className={styles.lines}>{list.map(index => block(styles.line, index + 1, index))}</span></span>;
    if (variant === "stats") return <span className={styles.stats} aria-hidden="true">{Array.from({ length: Math.max(2, Math.min(count, 4)) }, (_, index) => <span className={styles.stat} key={index}>{block(styles.line, index)}{block(styles.figure, index + 1)}</span>)}</span>;
    return <>
      {avatar && <span aria-hidden="true" className={styles.lead}>{block(styles.avatar, 0)}</span>}
      <span className={styles.lines} aria-hidden="true">{list.map(index => block(styles.line, index + (avatar ? 1 : 0), index))}</span>
    </>;
  };
  const placeholder = (extra?: string) => <div className={[styles.root, extra].filter(Boolean).join(" ")} role="status" aria-label={label} aria-busy="true">{shape()}</div>;
  if (children === undefined) return placeholder(className);
  return <HeightFrame className={className} busy={loading} reduce={reduce}>
    <AnimatePresence mode="popLayout" initial={false}>
      {loading
        ? <motion.div key="placeholder" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : motionTokens.duration.fast, ease: [...motionTokens.ease.standard] }} exit={{ opacity: 0, transition: { duration: reduce ? 0 : motionTokens.duration.fast } }}>{placeholder()}</motion.div>
        : <motion.div key="content" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: reduce ? 0 : motionTokens.duration.fast } }} transition={{ duration: reduce ? 0 : motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }}>{children}</motion.div>}
    </AnimatePresence>
  </HeightFrame>;
}

export default Skeleton;
