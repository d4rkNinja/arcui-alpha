"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.
import { iconSize } from "../../../design-system/tokens/tokens";
import type { MouseEvent, ReactNode } from "react";
import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { ArrowRight01Icon, MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { ArcLink } from "../../../utilities/arc/arc-provider";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { ElasticIndicator, GlideHighlight } from "../../../design-system/motion/indicator";
import styles from "./breadcrumb.module.css";

export interface BreadcrumbItem {
  label: string;
  href?: string;
  /** Runs when the crumb is chosen. Without an href the crumb renders as a button, for paths that live in local state. */
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  /** A small glyph before the label, such as a home or folder mark. */
  icon?: ReactNode;
}
export interface BreadcrumbProps {
  items: BreadcrumbItem[];
  ariaLabel?: string;
  /** Longer paths fold their middle crumbs into a menu, keeping the first crumb and the nearest ones. At least 2. */
  maxItems?: number;
}

type Entry = { kind: "crumb"; item: BreadcrumbItem; index: number } | { kind: "more"; hidden: BreadcrumbItem[] };

function fold(items: BreadcrumbItem[], maxItems?: number): Entry[] {
  const crumbs = items.map((item, index): Entry => ({ kind: "crumb", item, index }));
  const keep = Math.max(2, maxItems ?? items.length);
  if (items.length <= keep || items.length < 3) return crumbs;
  const tail = keep - 1;
  return [crumbs[0]!, { kind: "more", hidden: items.slice(1, items.length - tail) }, ...crumbs.slice(items.length - tail)];
}

/** Crumbs present on first render stay still; crumbs added later slide in from the path before them. */
export function Breadcrumb({ items, ariaLabel = "Breadcrumb", maxItems }: BreadcrumbProps) {
  const reduced = useReducedMotion() ?? false;
  const still = { duration: 0 };
  const path = items.map(item => item.label).join("/");
  return <nav aria-label={ariaLabel}><div className={styles.track}>
    <ElasticIndicator selector={'[aria-current="page"]'} className={styles.mark} />
    <GlideHighlight hover="a, button" className={styles.glide} />
    <ol className={styles.list}><AnimatePresence mode="popLayout" initial={false}>{fold(items, maxItems).map((entry, position) => {
      const current = entry.kind === "crumb" && entry.index === items.length - 1;
      return <motion.li key={entry.kind === "more" ? "more" : `${entry.item.label}-${entry.index}`}
        layout={reduced ? false : "position"} layoutDependency={path}
        initial={reduced ? false : { opacity: 0, x: -motionTokens.distance.md, filter: `blur(${motionTokens.blur.subtle}px)` }} animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
        exit={reduced ? { opacity: 0, transition: still } : { opacity: 0, x: -motionTokens.distance.sm, filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } }}
        transition={reduced ? still : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter], layout: motionTokens.spring.smooth }}>
        {position > 0 && <span className={styles.chevron} aria-hidden="true"><Icon icon={ArrowRight01Icon} size={iconSize.sm} /></span>}
        {entry.kind === "more" ? <Hidden items={entry.hidden} /> : <Crumb item={entry.item} current={current} />}
      </motion.li>;
    })}</AnimatePresence></ol>
  </div></nav>;
}

function Crumb({ item, current }: { item: BreadcrumbItem; current: boolean }) {
  const content = <>{item.icon && <span className={styles.icon} aria-hidden="true">{item.icon}</span>}<span className={styles.text} data-label={item.label}>{item.label}</span></>;
  if (!current && item.href) return <ArcLink href={item.href} className={styles.crumb} onClick={item.onClick}>{content}</ArcLink>;
  if (!current && item.onClick) return <button type="button" className={styles.crumb} onClick={item.onClick}>{content}</button>;
  return <span className={styles.crumb} aria-current={current ? "page" : undefined}>{content}</span>;
}

/** The folded middle of a long path. */
function Hidden({ items }: { items: BreadcrumbItem[] }) {
  return <DropdownPrimitive.Root>
    <DropdownPrimitive.Trigger asChild><button type="button" className={`${styles.crumb} ${styles.more}`} aria-label={`Show ${items.length} hidden ${items.length === 1 ? "page" : "pages"}`}><Icon icon={MoreHorizontalIcon} size={iconSize.md} /></button></DropdownPrimitive.Trigger>
    <DropdownPrimitive.Portal><DropdownPrimitive.Content className={styles.menu} sideOffset={6} align="start" collisionPadding={12} loop>
      <GlideHighlight className={styles.glide} />
      {items.map(item => <DropdownPrimitive.Item key={item.label} asChild textValue={item.label}>
        {item.href ? <ArcLink href={item.href} className={styles.row} onClick={item.onClick}>{item.icon && <span className={styles.icon} aria-hidden="true">{item.icon}</span>}{item.label}</ArcLink>
          : <button type="button" className={styles.row} onClick={item.onClick}>{item.icon && <span className={styles.icon} aria-hidden="true">{item.icon}</span>}{item.label}</button>}
      </DropdownPrimitive.Item>)}
    </DropdownPrimitive.Content></DropdownPrimitive.Portal>
  </DropdownPrimitive.Root>;
}

export default Breadcrumb;
