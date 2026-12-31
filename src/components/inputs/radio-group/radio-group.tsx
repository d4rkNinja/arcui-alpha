"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.
import { useId } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { GlideHighlight } from "../../../design-system/motion/indicator";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { swap, transitions } from "../../../design-system/motion/presets";
import { spring } from "../../../design-system/tokens/tokens";
import styles from "./radio-group.module.css";

export interface RadioOption {
  value: string;
  label: string;
  description?: string;
  /** Short value on the far edge of the row, such as a price or a duration. */
  meta?: string;
  disabled?: boolean;
}

export interface RadioGroupProps {
  label: string;
  options: RadioOption[];
  value: string;
  onValueChange: (value: string) => void;
  name?: string;
  /** One quiet line under the legend. */
  description?: string;
  disabled?: boolean;
  /** Marks the group and its options as needing a different choice. */
  invalid?: boolean;
}

/**
 * A list of radio rows. Attention glides over the rows while one accent frame travels to the chosen row; the dot springs in on
 * selection. Arrow keys move and select like a native radio group, and every row is a 44px touch target.
 */
export function RadioGroup({ label, options, value, onValueChange, name, description, disabled = false, invalid = false }: RadioGroupProps) {
  const id = useId();
  const reduced = useReducedMotion();
  const descriptionId = `${id}-description`;
  return <fieldset className={styles.group} disabled={disabled} aria-invalid={invalid || undefined} aria-describedby={description ? descriptionId : undefined} data-invalid={invalid || undefined}>
    <legend>{label}</legend>
    {/* The line swaps in place, so a validation message is noticed without the list jumping. */}
    <span className={styles.descriptionSlot} aria-live="polite">
      <AnimatePresence mode="popLayout" initial={false}>
        {description ? <motion.span key={description} id={descriptionId} className={styles.description} {...swap(1)} exit={{ ...swap(1).exit, transition: transitions.instant }} transition={{ ...transitions.enter, delay: reduced ? 0 : transitions.instant.duration }} {...(reduced ? { initial: false as const, exit: { opacity: 0, transition: { duration: 0 } } } : {})}>{description}</motion.span> : null}
      </AnimatePresence>
    </span>
    <div className={styles.options}>
      <GlideHighlight selector={'.option:has(input:focus-visible)'} hover=".option:not([data-disabled])" className={styles.highlight} />
      {options.map(option => {
        const checked = value === option.value;
        const off = disabled || option.disabled;
        return <label className={styles.option} key={option.value} data-disabled={off || undefined}>
          <input type="radio" name={name ?? id} value={option.value} checked={checked} disabled={off} onChange={() => onValueChange(option.value)} />
          {checked && <motion.span aria-hidden="true" className={styles.frame} layoutId={`${id}-frame`} layoutDependency={value} transition={reduced ? { duration: 0 } : spring.glide} />}
          <span className={styles.mark} aria-hidden="true">
            <motion.span className={styles.dot} initial={false} animate={checked ? { scale: 1, opacity: 1 } : { scale: .4, opacity: 0 }} transition={reduced ? { duration: 0 } : { ...motionTokens.spring.snappy, opacity: { duration: checked ? motionTokens.duration.fast : motionTokens.duration.instant } }} />
          </span>
          <span className={styles.copy}><strong>{option.label}</strong>{option.description && <small>{option.description}</small>}</span>
          {option.meta && <span className={styles.meta}>{option.meta}</span>}
        </label>;
      })}
    </div>
  </fieldset>;
}