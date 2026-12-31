"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { iconSize } from "../../../design-system/tokens/tokens";
import { Button } from "../../actions/button/button";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { AnimatePresence, animate, motion, useMotionValue } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import type { AnimationPlaybackControls, Transition } from "motion/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { dialog as dialogMotion } from "../../../design-system/motion/presets";
import styles from "./dialog.module.css";

/** Mirrors the open state so the content can stay mounted while it animates out, and retarget mid-flight if it is reopened or closed early. */
const OpenContext = createContext<boolean | null>(null);

export function Dialog({ open: openProp, defaultOpen = false, onOpenChange, ...props }: ComponentPropsWithoutRef<typeof DialogPrimitive.Root>) {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const open = openProp ?? uncontrolled;
  const setOpen = useCallback((next: boolean) => { if (openProp === undefined) setUncontrolled(next); onOpenChange?.(next); }, [openProp, onOpenChange]);
  return <OpenContext.Provider value={open}><DialogPrimitive.Root {...props} open={open} onOpenChange={setOpen}/></OpenContext.Provider>;
}

export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export interface DialogContentProps extends ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  title: string;
  description?: string;
  children?: ReactNode;
  /** A glyph in a tinted tile beside the title. Use it when the dialog is about one thing: an upload, a deletion. */
  icon?: ReactNode;
  /** Colour of the icon tile. */
  tone?: "accent" | "danger" | "warning" | "success";
  /** Actions, pinned under the scrolling body. Put the primary one last; mark a leading note with data-start. */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}

const fade: Transition = { duration: 0 };
const SHEET_QUERY = "(max-width: 640px)";
/** Under 640px the dialog is a sheet anchored to the bottom edge (see dialog.module.css), so it travels in from below instead of scaling up. */
function useSheetLayout() {
  return useSyncExternalStore(
    notify => { const query = window.matchMedia(SHEET_QUERY); query.addEventListener("change", notify); return () => query.removeEventListener("change", notify); },
    () => window.matchMedia(SHEET_QUERY).matches,
    () => false,
  );
}
/** The sheet leaves along the path it arrived on, a little faster. */
const sheetLeave: Transition = { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.standard] };
const leave: Transition = { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] };

function SwapText({ text }: { text: string }) {
  const reduced = useReducedMotion();
  return <AnimatePresence mode="popLayout" initial={false}>
    <motion.span key={text} className={styles.swap} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? fade : leave}>{text}</motion.span>
  </AnimatePresence>;
}

/** Springs to the new content height when the dialog moves to another step (its title or description changes). Every other
 *  resize, such as typing or a font swap, follows at once, and it only clips while it moves so focus rings stay whole. */
function StepFrame({ step, children }: { step: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  const frame = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const height = useMotionValue<number | "auto">("auto");
  const changedAt = useRef(0);
  const shown = useRef(step);
  useLayoutEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    changedAt.current = performance.now();
  }, [step]);
  useEffect(() => {
    const node = content.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    let last: number | undefined;
    let controls: AnimationPlaybackControls | undefined;
    const settle = () => { height.jump("auto"); if (frame.current) Object.assign(frame.current.style, { overflow: "", height: "auto" }); };
    const observer = new ResizeObserver(() => {
      const next = node.offsetHeight;
      const from = last;
      last = next;
      controls?.stop();
      if (reduced || from === undefined || from === next || performance.now() - changedAt.current > 160) return settle();
      if (frame.current) Object.assign(frame.current.style, { overflow: "hidden", height: `${from}px` });
      controls = animate(height, [from, next], { ...motionTokens.spring.smooth, onComplete: settle });
    });
    observer.observe(node);
    return () => { observer.disconnect(); controls?.stop(); };
  }, [height, reduced]);
  return <motion.div ref={frame} style={{ height }}><div ref={content} className={styles.frame}>{children}</div></motion.div>;
}

export function DialogContent({ title, description, children, className, onPointerDownOutside, icon, tone = "accent", footer, size = "md", ...props }: DialogContentProps) {
  const open = useContext(OpenContext);
  const reduced = useReducedMotion();
  const sheet = useSheetLayout();
  // When the open state last changed. Radix waits for the click before treating a press as outside, and a press on the trigger
  // while the dialog leaves reopens it first, so that press must not close it again.
  const change = useRef({ open, at: 0 });
  useLayoutEffect(() => { change.current = { open, at: performance.now() }; }, [open]);
  const pressOutside: DialogContentProps["onPointerDownOutside"] = event => {
    onPointerDownOutside?.(event);
    if (open !== null && (!change.current.open || event.detail.originalEvent.timeStamp < change.current.at)) event.preventDefault();
  };
  const classes = [styles.content, className].filter(Boolean).join(" ");
  const inner = <>
    <div className={styles.header}>
      {icon && <span className={styles.tile} data-tone={tone} aria-hidden="true">{icon}</span>}
      <div className={styles.heading}>
        <DialogPrimitive.Title className={styles.title}><SwapText text={title}/></DialogPrimitive.Title>
        {description ? <DialogPrimitive.Description className={styles.description}><SwapText text={description}/></DialogPrimitive.Description> : null}
      </div>
      <DialogPrimitive.Close asChild><Button iconOnly type="button" variant="ghost" size="sm" className={styles.close} aria-label="Close dialog"><Icon icon={Cancel01Icon} size={iconSize.md} /></Button></DialogPrimitive.Close>
    </div>
    {/* Always mounted, so a step that drops or adds the body springs the sheet to its new height. */}
    <div className={styles.body}><StepFrame step={`${title}\n${description ?? ""}`}>{children}</StepFrame></div>
    {footer ? <div className={styles.footer}>{footer}</div> : null}
  </>;
  // Under a bare Radix root the open state is unknown here, so CSS keyframes keyed off data-state animate the layers instead.
  if (open === null) return <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className={`${styles.overlay} ${styles.keyframes}`}/>
    <DialogPrimitive.Content {...props} data-size={size} onPointerDownOutside={pressOutside} className={`${classes} ${styles.keyframes}`}>{inner}</DialogPrimitive.Content>
  </DialogPrimitive.Portal>;
  // The overlay fades while the dialog rises 8px and scales up on a spring. Closing is shorter and quieter, and starts from wherever the entrance is.
  return <AnimatePresence>
    {open && <DialogPrimitive.Portal key="dialog" forceMount>
      <DialogPrimitive.Overlay asChild forceMount><motion.div className={styles.overlay} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: reduced ? fade : leave }} transition={reduced ? fade : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }}/></DialogPrimitive.Overlay>
      <DialogPrimitive.Content {...props} onPointerDownOutside={pressOutside} asChild forceMount>
        <motion.div className={classes} data-size={size} data-layout={sheet ? "sheet" : undefined} initial={reduced ? { opacity: 0 } : sheet ? { y: "100%" } : dialogMotion.initial} animate={sheet && !reduced ? { y: 0 } : dialogMotion.animate} exit={reduced ? { opacity: 0, transition: fade } : sheet ? { y: "100%", transition: sheetLeave } : dialogMotion.exit} transition={reduced ? fade : { default: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] }, filter: { duration: motionTokens.duration.instant } }}>{inner}</motion.div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>}
  </AnimatePresence>;
}
