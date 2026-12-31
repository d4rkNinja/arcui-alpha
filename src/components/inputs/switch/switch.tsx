"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { forwardRef, useId, useState } from "react";
import type { ComponentPropsWithoutRef, ElementRef } from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { AnimatePresence, motion } from "motion/react";
import { collapse } from "../../../design-system/motion/presets";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import styles from "./switch.module.css";

export interface SwitchProps extends ComponentPropsWithoutRef<typeof SwitchPrimitive.Root> {
  label?: string;
  /** One quiet line under the label. */
  description?: string;
  /** Put the words first and the control at the far edge, as in a settings row. Defaults to "end" (label after the control). */
  labelPosition?: "start" | "end";
  /** A change is being saved: the thumb shows a spinner and further changes are ignored while focus stays put. */
  loading?: boolean;
  /** Why the last change did not stick. Shown under the copy, announced, and the track shakes once. */
  error?: string;
}

export const Switch = forwardRef<ElementRef<typeof SwitchPrimitive.Root>, SwitchProps>(function Switch(
  { label, description, labelPosition = "end", loading = false, error, id, className, checked, defaultChecked, onCheckedChange, "aria-describedby": ariaDescribedBy, ...props },
  ref,
) {
  const generatedId = useId();
  const reduced = useReducedMotion();
  const [internal, setInternal] = useState(defaultChecked ?? false);
  const on = checked ?? internal;
  const descriptionId = `${id ?? generatedId}-description`;
  const errorId = `${id ?? generatedId}-error`;
  const describedBy = [description ? descriptionId : null, error ? errorId : null, ariaDescribedBy].filter(Boolean).join(" ") || undefined;

  return (
    <SwitchPrimitive.Root
      {...props}
      id={id}
      ref={ref}
      checked={on}
      onCheckedChange={next => { if (loading) return; if (checked === undefined) setInternal(next); onCheckedChange?.(next); }}
      className={[styles.switch, className].filter(Boolean).join(" ")}
      data-copy={label || description || error ? "" : undefined}
      data-label={labelPosition === "start" && (label || description || error) ? "start" : undefined}
      data-error={error ? "" : undefined}
      aria-busy={loading || undefined}
      aria-describedby={describedBy}
      aria-label={props["aria-label"] ?? label}
    >
      <span className={styles.track} aria-hidden="true">
        <span className={styles.thumb} data-loading={loading ? "" : undefined}>
          {/* The tick draws itself once the thumb is on, so the state never rests on colour alone. */}
          <svg className={styles.tick} viewBox="0 0 12 12"><path pathLength={1} d="M3 6.25 5.1 8.3 9 4" /></svg>
        </span>
      </span>
      {label || description || error ? <span className={styles.copy}>{label ? <span className={styles.label}>{label}</span> : null}{description ? <span id={descriptionId} className={styles.description}>{description}</span> : null}<AnimatePresence initial={false}>{error ? <motion.span key="error" className={styles.errorSlot} {...collapse} transition={reduced ? { duration: 0 } : collapse.transition}><span id={errorId} className={styles.error} role="alert">{error}</span></motion.span> : null}</AnimatePresence></span> : null}
    </SwitchPrimitive.Root>
  );
});

Switch.displayName = "Switch";

export default Switch;
