"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import styles from "./text-morph.module.css";

/**
 * Morphs one short label into the next in place. Letters both strings share glide to their new positions, new letters sharpen in and removed ones soften away,
 * and the width follows on a spring so the surrounding layout glides instead of jumping. Use it for status words that change a few letters at a time,
 * such as Publish, Publishing, and Published, or Follow and Following. It stays on one line, and assistive technology reads the plain text.
 */
export interface TextMorphProps { children: string; as?: "span" | "div" | "p" | "strong" | "h1" | "h2" | "h3"; className?: string; id?: string }

type Glyph = { char: string; key: string };

/**
 * Keys for the letters of `next`. Only runs of two or more letters that both labels share, in order, keep their keys
 * and glide. Lone matches would fly across the word through each other, so those letters are replaced in place.
 */
export function carryGlyphs(previous: Glyph[], next: string, round: number): Glyph[] {
  const a = previous.map(glyph => glyph.char), b = Array.from(next);
  // Longest common subsequence, then keep the runs that are adjacent on both sides.
  const size = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) size[i]![j] = a[i] === b[j] ? size[i + 1]![j + 1]! + 1 : Math.max(size[i + 1]![j]!, size[i]![j + 1]!);
  const pairs: [number, number][] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) pairs.push([i++, j++]);
    else if (size[i + 1]![j]! >= size[i]![j + 1]!) i++;
    else j++;
  }
  const joins = (x: [number, number] | undefined, y: [number, number] | undefined) => !!x && !!y && y[0] === x[0] + 1 && y[1] === x[1] + 1;
  const kept = new Map(pairs.filter((pair, at) => joins(pairs[at - 1], pair) || joins(pair, pairs[at + 1])).map(([i, j]) => [j, previous[i]!.key]));
  return b.map((char, j) => ({ char, key: kept.get(j) ?? `${round}-${j}` }));
}
const measure = (element: HTMLElement) => parseFloat(getComputedStyle(element).width);

/** One spring for the width and the gliding letters, so the edge and the last letter always move together. */
const glide = motionTokens.spring.morph;
const enterEase = [...motionTokens.ease.enter] as [number, number, number, number];
const exitEase = [...motionTokens.ease.standard] as [number, number, number, number];

export function TextMorph({ children, as = "span", className, id }: TextMorphProps) {
  const Tag = as;
  const reduced = useReducedMotion();
  const track = useRef<HTMLSpanElement>(null);
  const width = useMotionValue<number | "auto">("auto");
  // A label wider than its container cannot morph on one line, so it is shown as ordinary wrapping text instead.
  const [wraps, setWraps] = useState(false);
  useLayoutEffect(() => {
    const node = track.current;
    const frame = node?.parentElement;
    const tag = frame?.closest<HTMLElement>("[data-text-morph]");
    const room = tag?.parentElement;
    if (!node || !frame || !tag || !room || typeof ResizeObserver === "undefined") return;
    // Asks the layout how much room the label gets at full width, then puts everything back before the paint. The frame on screen is
    // mid-spring (or a zero-width ruler while wrapped) and a shrink-wrapped parent is only as wide as that, so neither can answer.
    const check = () => {
      const standIn = tag.querySelector<HTMLElement>(`:scope > .${styles.wrapped}`);
      const before = { className: frame.className, width: frame.style.width };
      const full = node.offsetWidth;
      frame.className = styles.frame!;
      frame.style.width = `${full}px`;
      if (standIn) standIn.style.display = "none";
      const available = Math.min(tag.clientWidth || Infinity, room.clientWidth);
      frame.className = before.className;
      frame.style.width = before.width;
      if (standIn) standIn.style.display = "";
      setWraps(available > 0 && full > available + 1);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(room);
    observer.observe(node);
    return () => observer.disconnect();
  }, [children]);
  // Letter keys carry over from the label before, so only new letters stagger, in reading order.
  const [held, setHeld] = useState(() => ({ text: children, glyphs: carryGlyphs([], children, 0), kept: new Set<string>(), round: 0 }));
  if (held.text !== children) {
    const round = held.round + 1;
    setHeld({ text: children, glyphs: carryGlyphs(held.glyphs, children, round), kept: new Set(held.glyphs.map(glyph => glyph.key)), round });
  }
  const glyphs = held.glyphs;
  const orders = useMemo(() => {
    const fresh = held.glyphs.map(glyph => !held.kept.has(glyph.key));
    return fresh.map((isNew, index) => isNew ? fresh.slice(0, index).filter(Boolean).length : 0);
  }, [held]);

  // Keep one numeric width through rapid updates. Intrinsic font changes are not label swaps, so they jump.
  useLayoutEffect(() => {
    const node = track.current;
    if (!node) return;
    let target = measure(node);
    const current = width.get();
    if (current === "auto" || reduced) width.jump(target);
    else animate(width, target, glide);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const next = measure(node);
      if (Math.abs(next - target) < .01) return;
      target = next;
      width.jump(next);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [children, reduced, width]);

  return <Tag id={id} className={className} data-text-morph="">
    <span className={styles.srOnly}>{children}</span>
    {wraps ? <motion.span key={children} className={styles.wrapped} aria-hidden="true" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : motionTokens.duration.standard, ease: enterEase }}>{children}</motion.span> : null}
    <motion.span style={{ width: wraps ? 0 : width }} className={wraps ? styles.ruler : styles.frame} aria-hidden="true"><span ref={track} className={styles.track}>
      <AnimatePresence mode="popLayout" initial={false}>
        {glyphs.map(({ char, key }, index) => {
          const order = orders[index] ?? 0;
          // New letters wait until the gliding ones have all but arrived, so they never print over one still travelling.
          return <motion.span key={key} layout={reduced ? false : "position"} className={styles.glyph}
            initial={reduced ? false : { opacity: 0, y: "0.08em", filter: `blur(${motionTokens.blur.glyph}px)` }}
            animate={{ opacity: 1, y: "0em", filter: "blur(0px)" }}
            exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: "-0.06em", filter: `blur(${motionTokens.blur.glyph}px)`, transition: { duration: motionTokens.duration.exit, ease: exitEase } }}
            transition={reduced ? { duration: 0 } : { layout: glide, default: { duration: motionTokens.duration.standard, ease: enterEase, delay: motionTokens.duration.standard + Math.min(order, 8) * motionTokens.stagger.item * .4 } }}>
            {char === " " ? "\u00a0" : char}
          </motion.span>;
        })}
      </AnimatePresence>
    </span></motion.span>
  </Tag>;
}

export default TextMorph;
