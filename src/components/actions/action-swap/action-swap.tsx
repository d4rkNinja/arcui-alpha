"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { Button } from "../button/button";
import styles from "./action-swap.module.css";

export type ActionSwapTone = "neutral" | "accent" | "success" | "warning" | "quiet";

export interface ActionSwapState {
  id: string;
  label: string;
  icon?: ReactNode;
  tone?: ActionSwapTone;
  /** Shown while `onAction` runs on the way into this state, such as "Sending" before "Sent". Without it the pill folds into a round spinner. */
  pendingLabel?: string;
  /** What pressing would do, shown in place of the label while the pointer or keyboard rests on this state, such as "Unfollow" over "Following". */
  hoverLabel?: string;
  /** Milliseconds to hold this state before moving on by itself, for brief confirmations such as "Sent". */
  holdFor?: number;
}

export interface ActionSwapProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "onChange" | "onClick" | "value" | "onDrag" | "onDragEnd" | "onDragStart" | "onAnimationStart"> {
  states: ActionSwapState[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string, state: ActionSwapState) => void;
  /** Runs on press before the control moves on. Return a promise to show the working phase; a rejection shows `failureLabel`, then returns to the current state. */
  onAction?: (next: ActionSwapState, current: ActionSwapState) => void | PromiseLike<unknown>;
  failureLabel?: string;
  size?: "sm" | "md" | "lg";
}

type Phase = { kind: "idle" } | { kind: "working"; target: ActionSwapState } | { kind: "failed" };
const IDLE: Phase = { kind: "idle" };
const FAILURE_HOLD = 1800;
/** A fast response still shows the working shape long enough to read as a step, never as a flash. */
const MIN_WORKING = 450;
/** One button that moves through named states, showing the work in between and what the next press will undo. */
export function ActionSwap({ states, value, defaultValue, onValueChange, onAction, failureLabel = "Try again", size = "md", className, disabled, style, ...props }: ActionSwapProps) {
  const firstId = states[0]?.id ?? "";
  const [internalValue, setInternalValue] = useState(defaultValue ?? firstId);
  const [phase, setPhase] = useState<Phase>(IDLE);
  const [spoken, setSpoken] = useState("");
  /** Armed by arriving on the button, so the press that reached a state never shows its way out at once. */
  const [peek, setPeek] = useState(false);
  const run = useRef(0);
  const activeValue = value ?? internalValue;
  const activeIndex = Math.max(0, states.findIndex(state => state.id === activeValue));
  const activeState = states[activeIndex] ?? states[0];
  const nextState = states[(activeIndex + 1) % states.length] ?? activeState;
  const inactive = disabled || states.length < 2;
  const working = phase.kind === "working";

  function commit(next: ActionSwapState) {
    setPhase(IDLE);
    if (value === undefined) setInternalValue(next.id);
    setSpoken(next.label);
    onValueChange?.(next.id, next);
  }
  function fail() {
    setPhase({ kind: "failed" });
    setSpoken(failureLabel);
  }
  function advance() {
    if (!activeState || !nextState || inactive || working) return;
    const next = nextState, id = ++run.current;
    setPeek(false);
    let result: void | PromiseLike<unknown>;
    try { result = onAction?.(next, activeState); } catch { fail(); return; }
    if (!result || typeof result.then !== "function") { commit(next); return; }
    setPhase({ kind: "working", target: next });
    setSpoken(next.pendingLabel ?? "Working");
    const started = performance.now();
    const settle = (done: () => void) => window.setTimeout(() => { if (run.current === id) done(); }, Math.max(0, MIN_WORKING - (performance.now() - started)));
    result.then(() => settle(() => commit(next)), () => settle(fail));
  }

  // Timers read the latest props through a ref, so a parent re-render never restarts a hold.
  const latest = useRef({ commit, nextState });
  useLayoutEffect(() => { latest.current = { commit, nextState }; });
  useEffect(() => () => { run.current += 1; }, []);
  const holdFor = phase.kind === "idle" ? activeState?.holdFor : undefined;
  useEffect(() => {
    if (!holdFor) return;
    const timer = window.setTimeout(() => { const { commit: settle, nextState: next } = latest.current; if (next) settle(next); }, holdFor);
    return () => window.clearTimeout(timer);
  }, [holdFor, activeState?.id]);
  useEffect(() => {
    if (phase.kind !== "failed") return;
    const timer = window.setTimeout(() => setPhase(IDLE), FAILURE_HOLD);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (!activeState) return null;

  const view = phase.kind === "working" ? { label: phase.target.pendingLabel ?? "", icon: <span className={styles.spinner} />, tone: activeState.tone ?? "neutral" }
    : phase.kind === "failed" ? { label: failureLabel, icon: <Icon icon={AlertCircleIcon} />, tone: "danger" }
    : peek && activeState.hoverLabel && !inactive ? { label: activeState.hoverLabel, icon: undefined, tone: "danger" }
    : { label: activeState.label, icon: activeState.icon, tone: activeState.tone ?? "neutral" };
  // Success reads as a state that is on: tinted, beside solid calls to action.
  const variant = view.tone === "accent" || view.tone === "neutral" ? "primary" : view.tone === "success" ? "soft" : view.tone === "danger" ? "danger" : "secondary";
  return <>
    <Button {...props} type={props.type ?? "button"} size={size} variant={variant}
      className={[styles.button, className].filter(Boolean).join(" ")} style={style} disabled={inactive}
      aria-disabled={working || undefined} aria-busy={working || undefined} aria-label={view.label || activeState.label}
      data-phase={phase.kind} data-size={size} data-folded={working && !view.label || undefined} onClick={advance}
      onPointerEnter={event => { if (event.pointerType === "mouse") setPeek(true); }} onPointerLeave={() => setPeek(false)}
      onFocus={event => { let visible = false; try { visible = event.currentTarget.matches(":focus-visible"); } catch { visible = false; } if (visible) setPeek(true); }}
      onBlur={() => setPeek(false)}>
      {view.icon && <span className={styles.icon} data-tone={view.tone} aria-hidden="true">{view.icon}</span>}
      {view.label}
    </Button>
    <span className={styles.srOnly} role="status" aria-live="polite">{spoken}</span>
  </>;
}

export default ActionSwap;
