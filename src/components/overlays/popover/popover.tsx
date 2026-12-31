"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import * as PopoverPrimitive from "@radix-ui/react-popover";
import { forwardRef } from "react";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import styles from "./popover.module.css";

export const Popover = PopoverPrimitive.Root;
export const PopoverClose = PopoverPrimitive.Close;

/** The trigger anchors the panel, so it opts out of press-scale: a scaled rect measured on open would shift the panel as the trigger springs back. */
export const PopoverTrigger = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<typeof PopoverPrimitive.Trigger>
>(function PopoverTrigger({ className, ...props }, ref) {
  return <PopoverPrimitive.Trigger {...props} ref={ref} className={[styles.anchor, className].filter(Boolean).join(" ")}/>;
});

PopoverTrigger.displayName = "PopoverTrigger";

export const PopoverContent = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<typeof PopoverPrimitive.Content> & {
    /** Draws a small pointer from the panel to its trigger, for panels that explain one specific control. */
    arrow?: boolean;
  }
>(function PopoverContent({ className, align = "start", sideOffset = 6, collisionPadding = 10, arrow = false, children, ...props }, ref) {
  return <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      {...props}
      ref={ref}
      align={align}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      className={[styles.content, className].filter(Boolean).join(" ")}
    >
      {children}
      {arrow && <PopoverPrimitive.Arrow className={styles.arrow} width={14} height={7} />}
    </PopoverPrimitive.Content>
  </PopoverPrimitive.Portal>;
});

PopoverContent.displayName = "PopoverContent";

export interface PopoverHeaderProps extends Omit<ComponentPropsWithoutRef<"div">, "title"> {
  title: ReactNode;
  description?: ReactNode;
  /** A glyph in a tinted tile beside the title. */
  icon?: ReactNode;
}

/** A heading row for popovers that explain something, in the same arrangement as the dialog header. */
export function PopoverHeader({ title, description, icon, className, ...props }: PopoverHeaderProps) {
  return <div {...props} className={[styles.header, className].filter(Boolean).join(" ")}>
    {icon && <span className={styles.icon} aria-hidden="true">{icon}</span>}
    <div className={styles.heading}>
      <p className={styles.title}>{title}</p>
      {description && <p className={styles.description}>{description}</p>}
    </div>
  </div>;
}

/** An action bar pinned to the bottom edge of the popover. Mark a leading note with data-start. */
export function PopoverFooter({ className, ...props }: ComponentPropsWithoutRef<"div">) {
  return <div {...props} className={[styles.footer, className].filter(Boolean).join(" ")}/>;
}
