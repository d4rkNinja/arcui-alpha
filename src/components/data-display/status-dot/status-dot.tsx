"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, HTMLAttributes } from "react";
import { AnimatePresence, animate, motion, useIsPresent, useMotionValue, type HTMLMotionProps, type Transition } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { duration } from "../../../design-system/tokens/tokens";
import styles from "./status-dot.module.css";

export type StatusDotStatus = "online" | "busy" | "away" | "degraded" | "offline";
export type StatusDotTone = "success" | "info" | "warning" | "danger" | "neutral";
/** dot is filled, ring is hollow, bar carries a minus, moon is a crescent, diamond is a turned square. */
export type StatusDotShape = "dot" | "ring" | "bar" | "moon" | "diamond";
export type StatusDotSize = "sm" | "md" | "lg";

export interface StatusDotProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** A preset, or any string for a custom status (set label, tone and shape for it). */
  status: StatusDotStatus | (string & {});
  /** Text for the status. Defaults to the preset's label, or the status string with a capital first letter. */
  label?: string;
  /** Show the label beside the dot. When false the label is still read by assistive technology. */
  showLabel?: boolean;
  tone?: StatusDotTone;
  shape?: StatusDotShape;
  /** A slow halo that says the status is live. On by default for online only. */
  pulse?: boolean;
  size?: StatusDotSize;
  /** Any CSS color instead of the tone color. */
  color?: string;
  /** Announce changes politely to screen readers. Use it for one status that matters, not every row of a list. */
  announce?: boolean;
}

const presets: Record<StatusDotStatus, { label: string; tone: StatusDotTone; shape: StatusDotShape; pulse: boolean }> = {
  online: { label: "Online", tone: "success", shape: "dot", pulse: true },
  busy: { label: "Busy", tone: "danger", shape: "bar", pulse: false },
  away: { label: "Away", tone: "warning", shape: "moon", pulse: false },
  degraded: { label: "Degraded", tone: "warning", shape: "diamond", pulse: false },
  offline: { label: "Offline", tone: "neutral", shape: "ring", pulse: false },
};

/** Outgoing copies are hidden from assistive technology while they fade, so only the current label is read. */
function Swap(props: HTMLMotionProps<"span">) {
  const present = useIsPresent();
  return <motion.span {...props} aria-hidden={present ? undefined : true} />;
}

/** The new label rises in while the old one leaves upward, and the slot springs to the new width instead of jumping. */
function Label({ text }: { text: string }) {
  const reduced = useReducedMotion();
  const measure = useRef<HTMLSpanElement>(null);
  const measured = useRef<string | null>(null);
  // The slot holds an explicit width from the first measure, so even the first change springs from the old width instead of snapping.
  const width = useMotionValue<number | "auto">("auto");
  useLayoutEffect(() => {
    const node = measure.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const current = node.textContent;
      const next = Math.ceil(entry.borderBoxSize?.[0]?.inlineSize ?? node.offsetWidth);
      if (next && !reduced && measured.current !== null && measured.current !== current) animate(width, next, motionTokens.spring.morph);
      else width.jump(next || "auto");
      measured.current = next ? current : null;
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [reduced, width]);
  const enter: Transition = { duration: motionTokens.duration.fast, delay: duration.instant, ease: [...motionTokens.ease.enter] };
  return <motion.span className={styles.label} style={{ width }}>
    <span ref={measure} className={styles.measure} aria-hidden="true">{text}</span>
    <AnimatePresence mode="popLayout" initial={false}>
      <Swap key={text} className={styles.text}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant } }}
        transition={reduced ? { duration: 0 } : enter}>
        {text}
      </Swap>
    </AnimatePresence>
  </motion.span>;
}

const title = (value: string) => value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/[-_]+/g, " ") : value;

/**
 * A small status mark. Each status has its own shape as well as its color, and changing status morphs the shape in place:
 * the fill drains to a ring, the corners turn to a diamond, a bar or crescent is cut in. Live statuses breathe a slow halo.
 */
export function StatusDot({ status, label, showLabel = true, tone, shape, pulse, size = "md", color, announce = false, className, style, ...props }: StatusDotProps) {
  const preset = presets[status as StatusDotStatus];
  const text = label ?? preset?.label ?? title(status);
  const resolvedTone = tone ?? preset?.tone ?? "neutral";
  const resolvedShape = shape ?? preset?.shape ?? "dot";
  const live = pulse ?? preset?.pulse ?? false;
  const classes = [styles.root, styles[size], className].filter(Boolean).join(" ");
  // One ring answers a change, so a status that flips while you look elsewhere is still noticed. Nothing on first render.
  const [first] = useState(status);
  const [changed, setChanged] = useState(false);
  if (!changed && status !== first) setChanged(true);
  return <span
    {...props}
    className={classes}
    style={color ? { ...style, "--sd-color": color } as CSSProperties : style}
    data-status={status}
    data-tone={resolvedTone}
    data-shape={resolvedShape}
    data-live={live || undefined}
    role={announce ? "status" : props.role}
    aria-live={announce ? "polite" : props["aria-live"]}
  >
    <span className={styles.mark} aria-hidden="true">
      <span className={styles.halo} />
      {changed && <span key={status} className={styles.ping} />}
      <span className={styles.dot}><span className={styles.bar} /><span className={styles.moon} /></span>
    </span>
    {showLabel ? <Label text={text} /> : <span className={styles.hidden}>{text}</span>}
  </span>;
}

export default StatusDot;
