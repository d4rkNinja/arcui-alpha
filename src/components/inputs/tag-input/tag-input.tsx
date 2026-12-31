"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { iconSize } from "../../../design-system/tokens/tokens";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent, RefObject } from "react";
import { AnimatePresence, motion, useAnimate } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { Icon } from "../../../utilities/arc/icons";
import { Add01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import styles from "./tag-input.module.css";

export interface TagInputProps {
  label: string;
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  placeholder?: string;
  description?: string;
  id?: string;
  /** Returns why a value cannot be added, or null when it can. The text stays in the field so it can be fixed. */
  validate?: (tag: string) => string | null;
  /** Common values offered under the field; choosing one adds it. */
  suggestions?: string[];
  /** Nothing can be added or removed, and the field reads as unavailable. */
  disabled?: boolean;
  /** The tags can be read and copied but not changed: no remove buttons, suggestions or typing. */
  readOnly?: boolean;
}

/** Changed words rise in and unblur while unchanged words hold still. Assistive tech reads the plain copy. */
function MotionText({ text }: { text: string }) {
  const reduced = useReducedMotion();
  const words = text.split(" ");
  return <><span className={styles.srOnly}>{text}</span><span className={styles.words} aria-hidden="true"><AnimatePresence initial={false} mode="popLayout">{words.map((word, index) => <motion.span key={`${index}:${word}`} className={styles.word}
    initial={reduced ? { opacity: 0 } : { opacity: 0, y: "0.35em", filter: `blur(${motionTokens.blur.soft}px)` }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
    exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: "-0.35em", filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } }}
    transition={reduced ? { duration: 0 } : { duration: motionTokens.duration.standard, delay: motionTokens.duration.instant, ease: [...motionTokens.ease.enter] }}>{index < words.length - 1 ? `${word} ` : word}</motion.span>)}</AnimatePresence></span></>;
}

/** Helper copy: the row opens its height on a spring, then the words settle in. */
function FieldMessage({ id, text, className }: { id?: string; text?: string; className?: string }) {
  return <AnimatePresence initial={false}>{text ? <MessageRow key="message" id={id} text={text} className={className} /> : null}</AnimatePresence>;
}

/** The row tracks the measured copy, so a longer message that wraps opens its next line instead of snapping. */
function MessageRow({ id, text, className }: { id?: string; text: string; className?: string }) {
  const reduced = useReducedMotion();
  const copyRef = useRef<HTMLSpanElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  useEffect(() => {
    const node = copyRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setHeight(entry?.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // Reduced motion mounts the row at full height: a zero-duration open would still paint one collapsed frame.
  return <motion.span className={styles.messageSlot} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height, opacity: 1 }} exit={{ height: 0, opacity: 0, transition: reduced ? { duration: 0 } : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.instant } } }} transition={reduced ? { duration: 0 } : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast } }}>
    <motion.span ref={copyRef} id={id} className={className} initial={reduced ? false : { y: "0.35em", filter: `blur(${motionTokens.blur.soft}px)` }} animate={{ y: 0, filter: "blur(0px)" }} transition={{ duration: reduced ? 0 : motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }}><MotionText text={text} /></motion.span>
  </motion.span>;
}

/**
 * Reflow without pieces passing through each other: an item glides only when it slides back along its own line into freed
 * space. One that changes line, or is pushed forward by a newcomer, fades in at its new spot instead.
 */
function useReflow(root: RefObject<HTMLElement | null>, reduced: boolean | null) {
  const spots = useRef(new Map<string, { x: number; y: number }>());
  const [, animate] = useAnimate();
  useLayoutEffect(() => {
    const next = new Map<string, { x: number; y: number }>();
    root.current?.querySelectorAll<HTMLElement>("[data-flow]").forEach(node => {
      // A leaving item is lifted out of flow by the presence wrapper; it must keep fading where it is.
      if (getComputedStyle(node).position === "absolute") return;
      const key = node.dataset.flow!;
      const spot = { x: node.offsetLeft, y: node.offsetTop };
      next.set(key, spot);
      const was = spots.current.get(key);
      // Centring in a row moves an item a couple of pixels when the row's tallest piece changes; that is still its line.
      const sameLine = !!was && Math.abs(was.y - spot.y) < node.offsetHeight / 2;
      if (!was || reduced || (sameLine && was.x === spot.x)) return;
      // Both wait out the leaving item's fade, so nothing lands on text that is still there.
      const delay = motionTokens.duration.instant;
      if (sameLine && was.x > spot.x) animate(node, { x: [was.x - spot.x, 0] }, { ...motionTokens.spring.morph, delay });
      // A fade lands where a neighbour may still be sliding out, so it starts after most of that slide.
      else animate(node, { opacity: [0, 1] }, { duration: motionTokens.duration.fast, delay: delay + motionTokens.duration.fast, ease: [...motionTokens.ease.enter] });
    });
    spots.current = next;
  });
}

/**
 * Tags keep the field still: a new tag blurs in where its text was typed while the caret glides aside, a removed tag
 * leaves its slot and the rest glide in, and the shell follows wrapped rows on a spring. Backspace or the arrow keys
 * pick a tag first, a ring glides to it, and the next Backspace removes it.
 */
export function TagInput({ label, value, defaultValue = [], onValueChange, placeholder = "Add a tag", description, id, validate, suggestions = [], disabled = false, readOnly = false }: TagInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = description ? `${inputId}-description` : undefined;
  const [internal, setInternal] = useState(defaultValue);
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const errorId = problem ? `${inputId}-error` : undefined;
  const reduced = useReducedMotion();
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const contentRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);
  const ringAt = useRef("");
  const suggestionsRef = useRef<HTMLDivElement>(null);
  // The shell follows its wrapped rows on a spring instead of jumping when a tag starts or leaves a line.
  const [height, setHeight] = useState<number | "auto">("auto");
  const tags = value ?? internal;
  const locked = disabled || readOnly;
  const active = !locked && picked !== null && tags.includes(picked) ? picked : null;
  useEffect(() => {
    const node = contentRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setHeight(node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // The ring measures the picked tag's resting box, glides between picks, and fades in place when the pick clears.
  useLayoutEffect(() => {
    const ring = ringRef.current;
    const node = active === null ? null : contentRef.current?.querySelector<HTMLElement>(`[data-tag="${CSS.escape(active)}"]`);
    if (!ring) return;
    // It leaves on the same curve as a removed tag, so a picked tag and its ring fade out as one piece.
    if (!node) { if (ringAt.current) animate(ring, reduced ? { opacity: 0 } : { opacity: 0, scale: .9 }, { duration: reduced ? 0 : motionTokens.duration.instant, ease: [...motionTokens.ease.standard] }); ringAt.current = ""; return; }
    const box = { x: node.offsetLeft, y: node.offsetTop, width: node.offsetWidth, height: node.offsetHeight };
    const at = Object.values(box).join(" ");
    if (at === ringAt.current) return;
    // A ring that is still fading from the last pick glides on to the next one, so quick Backspaces read as one motion.
    if (!reduced && (ringAt.current || Number(getComputedStyle(ring).opacity) > .02)) animate(ring, { ...box, opacity: 1, scale: 1 }, { ...motionTokens.spring.morph, opacity: { duration: motionTokens.duration.fast } });
    else animate(ring, { ...box, opacity: [0, 1], scale: [reduced ? 1 : .9, 1] }, reduced ? { duration: 0 } : { duration: 0, opacity: { duration: motionTokens.duration.fast }, scale: motionTokens.spring.snappy });
    ringAt.current = at;
  });
  function say(message: string) { setNotice(previous => previous === message ? `${message}\u00a0` : message); }
  function update(next: string[]) { if (value === undefined) setInternal(next); onValueChange?.(next); }
  function pick(tag: string | null) { setPicked(tag); if (tag !== null) say(`${tag} selected. Press Backspace to remove it.`); }
  function add() {
    const tag = draft.trim(); if (!tag || locked) return;
    const existing = tags.find(item => item.toLowerCase() === tag.toLowerCase());
    if (existing) {
      setDuplicate(existing);
      say(`${existing} is already added`);
      return;
    }
    const reason = validate?.(tag) ?? null;
    if (reason) {
      setProblem(reason);
      if (!reduced) void animate(scope.current, { x: [0, -6, 6, -3, 3, 0] }, { duration: motionTokens.duration.considered });
      return;
    }
    update([...tags, tag]); setDraft(""); setPicked(null); setProblem(null); say(`Added ${tag}`);
  }
  function suggest(tag: string) { update([...tags, tag]); setPicked(null); setProblem(null); say(`Added ${tag}`); inputRef.current?.focus(); }
  const offered = suggestions.filter(item => !tags.some(tag => tag.toLowerCase() === item.toLowerCase()));
  function remove(tag: string) { update(tags.filter(item => item !== tag)); setPicked(null); say(`Removed ${tag}`); inputRef.current?.focus(); }
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (locked) return;
    const { key, currentTarget: input } = event;
    const atStart = input.selectionStart === 0 && input.selectionEnd === 0;
    const index = active === null ? tags.length : tags.indexOf(active);
    let handled = true;
    if (key === "Enter" || key === ",") add();
    else if ((key === "Backspace" || key === "Delete") && active !== null) remove(active);
    else if (key === "Backspace" && atStart && tags.length) pick(tags[tags.length - 1]!);
    else if (key === "ArrowLeft" && (atStart || active !== null) && index > 0) pick(tags[index - 1]!);
    else if (key === "ArrowRight" && active !== null) pick(tags[index + 1] ?? null);
    else if (key === "Escape" && active !== null) pick(null);
    else handled = false;
    if (handled) event.preventDefault();
  }
  // A click on a tag picks it without taking focus from the field. The remove button keeps its own press.
  function onTagPointer(event: MouseEvent<HTMLElement>, tag?: string) {
    if (locked || (event.target as HTMLElement).closest("button")) return;
    if (!tag) { event.preventDefault(); return; }
    pick(active === tag ? null : tag); inputRef.current?.focus();
  }
  useReflow(contentRef, reduced);
  useReflow(suggestionsRef, reduced);
  const glide = reduced ? { duration: 0 } : motionTokens.spring.smooth;
  return <div className={styles.field} data-disabled={disabled || undefined} data-readonly={readOnly || undefined}>
    <label htmlFor={inputId}>{label}</label>
    <motion.div ref={scope} className={styles.control} initial={false} animate={{ height }} transition={glide}>
      <div ref={contentRef} className={styles.content} onClick={event => { if (event.target === event.currentTarget) inputRef.current?.focus(); }}>
        <span ref={ringRef} className={styles.ring} aria-hidden="true" />
        <AnimatePresence initial={false}>{!draft && !tags.length && !locked && <motion.span key="placeholder" className={styles.placeholder} aria-hidden="true"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: "0.3em", filter: `blur(${motionTokens.blur.soft}px)` }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, transition: { duration: 0 } }}
          transition={reduced ? { duration: 0 } : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }}>{placeholder}</motion.span>}</AnimatePresence>
        <AnimatePresence initial={false} mode="popLayout">{tags.map(tag => <motion.span className={styles.tag} key={tag} data-flow={tag} data-tag={tag} data-duplicate={tag === duplicate || undefined} data-picked={tag === active || undefined}
          onMouseDown={event => onTagPointer(event)} onClick={event => onTagPointer(event, tag)}
          initial={reduced ? { opacity: 0 } : { opacity: 0, scale: .9, filter: `blur(${motionTokens.blur.soft}px)` }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)", transitionEnd: { filter: "none" } }}
          exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: .9, filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } }}
          transition={reduced ? { duration: 0 } : { ...motionTokens.spring.morph, opacity: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.enter] }, filter: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] } }}><span className={styles.tagLabel}>{tag}</span>{!locked && <button type="button" onClick={() => remove(tag)} aria-label={`Remove ${tag}`}><Icon icon={Cancel01Icon} size={iconSize.sm} /></button>}</motion.span>)}</AnimatePresence>
        <motion.input data-flow="" ref={inputRef} id={inputId} value={draft} onChange={event => { setDuplicate(null); setProblem(null); setDraft(event.currentTarget.value); setPicked(null); }} onKeyDown={onKeyDown} onBlur={() => { add(); setPicked(null); setDuplicate(null); }} disabled={disabled} readOnly={readOnly} placeholder={tags.length || locked ? "" : placeholder} aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined} aria-invalid={problem ? true : undefined} />
      </div>
    </motion.div>
    <span className={styles.srOnly} aria-live="polite">{notice}</span>
    <FieldMessage id={errorId} text={problem ?? undefined} className={styles.error} />
    <span className={styles.srOnly} role="alert">{problem}</span>
    <FieldMessage id={hintId} text={description} className={styles.hint} />
    {!locked && offered.length > 0 && <div ref={suggestionsRef} className={styles.suggestions} role="group" aria-label={`Suggested ${label.toLowerCase()}`}>
      <AnimatePresence initial={false} mode="popLayout">{offered.map(item => <motion.button data-flow={item} type="button" key={item} className={styles.suggestion} onClick={() => suggest(item)}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : motionTokens.duration.instant } }} transition={reduced ? { duration: 0 } : { duration: motionTokens.duration.fast, delay: motionTokens.duration.instant }}>
        <Icon icon={Add01Icon} size={iconSize.sm} />{item}
      </motion.button>)}</AnimatePresence>
    </div>}
  </div>;
}
