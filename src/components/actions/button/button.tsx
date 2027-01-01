"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { forwardRef, isValidElement, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ButtonHTMLAttributes, ReactNode, RefObject } from "react";
import { AnimatePresence, animate, motion, useIsPresent, useMotionValue } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import type { TargetAndTransition, Variants } from "motion/react";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import styles from "./button.module.css";

export type ButtonVariant = "primary" | "secondary" | "soft" | "ghost" | "danger";
export type ButtonSize = "xs" | "sm" | "md" | "lg";
export type ButtonStatus = "idle" | "loading" | "success" | "error";

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onDrag" | "onDragEnd" | "onDragStart" | "onAnimationStart"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Square icon control. Supply an accessible name with aria-label or aria-labelledby. */
  iconOnly?: boolean;
  loading?: boolean;
  /** Label shown beside the spinner while loading, such as "Uploading". The button springs to fit it. Without it the spinner takes the label's place and the width holds. */
  loadingLabel?: ReactNode;
  /** The outcome of the action the button ran. The label morphs in place and the button springs to its new width. */
  status?: ButtonStatus;
  /** Label shown while status is "success". */
  successLabel?: ReactNode;
  /** Label shown while status is "error". */
  errorLabel?: ReactNode;
  /** A key hint shown after the label, also exposed through aria-keyshortcuts. Binding the key is the caller's job. */
  shortcut?: string;
}

/** The tick or cross of a finished action. Decorative: the label beside it says what happened. */
function StatusMark({ ok, className }: { ok: boolean; className: string }) {
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true"><path pathLength={1} d={ok ? "M5 13l4 4L19 7" : "M7 7l10 10M17 7L7 17"} /></svg>;
}

/** Icon buttons press a little deeper, wide buttons a little less, so every size reads as the same push. */
const pressVariants: Variants = {
  pressed: (button: RefObject<HTMLButtonElement | null>) => {
    const node = button.current;
    const width = node?.offsetWidth ?? 0;
    // A theme can set the press depth with --press-scale / --press-scale-icon (the v2 layer presses lighter); without them the defaults apply.
    const styles = node ? getComputedStyle(node) : null;
    const base = parseFloat(styles?.getPropertyValue("--press-scale") ?? "") || motionTokens.press.scale;
    const icon = parseFloat(styles?.getPropertyValue("--press-scale-icon") ?? "") || motionTokens.press.icon;
    return { scale: width > 220 ? 1 - (1 - base) / 2 : width && width <= 48 ? icon : base, transition: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } };
  },
};

const soft = `blur(${motionTokens.blur.subtle}px)`;
/* `transitionEnd` drops the filter once settled, so a resting label keeps crisp text. */
const rest: TargetAndTransition = { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transitionEnd: { filter: "none" } };
/** A soft focus pull in place: the two labels overlap briefly, so the key is never blank mid-change. */
const textIn: TargetAndTransition = { opacity: 0, y: 0, filter: soft };
const textOut: TargetAndTransition = { opacity: 0, filter: soft, transition: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } };
const iconIn: TargetAndTransition = { opacity: 0, scale: .85, filter: soft };
const iconOut: TargetAndTransition = { opacity: 0, filter: soft, transition: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } };
const fadeIn: TargetAndTransition = { opacity: 1, y: 0, scale: 1 };
const fadeOut: TargetAndTransition = { opacity: 0, transition: { duration: 0 } };
/** Scale rides the spring; opacity and focus tween. */
const iconEnter = { ...motionTokens.spring.snappy, opacity: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.enter] }, filter: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.enter] } } as const;

/** A key for the label content: text plus element names, so a new label or icon crossfades while prop-only updates stay in place. */
function labelKey(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number" || typeof node === "bigint") return String(node);
  if (Array.isArray(node)) return node.map(labelKey).join("");
  if (!isValidElement(node)) return "";
  const type = node.type as string | { displayName?: string; name?: string };
  return `<${typeof type === "string" ? type : type?.displayName ?? type?.name ?? ""}>${labelKey((node.props as { children?: ReactNode }).children)}`;
}

/** Springs the slot to the natural width of the incoming label when it changes, so a new label never snaps the button's size.
 *  The outgoing label is out of flow at once, so it never holds the old width. Other resizes (a late web font, a parent reflow) jump straight to the new width, so nothing wobbles on first paint. */
function useMorphWidth(content: RefObject<HTMLElement | null>, key: string, reduced: boolean) {
  const width = useMotionValue<number | "auto">("auto");
  const lastKey = useRef(key), armedUntil = useRef(0);
  useLayoutEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    armedUntil.current = performance.now() + 700;
  }, [key]);
  useEffect(() => {
    const node = content.current, slot = node?.parentElement;
    if (!node || !slot || typeof ResizeObserver === "undefined") return;
    let measured = false;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const next = entry.contentRect.width;
      if (!next || !measured || reduced || performance.now() > armedUntil.current) { measured = next > 0; width.jump(next || "auto"); delete slot.dataset.morphing; return; }
      slot.dataset.morphing = "";
      animate(width, next, { ...motionTokens.spring.morph, onComplete: () => { delete slot.dataset.morphing; } });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [content, reduced, width]);
  return width;
}

function LabelPhase({ children, icon, reduced }: { children: ReactNode; icon: boolean; reduced: boolean }) {
  const present = useIsPresent();
  return <motion.span className={styles.labelPhase} aria-hidden={present ? undefined : true} initial={reduced ? fadeIn : icon ? iconIn : textIn} animate={rest} variants={{ leave: (quick: boolean) => reduced || quick ? fadeOut : icon ? iconOut : textOut }} exit="leave" transition={reduced ? { duration: 0 } : icon ? iconEnter : { duration: motionTokens.duration.standard, delay: motionTokens.duration.instant * .25, ease: [...motionTokens.ease.enter] }}>{children}</motion.span>;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", iconOnly = false, loading: loadingProp = false, loadingLabel, status, successLabel = "Done", errorLabel = "Try again", shortcut, disabled, children: label, onClick, ...props },
  ref,
) {
  const reduceMotion = useReducedMotion() ?? false;
  const loading = loadingProp || status === "loading";
  const outcome = status === "success" || status === "error";
  /* With its own label, loading is a morph of the content: the icon becomes a spinner and the words change in place. */
  const narrated = loading && !iconOnly && loadingLabel != null;
  const children = narrated ? <><span className={styles.spinner} aria-hidden="true" />{loadingLabel}</>
    : outcome ? <><StatusMark ok={status === "success"} className={styles.statusMark} />{iconOnly ? null : status === "success" ? successLabel : errorLabel}</> : label;
  /* A label the spinner was covering must not flash back for a moment when the result replaces it. */
  const spinning = loading && !narrated;
  const [wasSpinning, setWasSpinning] = useState(spinning);
  useEffect(() => { queueMicrotask(() => setWasSpinning(spinning)); }, [spinning]);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLSpanElement>(null);
  const key = outcome ? status + labelKey(children) : labelKey(children);
  const width = useMorphWidth(contentRef, key, reduceMotion);
  const setRefs = useCallback((node: HTMLButtonElement | null) => {
    buttonRef.current = node;
    if (typeof ref === "function") ref(node); else if (ref) ref.current = node;
  }, [ref]);
  // A trigger that anchors a menu, popover, or dialog keeps its rect still while pressed, so the layer never measures a scaled anchor.
  // Radix triggers (asChild) pass aria-haspopup or data-state through; the stylesheet repeats the guard.
  const popup = props["aria-haspopup"];
  const anchorsLayer = (popup !== undefined && popup !== false && popup !== "false") || props.role === "combobox" || (props as Record<string, unknown>)["data-state"] !== undefined;
  const inert = disabled || loading || props["aria-disabled"] === true || props["aria-disabled"] === "true";
  const classes = [styles.button, styles[variant], styles[size], iconOnly && styles.iconOnly, className].filter(Boolean).join(" ");

  return (
    <motion.button
      ref={setRefs}
      tabIndex={props.tabIndex ?? 0}
      className={classes}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-keyshortcuts={shortcut}
      data-status={status === "idle" ? undefined : status}
      /* Only buttons that report an outcome announce their label changes. */
      aria-live={status === undefined ? undefined : "polite"}
      custom={buttonRef}
      variants={pressVariants}
      whileTap={reduceMotion || anchorsLayer || inert ? undefined : "pressed"}
      transition={motionTokens.spring.snappy}
      {...props}
      // Loading keeps the button focusable (a disabled button would drop keyboard focus mid-action) and swallows presses instead.
      aria-disabled={loading || props["aria-disabled"] || undefined}
      onClick={loading ? event => event.preventDefault() : onClick}
    >
      <AnimatePresence initial={false}>
        {loading && !narrated ? <motion.span key="loader" className={styles.loader} aria-hidden="true" initial={reduceMotion ? false : { opacity: 0, scale: .7 }} animate={{ opacity: 1, scale: 1 }} exit={reduceMotion ? fadeOut : { ...iconOut, scale: .8 }} transition={reduceMotion ? { duration: 0 } : { ...iconEnter, opacity: { duration: motionTokens.duration.fast, delay: motionTokens.duration.instant } }}><span className={styles.spinner} /></motion.span> : null}
      </AnimatePresence>
      <motion.span className={[styles.labelSlot, loading && !narrated ? styles.loadingLabel : ""].filter(Boolean).join(" ")} style={{ width }}>
        <span ref={contentRef} className={styles.labelContent}>
          {/* The outgoing label is lifted out of flow by the stylesheet, centred, so it never jumps sideways or holds the old width. */}
          <AnimatePresence initial={false} custom={wasSpinning && !spinning}>
            <LabelPhase key={key} icon={!/\S/.test(key.replace(/<[^>]*>/g, ""))} reduced={reduceMotion}>{children}</LabelPhase>
          </AnimatePresence>
        </span>
      </motion.span>
      {shortcut && !iconOnly ? <kbd className={styles.shortcut} aria-hidden="true">{shortcut}</kbd> : null}
    </motion.button>
  );
});

Button.displayName = "Button";

export default Button;
