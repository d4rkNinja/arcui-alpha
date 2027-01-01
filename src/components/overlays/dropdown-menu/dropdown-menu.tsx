"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { Button } from "../../actions/button/button";
import { Fragment, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, ReactNode } from "react";
import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { GlideHighlight } from "../../../design-system/motion/indicator";
import { collapse } from "../../../design-system/motion/presets";
import styles from "./dropdown-menu.module.css";

export interface DropdownItem {
  label: string; onSelect?: () => void; disabled?: boolean; icon?: ReactNode; destructive?: boolean; separatorBefore?: boolean;
  /** A second, quieter line. */
  description?: string;
  /** Key hint shown at the end of the row. Binding the key is the caller's job. */
  shortcut?: string;
  /** Marks the current choice with a tick. */
  checked?: boolean;
  /** Rows for a nested menu. The row opens it on hover, ArrowRight or Enter, and the pointer can cross to it on a diagonal. */
  submenu?: DropdownItem[];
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

function itemClass(item: DropdownItem) { return [styles.item, item.destructive ? styles.destructive : ""].filter(Boolean).join(" "); }

function ItemBody({ item, reserveIcon }: { item: DropdownItem; reserveIcon: boolean }) {
  return <>
    {(item.icon || reserveIcon) && <span className={styles.icon} aria-hidden="true">{item.icon}</span>}
    <span className={styles.text}>{item.label}{item.description && <span className={styles.description}>{item.description}</span>}</span>
    {item.shortcut && <kbd className={styles.shortcut} aria-hidden="true">{item.shortcut}</kbd>}
    {item.checked !== undefined && <svg className={styles.check} viewBox="0 0 24 24" aria-hidden="true">{item.checked && <path d="M5 13l4 4L19 7" pathLength="1" />}</svg>}
  </>;
}

const phoneQuery = "(max-width: 480px)";
/** A phone has no room for a menu beside a menu, so nested rows open in place there. */
export function useNarrowMenus() {
  return useSyncExternalStore(
    notify => { const query = window.matchMedia?.(phoneQuery); query?.addEventListener("change", notify); return () => query?.removeEventListener("change", notify); },
    () => window.matchMedia?.(phoneQuery).matches ?? false,
    () => false,
  );
}

type RowProps = { className: string; style: CSSProperties; "data-tone": string | undefined; disabled: boolean | undefined; textValue: string };

function Chevron() {
  return <svg className={styles.chevronEnd} viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>;
}

/** The phone form of a submenu: the row unfolds its rows below itself and the chevron turns to match. */
function InlineSub({ item, shared, body, keepOpenOnCheck }: { item: DropdownItem; shared: RowProps; body: ReactNode; keepOpenOnCheck: boolean }) {
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  return <>
    <DropdownPrimitive.Item {...shared} aria-expanded={open} data-expanded={open ? "" : undefined} onSelect={event => { event.preventDefault(); setOpen(value => !value); }}>
      {body}
      <Chevron/>
    </DropdownPrimitive.Item>
    <AnimatePresence initial={false}>
      {open && <motion.div key="rows" className={styles.inline} {...collapse} transition={reduced ? { duration: 0 } : collapse.transition}>
        <DropdownPrimitive.Group aria-label={item.label}>{renderMenuItems(item.submenu ?? [], keepOpenOnCheck, true)}</DropdownPrimitive.Group>
      </motion.div>}
    </AnimatePresence>
  </>;
}

/** A menu beside its parent row. Escape steps back one level to that row; Radix on its own would close the whole stack. */
function SideSub({ item, shared, body, keepOpenOnCheck }: { item: DropdownItem; shared: RowProps; body: ReactNode; keepOpenOnCheck: boolean }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLDivElement>(null);
  return <DropdownPrimitive.Sub open={open} onOpenChange={setOpen}>
    <DropdownPrimitive.SubTrigger {...shared} ref={trigger}>
      {body}
      <Chevron/>
    </DropdownPrimitive.SubTrigger>
    <DropdownPrimitive.Portal><DropdownPrimitive.SubContent className={`${styles.menu} ${styles.sub}`} sideOffset={4} alignOffset={-8} collisionPadding={12} onEscapeKeyDown={event => { event.preventDefault(); setOpen(false); trigger.current?.focus(); }}>
      <GlideHighlight className={styles.highlight} />
      {renderMenuItems(item.submenu ?? [], keepOpenOnCheck)}
    </DropdownPrimitive.SubContent></DropdownPrimitive.Portal>
  </DropdownPrimitive.Sub>;
}

/**
 * The rows of a menu, nested menus included. ContextMenu renders through this too, so both menus look and behave alike.
 * Rows with `checked` are checkbox items; `keepOpenOnCheck` leaves the menu up so several can be toggled.
 */
export function renderMenuItems(items: DropdownItem[], keepOpenOnCheck = false, narrow = false): ReactNode {
  // Once one row has a glyph, the rest reserve its column so the labels stay on one line down the menu.
  const reserveIcon = items.some(item => item.icon);
  return items.map((item, index) => {
    const shared = { className: itemClass(item), style: { "--order": Math.min(index, 8) } as CSSProperties, "data-tone": item.destructive ? "danger" : undefined, disabled: item.disabled, textValue: item.label };
    const body = <ItemBody item={item} reserveIcon={reserveIcon}/>;
    let row: ReactNode;
    if (item.submenu?.length && narrow) row = <InlineSub item={item} shared={shared} body={body} keepOpenOnCheck={keepOpenOnCheck}/>;
    else if (item.submenu?.length) row = <SideSub item={item} shared={shared} body={body} keepOpenOnCheck={keepOpenOnCheck}/>;
    else if (item.checked !== undefined) row = <DropdownPrimitive.CheckboxItem {...shared} checked={item.checked} onSelect={event => { if (keepOpenOnCheck) event.preventDefault(); item.onSelect?.(); }}>{body}</DropdownPrimitive.CheckboxItem>;
    else row = <DropdownPrimitive.Item {...shared} onSelect={item.onSelect}>{body}</DropdownPrimitive.Item>;
    return <Fragment key={item.label}>
      {item.separatorBefore && <DropdownPrimitive.Separator className={styles.separator}/>}
      {row}
    </Fragment>;
  });
}
export function DropdownMenu({ label, items, icon, title }: DropdownMenuProps) {
  const narrow = useNarrowMenus();
  return <DropdownPrimitive.Root>
    <DropdownPrimitive.Trigger asChild><Button variant="secondary" size="sm" className={styles.trigger} type="button">{icon && <span className={styles.triggerIcon} aria-hidden="true">{icon}</span>}<TriggerLabel text={label}/><Icon icon={ArrowDown01Icon} className={styles.chevron} /></Button></DropdownPrimitive.Trigger>
    <DropdownPrimitive.Portal><DropdownPrimitive.Content className={styles.menu} sideOffset={6} align="end" collisionPadding={12} loop>
      <GlideHighlight className={styles.highlight} />
      {title && <DropdownPrimitive.Label className={styles.title}>{title}</DropdownPrimitive.Label>}
      {renderMenuItems(items, false, narrow)}
    </DropdownPrimitive.Content></DropdownPrimitive.Portal>
  </DropdownPrimitive.Root>;
}

export default DropdownMenu;
