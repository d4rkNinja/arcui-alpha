"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { Button } from "../../actions/button/button";
import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEvent } from "react";
import { ArrowLeft01Icon, ArrowLeftDoubleIcon, ArrowRight01Icon, ArrowRightDoubleIcon, MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { AnimatePresence, motion } from "motion/react";
import { ElasticIndicator } from "../../../design-system/motion/indicator";
import { swap } from "../../../design-system/motion/presets";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import styles from "./pagination.module.css";

export interface PaginationProps {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  label?: string;
  /** With `pageSize`, shows which rows are on screen, such as "11 to 20 of 117". */
  total?: number;
  pageSize?: number;
}

type Slot = { key: string; page: number; gap?: "back" | "ahead" };

/** Grouped digits in a fixed locale, so the server and the browser print the same first render. */
const number = new Intl.NumberFormat("en-US");

/** A fixed number of slots, so the row never changes width: first and last stay put and a gap jumps the distance between. */
function slots(current: number, count: number, size: 5 | 7): Slot[] {
  const page = (number: number): Slot => ({ key: `page-${number}`, page: number });
  if (count <= size) return Array.from({ length: count }, (_, index) => page(index + 1));
  const jump = size === 7 ? 5 : 3;
  const back: Slot = { key: "back", gap: "back", page: Math.max(1, current - jump) };
  const ahead: Slot = { key: "ahead", gap: "ahead", page: Math.min(count, current + jump) };
  const edge = size - 2;
  if (current < edge) return [...Array.from({ length: edge }, (_, index) => page(index + 1)), ahead, page(count)];
  if (current > count - edge + 1) return [page(1), back, ...Array.from({ length: edge }, (_, index) => page(count - edge + 1 + index))];
  const around = size === 7 ? [current - 1, current, current + 1] : [current];
  return [page(1), back, ...around.map(page), ahead, page(count)];
}

export function Pagination({ page, pageCount, onPageChange, label = "Pagination", total, pageSize }: PaginationProps) {
  const navRef = useRef<HTMLElement>(null);
  const safePageCount = Math.max(0, Math.floor(pageCount));
  const currentPage = safePageCount > 0 ? Math.min(Math.max(1, Math.floor(page)), safePageCount) : 0;
  // Which way the last change went, so numbers that slide into the row arrive from that side.
  const [turn, setTurn] = useState({ page: currentPage, direction: 1 });
  if (turn.page !== currentPage) setTurn({ page: currentPage, direction: currentPage > turn.page ? 1 : -1 });
  // Keyboard changes are frequent and deliberate, so the pill jumps instead of travelling.
  const [keyboard, setKeyboard] = useState(false);
  const [compact, setCompact] = useState(false);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const parent = navRef.current?.parentElement;
    if (!parent) return;
    // Seven numbers and two arrows must fit on one line at the current slot size, which grows with density, brand and touch.
    const measure = () => {
      const slot = navRef.current?.querySelector("button")?.offsetHeight ?? 0;
      setCompact(slot > 0 && parent.clientWidth < slot * 9.5);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [safePageCount]);

  if (!safePageCount) return <nav className={styles.nav} aria-label={label} />;
  const go = (next: number) => (event: MouseEvent) => { setKeyboard(event.detail === 0); onPageChange(next); };
  const summary = total !== undefined && pageSize !== undefined && total > 0;
  return <nav ref={navRef} className={styles.nav} aria-label={label}>
    {/* The range rolls the way the pages turned. */}
    {summary && <p className={styles.summary}><span className={styles.range}><AnimatePresence initial={false} mode="popLayout">
      <motion.strong key={currentPage} className={styles.figure} {...swap(turn.direction > 0 ? 1 : -1)} {...(keyboard || reduced ? { initial: false, exit: { opacity: 0, transition: { duration: 0 } } } : {})}>{number.format((currentPage - 1) * pageSize + 1)} to {number.format(Math.min(total, currentPage * pageSize))}</motion.strong>
    </AnimatePresence></span> of {number.format(total)}</p>}
    <div className={styles.track} style={{ "--direction": turn.direction } as CSSProperties}>
      <ElasticIndicator selector={'[aria-current="page"]'} instant={keyboard} className={styles.mark} />
      <Button variant="ghost" size="sm" type="button" iconOnly className={`${styles.step} ${styles.previous}`} onClick={go(currentPage - 1)} disabled={currentPage <= 1} aria-label="Previous page"><Icon icon={ArrowLeft01Icon} /></Button>
      {slots(currentPage, safePageCount, compact ? 5 : 7).map(slot => slot.gap
        ? <Button variant="ghost" size="sm" type="button" iconOnly key={slot.key} className={`${styles.item} ${styles.gap}`} onClick={go(slot.page)} aria-label={slot.gap === "back" ? `Jump back to page ${slot.page}` : `Jump ahead to page ${slot.page}`}>
          <span className={styles.dots}><Icon icon={MoreHorizontalIcon} /></span>
          <span className={styles.skip}><Icon icon={slot.gap === "back" ? ArrowLeftDoubleIcon : ArrowRightDoubleIcon} /></span>
        </Button>
        : <Button variant="ghost" size="sm" type="button" key={slot.key} className={styles.item} onClick={go(slot.page)} aria-label={"Page " + slot.page} aria-current={currentPage === slot.page ? "page" : undefined}>{slot.page}</Button>)}
      <Button variant="ghost" size="sm" type="button" iconOnly className={`${styles.step} ${styles.next}`} onClick={go(currentPage + 1)} disabled={currentPage >= safePageCount} aria-label="Next page"><Icon icon={ArrowRight01Icon} /></Button>
    </div>
  </nav>;
}

export default Pagination;
