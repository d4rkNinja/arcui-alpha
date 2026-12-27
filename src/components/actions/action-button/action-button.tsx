"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { useEffect, useRef, useState, type ButtonHTMLAttributes } from "react";
import { ArrowRight02Icon, Loading03Icon } from "@hugeicons/core-free-icons";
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

/** A button that runs a promise and reports it in place: working, done with a drawn tick, or failed and ready to retry. */
export function ActionButton({ label, successLabel = "Saved", pendingLabel = "Saving", errorLabel = "Try again", onAction, resetAfterMs = 2400, onActionError, className, disabled, variant = "primary", size = "md", ...props }: ActionButtonProps) {
  const [state, setState] = useState<"idle" | "pending" | "success" | "error">("idle");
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
  return <Button {...props} type={props.type ?? "button"} variant={variant} size={size} className={[styles.button, className].filter(Boolean).join(" ")} disabled={disabled}
    status={state === "success" || state === "error" ? state : "idle"} successLabel={successLabel} errorLabel={errorLabel}
    aria-disabled={pending || props["aria-disabled"]} aria-busy={pending} data-state={state} onClick={run}>
    {pending
      ? <><Icon icon={Loading03Icon} size={iconSize.md} className={styles.spinner} />{pendingLabel}</>
      : <>{label}<Icon icon={ArrowRight02Icon} size={iconSize.md} data-nudge="" /></>}
  </Button>;
}

export default ActionButton;
