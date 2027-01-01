"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { RollingDigit } from "../../data-display/animated-counter/animated-counter";
import { forwardRef, useCallback, useEffect, useId, useRef, useState } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { animate, AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { pop, shake } from "../../../design-system/motion/presets";
import { pathDraw } from "../../../design-system/motion/primitives";
import styles from "./input.module.css";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  description?: string;
  error?: string;
  /** Icon or short text before the value, such as a search glyph or a currency. */
  leading?: ReactNode;
  /** Short text or a control after the value, such as a unit. */
  trailing?: ReactNode;
  /** Show a clear button while there is a value. Clearing fires onChange like typing does. */
  clearable?: boolean;
  /** Show the used and allowed character count beside the label. Needs maxLength. */
  showCount?: boolean;
  /** Draw a tick in the field once the value has been accepted. */
  success?: boolean;
  /** The value is being checked: a spinner holds the tick's place and the field reports itself busy. */
  loading?: boolean;
}

const isNumber = (word: string) => /^\d[\d.,/:]*%?$/.test(word);

/** A count in the copy, such as "12 characters", rolls only the digits that changed; a gained or lost digit opens or closes its width. */
function RollingNumber({ word }: { word: string }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState({ word, direction: 1 });
  if (shown.word !== word) setShown({ word, direction: parseFloat(word.replace(/,/g, "")) < parseFloat(shown.word.replace(/,/g, "")) ? -1 : 1 });
  const characters = word.split("");
  const transition = reduced ? { duration: 0 } : motionTokens.spring.morph;
  return <AnimatePresence initial={false}>{characters.map((character, index) => <motion.span key={characters.length - index} className={styles.column} initial={{ width: 0, opacity: 0 }} animate={{ width: "auto", opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={transition}>
    {/\d/.test(character) ? <RollingDigit digit={Number(character)} direction={shown.direction} reduced={!!reduced} /> : character}
  </motion.span>)}</AnimatePresence>;
}

/** Changed words crossfade while unchanged words hold still, and numbers roll. Assistive tech reads the plain copy. */
function MotionText({ text }: { text: string }) {
  const reduced = useReducedMotion();
  const words = text.split(" ");
  return <><span className={styles.srOnly}>{text}</span><span className={styles.words} aria-hidden="true"><AnimatePresence initial={false} mode="popLayout">{words.map((word, index) => <motion.span key={`${index}:${isNumber(word) ? "#" : word}`} className={styles.word}
    initial={{ opacity: 0 }} animate={{ opacity: 1 }}
    exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } }}
    transition={reduced ? { duration: 0 } : { duration: motionTokens.duration.standard, delay: motionTokens.duration.instant, ease: [...motionTokens.ease.enter] }}>{isNumber(word) ? <RollingNumber word={word} /> : word}{index < words.length - 1 ? " " : null}</motion.span>)}</AnimatePresence></span></>;
}

/** Helper and error copy: the row opens its height on a spring, then the words settle in. */
function FieldMessage({ id, text, className, alert }: { id?: string; text?: string; className?: string; alert?: boolean }) {
  return <AnimatePresence initial={false}>{text ? <MessageRow key="message" id={id} text={text} className={className} alert={alert} /> : null}</AnimatePresence>;
}

/** The row tracks the measured copy, so a longer message that wraps opens its next line instead of snapping. */
function MessageRow({ id, text, className, alert }: { id?: string; text: string; className?: string; alert?: boolean }) {
  const reduced = useReducedMotion();
  const copyRef = useRef<HTMLSpanElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  useEffect(() => {
    const node = copyRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => { if (entry) setHeight(entry.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight); });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // Reduced motion mounts the row at full height: a zero-duration open would still paint one collapsed frame. The presence starts
  // with initial={false}, so rows present at hydration render the same on server and client either way.
  return <motion.span className={styles.messageSlot} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height, opacity: 1 }} exit={{ height: 0, opacity: 0, transition: reduced ? { duration: 0 } : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.instant } } }} transition={reduced ? { duration: 0 } : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast } }}>
    <span ref={copyRef} id={id} className={className} role={alert ? "alert" : undefined}><MotionText text={text} /></span>
  </motion.span>;
}

/** Sets a value the way typing would, so React's onChange fires for controlled and uncontrolled fields alike. */
function typeInto(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Characters used out of maxLength, beside the label. It shows while the field has focus, and stays once the limit is close. */
function Count({ used, max }: { used: number; max: number }) {
  const ratio = used / max;
  return <span className={styles.count} data-near={ratio >= .8 && ratio < 1 ? "" : undefined} data-full={ratio >= 1 ? "" : undefined} aria-hidden="true">
    <RollingNumber word={String(used)} />/{max}
  </span>;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, description, error, leading, trailing, clearable, showCount, success, loading, id, className, onInput, ...props }, ref,
) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = description ? `${controlId}-description` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  // One message slot: an error rewords the hint in place, so only the visible line is referenced.
  const describedBy = [props["aria-describedby"], error ? errorId : hintId].filter(Boolean).join(" ") || undefined;
  const node = useRef<HTMLInputElement | null>(null);
  const setRefs = useCallback((input: HTMLInputElement | null) => {
    node.current = input;
    if (typeof ref === "function") ref(input); else if (ref) ref.current = input;
  }, [ref]);
  const [typed, setTyped] = useState(() => String(props.defaultValue ?? ""));
  const value = props.value === undefined ? typed : String(props.value);
  const invalid = error ? true : props["aria-invalid"];
  const adorned = Boolean(leading || trailing || clearable || showCount || success !== undefined || loading !== undefined);
  const control = <input {...props} id={controlId} ref={setRefs} className={[styles.input, className].filter(Boolean).join(" ")} aria-invalid={invalid} aria-busy={loading || undefined} aria-describedby={describedBy} onInput={event => { setTyped(event.currentTarget.value); onInput?.(event); }} />;
  const wrong = Boolean(invalid && invalid !== "false");
  const reduced = !!useReducedMotion();
  const shell = useRef<HTMLDivElement>(null);
  // One shake at the moment a value is refused: never on mount, and not again while it stays wrong.
  const wasWrong = useRef(wrong);
  useEffect(() => {
    const field = shell.current ?? node.current;
    if (wrong && !wasWrong.current && !reduced && field) animate(field, { x: shake.animate.x }, shake.transition);
    wasWrong.current = wrong;
  }, [wrong, reduced]);
  const status = loading ? "loading" : wrong ? "invalid" : success ? "success" : null;
  const canClear = clearable && value && !props.disabled && !props.readOnly;

  return <div className={styles.field}>
    <div className={styles.head}>
      <label className={styles.label} htmlFor={controlId}>{label}</label>
      {showCount && props.maxLength ? <Count used={value.length} max={props.maxLength} /> : null}
    </div>
    {adorned ? <div ref={shell} className={styles.shell} data-invalid={invalid === true || invalid === "true" ? "" : undefined} data-disabled={props.disabled ? "" : undefined} data-readonly={props.readOnly ? "" : undefined} onPointerDown={event => { if (event.target === event.currentTarget) { event.preventDefault(); node.current?.focus(); } }}>
      {leading && <span className={styles.affix}>{leading}</span>}
      {control}
      {/* The clear button and the status mark leave the way they came; popping them out of flow keeps the value from sliding twice. */}
      <AnimatePresence initial={false} mode="popLayout">{canClear ? <motion.button key="clear" {...pop} type="button" className={styles.clear} aria-label="Clear value" aria-controls={controlId} onClick={() => { const input = node.current; if (!input) return; typeInto(input, ""); setTyped(""); input.focus(); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" /></svg></motion.button> : null}</AnimatePresence>
      {trailing && <span className={styles.affix}>{trailing}</span>}
      {success !== undefined || loading !== undefined || status ? <span className={styles.status} aria-hidden="true">
        <AnimatePresence initial={false} mode="popLayout">{status ? <motion.span key={status} {...pop} className={styles[status]}>
          {status === "loading" ? null : <svg viewBox="0 0 24 24"><motion.path d={status === "invalid" ? "M12 7v6M12 17h.01" : "M5 13l4 4L19 7"} {...pathDraw({ reduced, wait: motionTokens.duration.instant })} /></svg>}
        </motion.span> : null}</AnimatePresence>
      </span> : null}
    </div> : control}
    <FieldMessage id={error ? errorId : hintId} text={error || description} className={error ? styles.error : styles.description} alert={!!error} />
  </div>;
});

Input.displayName = "Input";
