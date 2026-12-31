"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.
// Rebuilt on the dropdown primitive with a point anchor, so both menus share rows, nesting, typeahead and motion.

import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import { Copy01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { iconSize } from "../../../design-system/tokens/tokens";
import { GlideHighlight } from "../../../design-system/motion/indicator";
import { Icon } from "../../../utilities/arc/icons";
import { renderMenuItems, useNarrowMenus } from "../dropdown-menu/dropdown-menu";
import menu from "../dropdown-menu/dropdown-menu.module.css";
import styles from "./context-menu.module.css";

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  onSelect?: () => void;
  disabled?: boolean;
  destructive?: boolean;
  /** Makes the row a toggle. The menu stays open so several can be switched in one visit. */
  checked?: boolean;
  /** A second, quieter line. */
  description?: string;
  /** Key hint shown at the end of the row. Binding the key is the caller's job. */
  shortcut?: string;
  /** Draws a hairline above this row to start a new group. */
  separatorBefore?: boolean;
  /** Rows for a nested menu. The row opens it on hover, ArrowRight or Enter. */
  submenu?: ContextMenuItem[];
}

export interface ContextMenuProps {
  children: ReactNode;
  items: ContextMenuItem[];
  label?: string;
  /** Short heading above the rows, such as the name of the thing they act on. */
  title?: string;
}

const never = () => () => {};

export function ContextMenu({ children, items, label = "Context menu", title }: ContextMenuProps) {
  const [open, setOpen] = useState(false);
  const narrow = useNarrowMenus();
  // The anchor is portalled to the body (client only), so a transformed ancestor cannot offset the pointer position.
  const client = useSyncExternalStore(never, () => true, () => false);
  // Each open gets its own key, so reopening at a new point grows a fresh menu there instead of teleporting the old one.
  const [point, setPoint] = useState({ x: 0, y: 0, key: 0 });
  const target = useRef<HTMLDivElement>(null);
  // A primary press on the target while the menu is open closes it; the click that follows must not reopen it.
  const pressedWhileOpen = useRef(false);
  // A press or focus elsewhere closes the menu and keeps focus where the person put it.
  const leftByOutside = useRef(false);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('[role="menu"]')) return;
      setOpen(false);
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open]);

  function show(x: number, y: number) {
    leftByOutside.current = false;
    setPoint(current => ({ x, y, key: current.key + 1 }));
    setOpen(true);
  }
  function showBelow() {
    const rect = target.current?.getBoundingClientRect();
    if (rect) show(rect.left + 12, rect.bottom + 4);
  }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " " || event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      showBelow();
    }
  }
  function onClick() {
    if (pressedWhileOpen.current) { pressedWhileOpen.current = false; return; }
    showBelow();
  }

  return <>
    <div ref={target} className={styles.target} tabIndex={0} role="group" aria-label={label} aria-haspopup="menu" data-open={open || undefined}
      onPointerDown={event => { pressedWhileOpen.current = open && event.button === 0; }}
      onClick={onClick}
      onContextMenu={event => { event.preventDefault(); show(event.clientX, event.clientY); }}
      onKeyDown={onKeyDown}>
      {children}
    </div>
    <DropdownPrimitive.Root open={open} onOpenChange={setOpen} modal={false}>
      {client && point.key > 0 && createPortal(<DropdownPrimitive.Trigger asChild><span className={styles.anchor} style={{ left: point.x, top: point.y }} tabIndex={-1} aria-hidden="true" /></DropdownPrimitive.Trigger>, document.body)}
      <DropdownPrimitive.Portal>
        <DropdownPrimitive.Content key={point.key} className={`${menu.menu} ${styles.menu}`} aria-label={label} aria-labelledby={undefined} side="bottom" align="start" sideOffset={0} collisionPadding={8} loop
          onInteractOutside={() => { leftByOutside.current = true; }}
          onCloseAutoFocus={event => { event.preventDefault(); if (!leftByOutside.current) target.current?.focus({ preventScroll: true }); }}>
          <GlideHighlight className={menu.highlight} />
          {title && <DropdownPrimitive.Label className={menu.title}>{title}</DropdownPrimitive.Label>}
          {renderMenuItems(items, true, narrow)}
        </DropdownPrimitive.Content>
      </DropdownPrimitive.Portal>
    </DropdownPrimitive.Root>
  </>;
}

export const contextMenuExampleItems: ContextMenuItem[] = [
  { id: "copy", label: "Copy link", icon: <Icon icon={Copy01Icon} size={iconSize.md} /> },
  { id: "delete", label: "Delete project", icon: <Icon icon={Delete02Icon} size={iconSize.md} />, destructive: true },
];

export default ContextMenu;
