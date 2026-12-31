"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { forwardRef, useId, useImperativeHandle, useRef, useState } from "react";
import type { ComponentPropsWithoutRef, ElementRef } from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import type { Transition } from "motion/react";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { collapse } from "../../../design-system/motion/presets";
import styles from "./checkbox.module.css";

export interface CheckboxProps extends ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> {
  label?: string;
  description?: string;
  /** Validation message under the label; marks the box invalid. */
  error?: string;
  /** Shows the value without letting it change: still focusable and announced as read-only. */
  readOnly?: boolean;
}

/** Both marks share three points, so the check morphs into the dash and back instead of swapping. */
const checkPath = "M4.25 9.25 L7.25 12.25 L13.75 5.75";
const dashPath = "M4.75 9 L9 9 L13.25 9";

export const Checkbox = forwardRef<ElementRef<typeof CheckboxPrimitive.Root>, CheckboxProps>(function Checkbox(
  { label, description, error, readOnly, id, className, checked, defaultChecked, onCheckedChange, onClick, "aria-describedby": ariaDescribedBy, ...props }, ref,
) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const reduced = useReducedMotion();
  const [internal, setInternal] = useState<CheckboxPrimitive.CheckedState>(defaultChecked ?? false);
  const state = checked ?? internal;
  const on = state !== false;
  const describedBy = [description ? `${controlId}-description` : null, error ? `${controlId}-error` : null, ariaDescribedBy].filter(Boolean).join(" ") || undefined;
  const change = (next: CheckboxPrimitive.CheckedState) => { if (checked === undefined) setInternal(next); onCheckedChange?.(next); };
  const fade: Transition = { duration: on ? motionTokens.duration.instant : motionTokens.duration.fast, ease: [...motionTokens.ease.standard] };
  /** The description toggles too, so the whole block of copy is one target. The label stays the accessible name. */
  const control = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => control.current as HTMLButtonElement, []);
  return <div className={styles.field} data-readonly={readOnly || undefined}>
    {/* Read-only keeps focus and the value; preventing the click also covers Space and clicks on the label. */}
    <CheckboxPrimitive.Root {...props} id={controlId} ref={control} checked={state} onCheckedChange={change} onClick={event => { onClick?.(event); if (readOnly) event.preventDefault(); }} aria-readonly={readOnly || undefined} data-readonly={readOnly || undefined} className={[styles.box, className].filter(Boolean).join(" ")} aria-describedby={describedBy} aria-invalid={error ? true : props["aria-invalid"]} aria-label={props["aria-label"] ?? (label ? undefined : "Checkbox")}>
      {/* Invalid state is colour on the square plus the message sliding open; nothing shakes. */}
      <span className={styles.visual} aria-hidden="true">
        <motion.span className={styles.fill} initial={false} animate={{ opacity: on ? 1 : 0, scale: on ? 1 : .85 }} transition={reduced ? { duration: 0 } : { scale: motionTokens.spring.snappy, opacity: fade }} />
        <svg className={styles.mark} viewBox="0 0 18 18" fill="none" focusable="false">
          <motion.path initial={false} animate={{ d: state === "indeterminate" ? dashPath : checkPath, pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }} transition={reduced ? { duration: 0 } : { d: motionTokens.spring.morph, pathLength: motionTokens.spring.snappy, opacity: fade }} stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </CheckboxPrimitive.Root>
    {label || description || error ? <div className={styles.copy}>{label ? <label htmlFor={controlId}>{label}</label> : null}{description ? <span id={`${controlId}-description`} className={styles.description} onClick={() => control.current?.click()}>{description}</span> : null}<AnimatePresence initial={false}>{error ? <motion.span key="error" className={styles.errorSlot} {...collapse} transition={reduced ? { duration: 0 } : collapse.transition}><span id={`${controlId}-error`} className={styles.error} role="alert">{error}</span></motion.span> : null}</AnimatePresence></div> : null}
  </div>;
});

Checkbox.displayName = "Checkbox";