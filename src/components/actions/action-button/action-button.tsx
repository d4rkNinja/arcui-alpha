"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { useEffect, useRef, useState, type ButtonHTMLAttributes } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { ArrowRight02Icon, Cancel01Icon, Loading03Icon } from "@hugeicons/core-free-icons";
import { iconSize } from "../../../design-system/tokens/tokens";
import { Icon } from "../../../utilities/arc/icons";
import { Button, type ButtonSize, type ButtonVariant } from "../button/button";
import styles from "./action-button.module.css";

export interface ActionButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "onDrag" | "onDragEnd" | "onDragStart" | "onAnimationStart"> {
  label: string;
  successLabel?: string;
  pendingLabel?: string;
  /** Shown with a cross after a rejection, until the button resets. Pressing it runs the action again. */
  errorLabel?: string;
  onAction: () => void | Promise<void>;
  resetAfterMs?: number;
  onActionError?: (error: unknown) => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
}

type State = "idle" | "pending" | "success" | "error";

/** The trailing slot: an arrow that invites the press, then a spinner, then a drawn tick or a cross. */
function Glyph({ state }: { state: State }) {
  if (state === "pending") return <Icon icon={Loading03Icon} size={iconSize.md} className={styles.spinner} />;
  if (state === "success") return <svg className={styles.check} viewBox="0 0 24 24" aria-hidden="true"><path pathLength={1} d="M5 13l4 4L19 7" /></svg>;
  if (state === "error") return <Icon icon={Cancel01Icon} size={iconSize.md} />;
  return <Icon icon={ArrowRight02Icon} size={iconSize.md} />;
}

/** A button that runs a promise and reports it in place: working, done with a drawn tick, or failed and ready to retry. */
export function ActionButton({ label, successLabel = "Saved", pendingLabel = "Saving", errorLabel = "Try again", onAction, resetAfterMs = 2400, onActionError, className, disabled, variant = "primary", size = "md", ...props }: ActionButtonProps) {
  const reduced = useReducedMotion() ?? false;
  const [state, setState] = useState<State>("idle");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (resetTimer.current) clearTimeout(resetTimer.current); }, []);

  function settle(next: "success" | "error") {
    setState(next);
    if (resetAfterMs > 0) resetTimer.current = setTimeout(() => setState("idle"), resetAfterMs);
  }

  async function run() {
    if (state === "pending") return;
    if (resetTimer.current) clearTimeout(resetTimer.current);
    setState("pending");
    try {
      await onAction();
      settle("success");
    } catch (error) {
      settle("error");
      onActionError?.(error);
    }
  }

  const pending = state === "pending";
  const text = state === "pending" ? pendingLabel : state === "success" ? successLabel : state === "error" ? errorLabel : label;
  return <Button {...props} type={props.type ?? "button"} variant={variant} size={size} className={[styles.button, className].filter(Boolean).join(" ")} disabled={disabled}
    aria-live="polite" data-status={state === "error" ? "error" : undefined} data-phase={state}
    aria-disabled={pending || props["aria-disabled"]} aria-busy={pending} onClick={run}>
    {text}
    <span className={styles.glyph} data-nudge={state === "idle" ? "" : undefined}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={state} className={styles.glyphLayer} initial={reduced ? false : { opacity: 0, scale: .6, rotate: state === "error" ? -25 : 0 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: .6, transition: { duration: motionTokens.duration.instant } }} transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}><Glyph state={state} /></motion.span>
      </AnimatePresence>
    </span>
  </Button>;
}

export default ActionButton;
