"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { useState } from "react";
import type { ReactNode } from "react";
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import type { TargetAndTransition, Variants } from "motion/react";
import { motionTokens } from "../../../design-system/motion/motion-tokens";
import { GlideHighlight } from "../../../design-system/motion/indicator";
import styles from "./accordion.module.css";

export interface AccordionItem {
  title: string;
  content: ReactNode;
  /** A glyph before the question, for lists where the topic is worth scanning. */
  icon?: ReactNode;
  /** A short quiet note at the end of the row, such as a count or a state. */
  meta?: ReactNode;
}
export interface AccordionProps {
  items: AccordionItem[];
  defaultOpen?: number;
  /** "lg" suits page-level FAQs: questions at the large text size, answers at body size. */
  size?: "md" | "lg";
  /** Lets several panels stay open at once, for comparing answers. */
  multiple?: boolean;
}

/** Height follows the content on a spring that never overshoots; closed panels leave the accessibility tree once they finish collapsing. */
const panelOpen: TargetAndTransition = { height: "auto", opacity: 1, visibility: "visible" };
const panelClosed: TargetAndTransition = { height: 0, opacity: 0, transitionEnd: { visibility: "hidden" } };
/** The answer settles down into place with a brief focus pull as the panel opens. */
const contentOpen: TargetAndTransition = { y: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } };
const contentClosed: TargetAndTransition = { y: -motionTokens.distance.sm, filter: `blur(${motionTokens.blur.subtle}px)` };
const panelMotion: Variants = {
  open: { ...panelOpen, transition: { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] } } },
  closed: { ...panelClosed, transition: { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] } } },
};
const contentMotion: Variants = {
  open: { ...contentOpen, transition: { y: motionTokens.spring.smooth, filter: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] } } },
  closed: { ...contentClosed, transition: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] } },
};
/** Reduced motion: same end states in one step, so server and client render identical styles. */
const panelStill: Variants = { open: { ...panelOpen, transition: { duration: 0 } }, closed: { ...panelClosed, transition: { duration: 0 } } };
const contentStill: Variants = { open: { ...contentOpen, transition: { duration: 0 } }, closed: { ...contentClosed, transition: { duration: 0 } } };

export function Accordion({ items, defaultOpen = 0, size = "md", multiple = false }: AccordionProps) {
  const [open, setOpen] = useState<string[]>(() => defaultOpen >= 0 && defaultOpen < items.length ? [String(defaultOpen)] : []);
  const reduced = useReducedMotion();
  const rows = items.map((item, index) => {
    const expanded = open.includes(String(index));
    return <AccordionPrimitive.Item className={styles.item} value={String(index)} key={`${item.title}-${index}`}>
      <AccordionPrimitive.Header className={styles.header}>
        <AccordionPrimitive.Trigger className={styles.trigger}>
          {item.icon && <span className={styles.lead} aria-hidden="true">{item.icon}</span>}
          {/* The note sits beside the question, and drops under it when the question needs the width. */}
          <span className={styles.question}>
            <span className={styles.title}>{item.title}</span>
            {item.meta && <span className={styles.meta}>{item.meta}</span>}
          </span>
          {/* A plus whose upright folds flat into a minus. CSS carries it, so a second press turns it back mid-way. */}
          <span className={styles.icon} data-accordion-icon="" aria-hidden="true"><i /><i /></span>
        </AccordionPrimitive.Trigger>
      </AccordionPrimitive.Header>
      {/* Radix keeps semantics and ids; motion owns the height so a toggle mid-flight retargets instead of restarting. */}
      <AccordionPrimitive.Content forceMount asChild>
        <motion.div className={styles.panel} initial={false} animate={expanded ? "open" : "closed"} variants={reduced ? panelStill : panelMotion}>
          <motion.div className={styles.panelInner} data-inset={item.icon ? "" : undefined} variants={reduced ? contentStill : contentMotion}>{item.content}</motion.div>
        </motion.div>
      </AccordionPrimitive.Content>
    </AccordionPrimitive.Item>;
  });
  const className = [styles.accordion, size === "lg" ? styles.lg : ""].filter(Boolean).join(" ");
  const body = <><GlideHighlight hover={`.${styles.header}`} className={styles.glide} />{rows}</>;
  return multiple
    ? <AccordionPrimitive.Root className={className} type="multiple" value={open} onValueChange={setOpen}>{body}</AccordionPrimitive.Root>
    : <AccordionPrimitive.Root className={className} type="single" collapsible value={open[0] ?? ""} onValueChange={value => setOpen(value ? [value] : [])}>{body}</AccordionPrimitive.Root>;
}

export default Accordion;
