"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { Button } from "../../actions/button/button";
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { GlideHighlight } from "../../../design-system/motion/indicator";
import styles from "./dropdown-menu.module.css";

export interface DropdownItem {
  label: string; onSelect?: () => void; disabled?: boolean; icon?: ReactNode; destructive?: boolean; separatorBefore?: boolean;
  /** A second, quieter line. */
  description?: string;
  /** Key hint shown at the end of the row. Binding the key is the caller's job. */
  shortcut?: string;
  /** Marks the current choice with a tick. */
  checked?: boolean;
}
export interface DropdownMenuProps {
  label: string; items: DropdownItem[]; icon?: ReactNode;
  /** Short heading above the rows, such as the account or object they act on. */
  title?: string;
}

/** A new trigger label fades in while the old one leaves, and the trigger width springs to the measured text instead of snapping. */
function TriggerLabel({ text }: { text: string }) {
  const reduced = useReducedMotion();
  const measure = useRef<HTMLSpanElement>(null);
  const measured = useRef<string | null>(null);
  const [size, setSize] = useState<{ width: number | "auto"; animate: boolean }>({ width: "auto", animate: false });
  useLayoutEffect(() => {
    const node = measure.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const current = node.textContent;
      // Only a text change morphs; the first measure and font swaps settle instantly.
      const animate = measured.current !== null && measured.current !== current;
      measured.current = current;
      setSize({ width: Math.ceil(entry.borderBoxSize?.[0]?.inlineSize ?? node.offsetWidth), animate });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <motion.span className={styles.label} initial={false} animate={{ width: size.width }} transition={size.animate && !reduced ? motionTokens.spring.morph : { duration: 0 }}>
    <span ref={measure} className={styles.labelMeasure} aria-hidden="true">{text}</span>
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={text} className={styles.labelText} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : motionTokens.duration.fast }}>{text}</motion.span>
    </AnimatePresence>
  </motion.span>;
}

export function DropdownMenu({ label, items, icon, title }: DropdownMenuProps) {
  return <DropdownPrimitive.Root>
    <DropdownPrimitive.Trigger asChild><Button variant="secondary" size="sm" className={styles.trigger} type="button">{icon && <span className={styles.triggerIcon} aria-hidden="true">{icon}</span>}<TriggerLabel text={label}/><Icon icon={ArrowDown01Icon} className={styles.chevron} /></Button></DropdownPrimitive.Trigger>
    <DropdownPrimitive.Portal><DropdownPrimitive.Content className={styles.menu} sideOffset={6} align="end" collisionPadding={12} loop>
      <GlideHighlight className={styles.highlight} />
      {title && <DropdownPrimitive.Label className={styles.title}>{title}</DropdownPrimitive.Label>}
      {items.map((item, index) => <Fragment key={item.label}>
        {item.separatorBefore && <DropdownPrimitive.Separator className={styles.separator}/>}
        <DropdownPrimitive.Item className={[styles.item, item.destructive ? styles.destructive : ""].filter(Boolean).join(" ")} style={{ "--order": Math.min(index, 8) } as CSSProperties} data-tone={item.destructive ? "danger" : undefined} disabled={item.disabled} onSelect={item.onSelect} textValue={item.label}>
          {item.icon && <span className={styles.icon} aria-hidden="true">{item.icon}</span>}
          <span className={styles.text}>{item.label}{item.description && <span className={styles.description}>{item.description}</span>}</span>
          {item.shortcut && <kbd className={styles.shortcut} aria-hidden="true">{item.shortcut}</kbd>}
          {item.checked !== undefined && <svg className={styles.check} viewBox="0 0 24 24" aria-hidden="true">{item.checked && <path d="M5 13l4 4L19 7" />}</svg>}
          {item.checked && <span className={styles.srOnly}>, selected</span>}
        </DropdownPrimitive.Item>
      </Fragment>)}
    </DropdownPrimitive.Content></DropdownPrimitive.Portal>
  </DropdownPrimitive.Root>;
}

export default DropdownMenu;
