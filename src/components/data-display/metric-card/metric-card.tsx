"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AnimatePresence, animate, motion, useMotionValue } from "motion/react";
import { ArrowDownRight, ArrowUpRight, Minus, TriangleAlert } from "lucide-react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { draw, fade, transitions } from "../../../design-system/motion/presets";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { duration, iconSize } from "../../../design-system/tokens/tokens";
import { Button } from "../../actions/button/button";
import { AnimatedCounter } from "../animated-counter/animated-counter";
import styles from "./metric-card.module.css";

export interface MetricCardProps {
  label: string;
  value: number;
  suffix?: string;
  context: string;
  change?: string;
  /** Text before the number, such as a currency sign. */
  prefix?: string;
  /** Fraction digits shown on the value. */
  decimals?: number;
  /** A short history, oldest first. Draws a sparkline that can be scrubbed with the pointer or arrow keys. */
  trend?: number[];
  /** One name per trend point, such as a day. Shown while scrubbing. */
  trendLabels?: string[];
  /** A target for the value. Shows progress towards it. */
  goal?: number;
  /** Which way a change has to go to be good news. Use "down" for costs, errors and response times. */
  goodDirection?: "up" | "down";
  /** A decorative icon beside the label. */
  icon?: ReactNode;
  /** Holds the card's shape while the figure is fetched. */
  loading?: boolean;
  /** Why the figure could not be fetched. Replaces the figure and announces the reason. */
  error?: string;
  /** Adds a retry button to the error state. */
  onRetry?: () => void;
}

const WIDTH = 100;
const HEIGHT = 32;
/** The line stays this far from the top and bottom, so the stroke and the cursor dot are never cut. */
const INSET = 3;
/** The line is always drawn with this many segments, so a 7 point week can morph into a 30 point month. */
const SAMPLES = 120;

/** Crossfade labels while the measured change badge follows its new width. */
function Swap({ text, morph = false, block = false }: { text: string; morph?: boolean; block?: boolean }) {
  const reduceMotion = !!useReducedMotion();
  const sizer = useRef<HTMLSpanElement>(null);
  const width = useMotionValue<number | "auto">("auto");
  useEffect(() => {
    const node = sizer.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    let measured: string | null = null;
    // Layout size, not the transformed rect, so a scaling parent never leaves the text clipped. Only a new text springs; font loads jump.
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const next = entry.borderBoxSize?.[0]?.inlineSize ?? node.offsetWidth;
      if (next && measured !== null && measured !== node.textContent && !reduceMotion) animate(width, next, motionTokens.spring.morph);
      else width.jump(next || "auto");
      measured = next ? node.textContent : null;
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [morph, reduceMotion, width]);
  return <motion.span className={block ? styles.swapBlock : styles.swap} style={morph ? { width } : undefined}>
    {morph && <span ref={sizer} className={styles.sizer} aria-hidden="true">{text}</span>}
    <AnimatePresence mode="popLayout" initial={false}><motion.span key={text} className={styles.text} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: reduceMotion ? 0 : duration.instant } }} transition={{ duration: reduceMotion ? 0 : motionTokens.duration.fast, delay: reduceMotion ? 0 : duration.instant }}>{text}</motion.span></AnimatePresence>
  </motion.span>;
}

function Sparkline({ label, points, names, format, active, onScrub }: { label: string; points: number[]; names?: string[]; format: (value: number) => string; active: number | null; onScrub: (index: number | null) => void }) {
  const reduced = !!useReducedMotion();
  const [keyed, setKeyed] = useState(false);
  const last = points.length - 1;
  const index = active === null ? last : Math.min(active, last);
  const low = Math.min(...points), span = Math.max(...points) - low;
  const x = (i: number) => (i / last) * WIDTH;
  const y = (value: number) => (span ? HEIGHT - INSET - ((value - low) / span) * (HEIGHT - INSET * 2) : HEIGHT / 2);
  const line = Array.from({ length: SAMPLES + 1 }, (_, step) => {
    const at = (step / SAMPLES) * last;
    const from = Math.min(Math.floor(at), last - 1);
    const value = points[from]! + (points[from + 1]! - points[from]!) * (at - from);
    return `${step ? "L" : "M"}${((step / SAMPLES) * WIDTH).toFixed(2)} ${y(value).toFixed(2)}`;
  }).join(" ");
  const area = `${line} L${WIDTH} ${HEIGHT} L0 ${HEIGHT} Z`;
  // A new range reshapes the line it replaces. The first mount draws it in.
  const reshape = reduced ? { duration: 0 } : transitions.chart;
  const name = (i: number) => names?.[i] ?? `Point ${i + 1} of ${points.length}`;

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (!box.width) return;
    setKeyed(false);
    onScrub(Math.round(Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * last));
  };
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = event.key === "ArrowLeft" || event.key === "ArrowDown" ? index - 1
      : event.key === "ArrowRight" || event.key === "ArrowUp" ? index + 1
        : event.key === "Home" ? 0 : event.key === "End" ? last : null;
    if (event.key === "Escape") { setKeyed(true); onScrub(null); return; }
    if (next === null) return;
    event.preventDefault();
    setKeyed(true);
    onScrub(Math.max(0, Math.min(last, next)));
  };
  // Keyboard steps jump: the cursor never lags behind a held arrow key.
  const travel = reduced || keyed ? { duration: 0 } : transitions.glide;

  return <div
    className={styles.spark}
    role="slider"
    tabIndex={0}
    aria-label={`${label} history`}
    aria-valuemin={1}
    aria-valuemax={points.length}
    aria-valuenow={index + 1}
    aria-valuetext={`${name(index)}: ${format(points[index]!)}`}
    data-scrubbing={active === null ? undefined : ""}
    onPointerMove={point}
    onPointerDown={point}
    onPointerLeave={() => onScrub(null)}
    onBlur={() => onScrub(null)}
    onKeyDown={key}
  >
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
      <motion.path className={styles.area} initial={reduced ? false : { d: area, opacity: fade.initial.opacity }} animate={{ d: area, opacity: fade.animate.opacity }} transition={{ ...fade.transition, d: reshape }} />
      <motion.path className={styles.line} vectorEffect="non-scaling-stroke" initial={reduced ? false : { d: line, pathLength: draw.initial.pathLength }} animate={{ d: line, pathLength: draw.animate.pathLength }} transition={{ ...draw.transition, d: reshape }} />
    </svg>
    {/* A full-width track translated by a percentage moves the cursor with transform alone. */}
    <motion.span className={styles.cursorTrack} aria-hidden="true" initial={false} animate={{ x: `${x(index)}%` }} transition={travel}>
      <span className={styles.cursor} />
      <motion.span className={styles.dot} initial={false} animate={{ top: `${(y(points[index]!) / HEIGHT) * 100}%` }} transition={travel} />
    </motion.span>
  </div>;
}

export function MetricCard({ label, value, suffix, context, change, prefix, decimals = 0, trend, trendLabels, goal, goodDirection = "up", icon, loading = false, error, onRetry }: MetricCardProps) {
  const reduceMotion = !!useReducedMotion();
  const [scrub, setScrub] = useState<number | null>(null);
  const points = trend && trend.length > 1 ? trend : undefined;
  const index = points && scrub !== null ? Math.min(scrub, points.length - 1) : null;
  const shown = index === null ? value : points![index]!;
  const format = (n: number) => `${prefix ?? ""}${n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix ?? ""}`;
  const up = !!change && /^\+/.test(change);
  const down = !!change && /^[-−–]/.test(change);
  const tone = !up && !down ? "neutral" : up === (goodDirection === "up") ? "green" : "red";
  const Arrow = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  const ratio = goal ? Math.max(0, value / goal) : 0;
  const failed = !loading && !!error;
  const ready = !loading && !failed;
  const caption = index === null ? context : trendLabels?.[index] ?? `Point ${index + 1} of ${points!.length}`;

  return <article className={styles.card} aria-busy={loading || undefined}>
    <div className={styles.top}>
      {icon && <span className={styles.icon} aria-hidden="true">{icon}</span>}
      <span className={styles.label}><Swap text={label} block /></span>
      <AnimatePresence initial={false}>{change && ready && <motion.small key="change" className="v2-badge" data-tone={tone} initial={{ opacity: 0, scale: reduceMotion ? 1 : motionTokens.scale.enter }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: reduceMotion ? 1 : motionTokens.scale.enter, transition: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] } }} transition={reduceMotion ? { duration: 0 } : motionTokens.spring.snappy}>
        <Arrow size={iconSize.xs} aria-hidden="true" /><Swap text={change} morph />
      </motion.small>}</AnimatePresence>
    </div>
    {loading ? <div className={styles.skeleton} role="status" aria-label={`Loading ${label}`}><span /><span />{points && <span data-spark="" />}{goal !== undefined && <span data-goal="" />}</div> : failed ? <motion.div className={styles.error} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduceMotion ? 0 : motionTokens.duration.standard }}>
      {/* The unseen placeholders keep the card at the height of its data, so a failed refresh does not resize it. */}
      <div className={styles.skeleton} data-reserve="" aria-hidden="true"><span /><span />{points && <span data-spark="" />}{goal !== undefined && <span data-goal="" />}</div>
      <div className={styles.errorBody}>
        <p role="alert"><TriangleAlert size={iconSize.md} aria-hidden="true" />{error}</p>
        {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button>}
      </div>
    </motion.div> : <>
      <div className={styles.value}><AnimatedCounter value={shown} prefix={prefix} suffix={suffix} decimals={decimals} animateOnView /></div>
      <p className={styles.context}><Swap text={caption} block /></p>
    </>}
    {points && ready && <Sparkline label={label} points={points} names={trendLabels} format={format} active={index} onScrub={setScrub} />}
    {goal !== undefined && goal > 0 && ready && <div className={styles.goal}>
      <div className={styles.goalTrack} role="progressbar" aria-label={`${label} goal`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, ratio) * 100)}>
        <motion.span className={styles.goalFill} data-met={ratio >= 1 || undefined} initial={reduceMotion ? false : { scaleX: 0 }} animate={{ scaleX: Math.min(1, ratio) }} transition={reduceMotion ? { duration: 0 } : transitions.chart} />
      </div>
      <p><span>{Math.round(ratio * 100)}% of goal</span><span>{format(goal)}</span></p>
    </div>}
  </article>;
}
