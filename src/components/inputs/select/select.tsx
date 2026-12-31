"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { iconSize } from "../../../design-system/tokens/tokens";
import { forwardRef, useId, useState } from "react";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { Icon } from "../../../utilities/arc/icons";
import { ArrowDown01Icon, ArrowUp01Icon, UnfoldMoreIcon } from "@hugeicons/core-free-icons";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { GlideHighlight } from "../../../design-system/motion/indicator";
import styles from "./select.module.css";

export interface SelectProps extends Omit<ComponentPropsWithoutRef<typeof SelectPrimitive.Root>, "children"> {
  label: string;
  description?: string;
  placeholder?: string;
  id?: string;
  className?: string;
  /** `inline` is the bare value with a small chevron, for rows that already show the label. The label stays for assistive tech. */
  variant?: "field" | "inline";
  /** Preferred edge for the options. The menu flips if that side has too little room. */
  side?: "top" | "bottom";
  "aria-describedby"?: string;
  /** Why the current choice is not accepted. Turns the edge red, is announced, and is linked to the trigger. */
  error?: string;
  /** `icon` is an optional leading glyph or logo (16px), shown in the list and in the trigger. `description` is one quiet line under the label in the list. */
  options: { value: string; label: string; description?: string; icon?: ReactNode; disabled?: boolean }[];
}

export const Select = forwardRef<HTMLButtonElement, SelectProps>(function Select(
  { label, description, placeholder = "Select an option", options, id, className, disabled, onValueChange, variant = "field", side = "bottom", error, "aria-describedby": describedBy, ...rootProps },
  ref,
) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = description ? `${controlId}-description` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const reduceMotion = useReducedMotion();
  const [uncontrolledValue, setUncontrolledValue] = useState(rootProps.defaultValue ?? "");
  const currentValue = rootProps.value ?? uncontrolledValue;
  const index = options.findIndex((option) => option.value === currentValue);
  const shown = currentValue ? options[index]?.label ?? "" : placeholder;
  const shownIcon = currentValue ? options[index]?.icon : undefined;

  const inline = variant === "inline";

  return (
    <div className={styles.field} data-variant={variant}>
      {!inline && <label htmlFor={controlId}>{label}</label>}
      <SelectPrimitive.Root {...rootProps} disabled={disabled} onValueChange={(next) => { setUncontrolledValue(next); onValueChange?.(next); }}>
        <SelectPrimitive.Trigger
          ref={ref}
          id={controlId}
          aria-invalid={error ? true : undefined}
          aria-describedby={[describedBy, hintId, errorId].filter(Boolean).join(" ") || undefined}
          aria-label={inline ? label : undefined}
          className={[styles.trigger, className].filter(Boolean).join(" ")}
        >
          {/* Radix keeps the real value for assistive tech; the visible copy below animates between values. */}
          <span className={styles.srOnly}><SelectPrimitive.Value placeholder={placeholder} /></span>
          <span className={styles.valueText} aria-hidden="true">
            <AnimatePresence initial={false}>
              <motion.span key={currentValue ? `value-${currentValue}` : "placeholder"} data-placeholder={currentValue ? undefined : ""} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: reduceMotion ? 0 : motionTokens.duration.fast, delay: reduceMotion ? 0 : motionTokens.duration.instant } }} exit={{ opacity: 0, transition: { duration: reduceMotion ? 0 : motionTokens.duration.instant } }}>{shownIcon && <span className={styles.optionIcon}>{shownIcon}</span>}{shown}</motion.span>
            </AnimatePresence>
          </span>
          <SelectPrimitive.Icon className={styles.chevron}>
            <Icon icon={inline ? UnfoldMoreIcon : ArrowDown01Icon} size={inline ? 14 : 16} />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content className={styles.content} data-variant={variant} position="popper" side={side} align={inline ? "end" : undefined} sideOffset={4} collisionPadding={12}>
            <SelectPrimitive.ScrollUpButton className={styles.scrollButton}>
              <Icon icon={ArrowUp01Icon} size={iconSize.md} />
            </SelectPrimitive.ScrollUpButton>
            <SelectPrimitive.Viewport className={styles.viewport}>
              <GlideHighlight className={styles.highlight} />
              {!options.length && <p className={styles.empty}>No options</p>}
              {options.map((option) => (
                <SelectPrimitive.Item key={option.value} value={option.value} disabled={option.disabled} className={styles.item}>
                  {option.icon && <span className={styles.optionIcon} aria-hidden="true">{option.icon}</span>}
                  <span className={styles.itemCopy}>
                    <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                    {option.description && <span className={styles.itemDescription}>{option.description}</span>}
                  </span>
                  <SelectPrimitive.ItemIndicator className={styles.indicator}>
                    <svg className={styles.check} viewBox="0 0 16 16" width={iconSize.md} height={iconSize.md} aria-hidden="true"><path pathLength={1} d="M3.5 8.5 6.5 11.5 12.5 4.5" /></svg>
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
            <SelectPrimitive.ScrollDownButton className={styles.scrollButton}>
              <Icon icon={ArrowDown01Icon} size={iconSize.md} />
            </SelectPrimitive.ScrollDownButton>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
      {description && <span id={hintId} className={styles.hint}>{description}</span>}
      {error && <span id={errorId} className={styles.error} role="alert">{error}</span>}
    </div>
  );
});
