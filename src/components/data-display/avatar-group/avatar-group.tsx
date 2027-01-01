"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type PointerEvent } from "react";
import { AnimatePresence, motion, type Variants } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { Avatar } from "../avatar/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "../../overlays/popover/popover";
import { Button } from "../../actions/button/button";
import { cascade } from "../../../design-system/motion/presets";
import styles from "./avatar-group.module.css";

export interface AvatarGroupMember {
  name: string; src?: string; status?: "online" | "offline" | "away" | "busy";
  /** A short second line, such as a role. Shown in the name bubble and in the list behind the "+N" chip. */
  detail?: string;
}
export interface AvatarGroupProps {
  members: AvatarGroupMember[]; max?: number; size?: "sm" | "md" | "lg"; label?: string;
  /** Makes the "+N" chip a button that lists everyone it stands for. */
  expandable?: boolean;
}

/** The overflow count rolls the way it moved: more people rise in from below, fewer drop in from above. */
const rise: Variants = { hidden: (direction: number) => ({ opacity: 0, y: `${.4 * direction}em`, filter: `blur(${motionTokens.blur.subtle}px)` }), shown: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] } }, gone: (direction: number) => ({ opacity: 0, y: `${-.4 * direction}em`, filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] } }) };
// Same keys as `rise` so the settled style is identical whichever branch renders on the server.
const fade: Variants = { hidden: { opacity: 0, y: 0, filter: "blur(0px)" }, shown: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0 } }, gone: { opacity: 0, y: 0, filter: "blur(0px)", transition: { duration: 0 } } };
// A person joining or leaving opens or closes their slot, so the rest of the stack slides instead of jumping.
const slot = { initial: { width: 0, opacity: 0, scale: .95 }, animate: { width: "auto", opacity: 1, scale: 1 }, exit: { width: 0, opacity: 0, scale: .95 } };

/** The shared name bubble glides between people on an even curve and never overshoots. */
const GLIDE = { duration: motionTokens.duration.instant * 2, ease: [...motionTokens.ease.standard] as [number, number, number, number] };
/** A short hover-intent wait before the first name shows, and a grace period so crossing the gap between avatars doesn't blink. */
const SHOW_DELAY = motionTokens.duration.instant * 750;
const HIDE_DELAY = motionTokens.duration.exit * 750;

export function AvatarGroup({ members, max = 4, size = "md", label = "Team members", expandable = false }: AvatarGroupProps) {
  const reduceMotion = !!useReducedMotion();
  const visible = members.slice(0, Math.max(0, max));
  const overflow = Math.max(0, members.length - visible.length);
  const transition = reduceMotion ? { duration: 0 } : motionTokens.spring.morph;
  const [count, setCount] = useState({ overflow, direction: 1 });
  if (count.overflow !== overflow) setCount({ overflow, direction: overflow < count.overflow ? -1 : 1 });

  // v2: one bubble for the whole stack. It appears in place on the first avatar, then glides to the next one.
  const group = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const [widths, setWidths] = useState<Record<string, number>>({});
  const [tip, setTip] = useState<{ name: string; center: number; shown: boolean; arrived: boolean }>({ name: "", center: 0, shown: false, arrived: false });
  const timer = useRef(0);
  const names = visible.map(member => `${member.name} ${member.detail ?? ""}`).join("\n");
  const shownDetail = visible.find(member => member.name === tip.name)?.detail;
  useLayoutEffect(() => {
    const node = measure.current;
    if (!node) return;
    const read = () => {
      const next: Record<string, number> = {};
      node.querySelectorAll<HTMLElement>("[data-name]").forEach(item => { next[item.dataset.name!] = item.offsetWidth; });
      setWidths(next);
    };
    read();
    // A web font that arrives after the first measure is wider than the fallback, so the names are measured again.
    let live = true;
    void document.fonts?.ready.then(() => { if (live) read(); });
    return () => { live = false; };
  }, [names, size]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const hide = () => setTip(old => ({ ...old, shown: false, arrived: false }));
  function show(target: HTMLElement, name: string, delay: number) {
    const box = group.current?.getBoundingClientRect();
    const face = target.getBoundingClientRect();
    if (!box) return;
    const center = face.left - box.left + face.width / 2;
    if (tip.shown) { setTip({ name, center, shown: true, arrived: true }); return; }
    if (!delay) { setTip({ name, center, shown: true, arrived: false }); return; }
    timer.current = window.setTimeout(() => setTip({ name, center, shown: true, arrived: false }), delay);
  }
  function point(event: PointerEvent<HTMLElement>, name: string | null) {
    if (event.pointerType !== "mouse") return;
    window.clearTimeout(timer.current);
    if (!name) { timer.current = window.setTimeout(hide, HIDE_DELAY); return; }
    show(event.currentTarget, name, SHOW_DELAY);
  }
  // Keyboard and touch reach the same names: each face takes focus, which shows the bubble at once.
  function focus(event: FocusEvent<HTMLElement>, name: string) {
    window.clearTimeout(timer.current);
    show(event.currentTarget, name, 0);
  }
  function blur() {
    window.clearTimeout(timer.current);
    hide();
  }

  const rolling = <AnimatePresence mode="popLayout" initial={false} custom={count.direction}><motion.span key={overflow} className={styles.count} custom={count.direction} variants={reduceMotion ? fade : rise} initial="hidden" animate="shown" exit="gone" aria-hidden="true">+{overflow}</motion.span></AnimatePresence>;
  const width = widths[tip.name] ?? 0;
  const still = reduceMotion || !tip.arrived;
  return <div ref={group} className={[styles.group, styles[size]].join(" ")} role="group" aria-label={label} onPointerLeave={event => point(event, null)}>
    <AnimatePresence initial={false}>
      {visible.map((member) => <motion.span key={member.name} className={styles.slot} {...slot} transition={transition}
        onPointerEnter={event => point(event, member.name)}>
        <span className={styles.lift}><Avatar className={styles.avatar} name={member.name} src={member.src} status={member.status} size={size} tabIndex={0} aria-description={member.detail}
          onFocus={event => focus(event, member.name)} onBlur={blur} onKeyDown={event => { if (event.key === "Escape" && tip.shown) { event.stopPropagation(); blur(); } }} /></span>
      </motion.span>)}
      {overflow > 0 ? <motion.span key="overflow" className={styles.slot} {...slot} transition={transition} onPointerEnter={event => point(event, null)}>{expandable
        ? <Popover>
          <PopoverTrigger asChild><Button variant="secondary" iconOnly className={[styles.lift, styles.overflow, styles.more, styles[size]].join(" ")} aria-label={`${overflow} more ${label.toLowerCase()}`}>{rolling}</Button></PopoverTrigger>
          <PopoverContent className={styles.popover} align="end" aria-label={`More ${label.toLowerCase()}`}>
            <ul className={styles.people}>
              {members.slice(visible.length).map((member, index) => <motion.li key={member.name} initial={reduceMotion ? false : { opacity: 0, y: motionTokens.distance.sm }} animate={{ opacity: 1, y: 0 }} transition={reduceMotion ? { duration: 0 } : cascade(index)}>
                <Avatar name={member.name} src={member.src} status={member.status} size="md" /><span className={styles.person}><span>{member.name}</span>{member.detail && <span className={styles.detail}>{member.detail}</span>}</span>
              </motion.li>)}
            </ul>
          </PopoverContent>
        </Popover>
        : <span className={[styles.lift, styles.overflow, styles[size]].join(" ")} role="img" aria-label={`${overflow} more ${label.toLowerCase()}`}>{rolling}</span>}</motion.span> : null}
    </AnimatePresence>
    <span ref={measure} className={styles.measure} aria-hidden="true">{visible.map(member => <span key={member.name} data-name={member.name}>{member.name}{member.detail && <span className={styles.glideDetail}>{member.detail}</span>}</span>)}</span>
    <motion.span className={styles.glide} aria-hidden="true" initial={false}
      animate={{ x: tip.center - width / 2, width, opacity: tip.shown ? 1 : 0, y: tip.shown || reduceMotion ? 0 : 3 }}
      transition={{ x: still ? { duration: 0 } : GLIDE, width: still ? { duration: 0 } : GLIDE, opacity: { duration: reduceMotion ? 0 : tip.shown ? motionTokens.duration.fast : motionTokens.duration.instant }, y: { duration: reduceMotion ? 0 : motionTokens.duration.fast, ease: [...motionTokens.ease.enter] } }}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={tip.name} className={styles.glideName}
          initial={still ? false : { opacity: 0 }} animate={{ opacity: 1, transition: { duration: motionTokens.duration.fast } }} exit={{ opacity: 0, transition: { duration: motionTokens.duration.instant } }}>{tip.name}{shownDetail && <span className={styles.glideDetail}>{shownDetail}</span>}</motion.span>
      </AnimatePresence>
    </motion.span>
  </div>;
}

export default AvatarGroup;
