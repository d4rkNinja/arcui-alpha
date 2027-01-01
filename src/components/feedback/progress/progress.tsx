"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { iconSize } from "../../../design-system/tokens/tokens";
import { useEffect } from "react";
import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { AnimatePresence, animate, motion, useIsPresent, useMotionValue, useTransform, type HTMLMotionProps, type TargetAndTransition, type Transition } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import styles from "./progress.module.css";

export interface ProgressMilestone {
  /** Where on the scale it sits, between 0 and `max`. */
  at: number;
  label: string;
}

export interface ProgressProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  value?: number;
  max?: number;
  label?: string;
  showValue?: boolean;
  /** A quieter line under the bar, such as "3 of 8 files". */
  detail?: ReactNode;
  /** Named points along the bar. Each one lights as the fill passes it. */
  milestones?: ProgressMilestone[];
  /** The amount of work is unknown: a short segment sweeps the track and no value is announced. */
  indeterminate?: boolean;
  /** "lg" sets the percentage as a headline figure, for a card where the progress is the content. */
  size?: "sm" | "md" | "lg";
}

const exitFast: Transition = { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] };
const textIn: TargetAndTransition = { opacity: 0 };
/** A label leaves quickly, and the next one waits for it: two lines of text are never on top of each other. */
const textOut: TargetAndTransition = { opacity: 0, transition: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } };
const iconIn: TargetAndTransition = { opacity: 0, scale: .7, filter: `blur(${motionTokens.blur.subtle}px)` };
const shown: TargetAndTransition = { opacity: 1, y: "0em", scale: 1, filter: "blur(0px)" };
const fadeOut: TargetAndTransition = { opacity: 0, transition: { duration: 0 } };

/** Outgoing copies are hidden from assistive tech while they fade. */
function Swap(props: HTMLMotionProps<"span">) {
  const present = useIsPresent();
  return <motion.span {...props} aria-hidden={present ? props["aria-hidden"] : true} />;
}

export function Progress({ value = 0, max = 100, label, showValue = false, detail, milestones, indeterminate = false, size = "md", className, ...props }: ProgressProps) {
  const reduce = useReducedMotion();
  const safeMax = max > 0 ? max : 100;
  const safeValue = Math.min(Math.max(value, 0), safeMax);
  const percentage = Math.round((safeValue / safeMax) * 100);
  const complete = !indeterminate && percentage >= 100;
  // One spring drives both the fill and the counted label, so the number always matches the bar.
  const progress = useMotionValue(percentage);
  // The fill slides in from the left instead of scaling, so its rounded end keeps its shape at every value.
  const x = useTransform(progress, latest => `${Math.min(Math.max(latest, 0), 100) - 100}%`);
  const counted = useTransform(progress, latest => `${Math.round(Math.min(Math.max(latest, 0), 100))}%`);
  useEffect(() => {
    if (reduce) { progress.jump(percentage); return; }
    const controls = animate(progress, percentage, motionTokens.spring.smooth);
    return () => controls.stop();
  }, [percentage, progress, reduce]);
  const enter: Transition = reduce ? { duration: 0 } : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] };
  // Each name gets the width up to halfway to its neighbours, so it wraps under its own tick and two names never meet.
  const points = (milestones ?? []).map(milestone => Math.min(Math.max(milestone.at / safeMax, 0), 1));
  const ordered = [...points].sort((a, b) => a - b);
  const roomFor = (at: number) => {
    const index = ordered.indexOf(at);
    const left = at - (index > 0 ? (ordered[index - 1]! + at) / 2 : 0);
    const right = (index < ordered.length - 1 ? (ordered[index + 1]! + at) / 2 : 1) - at;
    return at >= 1 ? left : at <= 0 ? right : Math.min(left, right) * 2;
  };
  const classes = [styles.progress, className].filter(Boolean).join(" ");
  return <div {...props} className={classes} data-size={size} data-complete={complete ? "" : undefined} data-indeterminate={indeterminate ? "" : undefined} role="progressbar" aria-label={label ?? "Progress"} aria-valuemin={0} aria-valuemax={safeMax} aria-valuenow={indeterminate ? undefined : safeValue} aria-valuetext={indeterminate ? undefined : `${percentage}%`}>
    {(label || showValue) ? <div className={styles.meta}>
      {label ? <span className={styles.label}><AnimatePresence mode="popLayout" initial={false}><Swap key={label} className={styles.line} initial={reduce ? { opacity: 0 } : textIn} animate={shown} exit={reduce ? fadeOut : textOut} transition={reduce ? enter : { ...enter, delay: motionTokens.duration.instant }}>{label}</Swap></AnimatePresence></span> : <span />}
      {showValue && !indeterminate ? <span className={styles.value}>
        {/* Completion lands as the fill arrives: a check settles in beside the final count. */}
        <AnimatePresence initial={false}>{complete && <motion.span key="done" className={styles.done} initial={reduce ? { opacity: 0 } : iconIn} animate={shown} exit={reduce ? fadeOut : { ...iconIn, transition: exitFast }} transition={reduce ? enter : { ...motionTokens.spring.snappy, delay: motionTokens.duration.instant }}><Icon icon={Tick02Icon} size={iconSize.sm} /></motion.span>}</AnimatePresence>
        <motion.span className={styles.count}>{counted}</motion.span>
      </span> : null}
    </div> : null}
    <div className={styles.bar}>
      <div className={styles.track}>{indeterminate ? <span className={styles.sweep} /> : <motion.span className={styles.fill} style={{ x }} />}</div>
      {milestones?.map(milestone => <span key={milestone.label} className={styles.tick} aria-hidden="true" data-reached={!indeterminate && safeValue >= milestone.at ? "" : undefined} style={{ "--at": Math.min(Math.max(milestone.at / safeMax, 0), 1) } as CSSProperties} />)}
    </div>
    {milestones?.length ? <ol className={styles.milestones}>
      {milestones.map((milestone, index) => <li key={milestone.label} data-reached={!indeterminate && safeValue >= milestone.at ? "" : undefined} data-end={milestone.at >= safeMax ? "" : undefined} data-start={milestone.at <= 0 ? "" : undefined} style={{ "--at": points[index]!, "--room": roomFor(points[index]!) } as CSSProperties}>{milestone.label}</li>)}
    </ol> : null}
    {detail ? <div className={styles.detail}>{detail}</div> : null}
  </div>;
}

export default Progress;
