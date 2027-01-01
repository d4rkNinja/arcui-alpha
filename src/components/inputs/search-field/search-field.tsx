"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.
import { iconSize } from "../../../design-system/tokens/tokens";
import Button from "../../actions/button/button";
import { forwardRef, useEffect, useId, useRef } from "react";
import type { InputHTMLAttributes } from "react";
import { Icon } from "../../../utilities/arc/icons";
import { Search01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "motion/react";
import { collapse, transitions } from "../../../design-system/motion/presets";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { AnimatedCounter } from "../../data-display/animated-counter/animated-counter";
import styles from "./search-field.module.css";

export interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  /** A single key, such as "/", that focuses the field from anywhere outside a text field. It is shown in the field while empty. */
  shortcut?: string;
  /** The search is running: the glass becomes a spinner. */
  loading?: boolean;
  /** How many matches the current text has. Shown in the field and announced politely while there is a value. */
  resultCount?: number;
  /** Keep the label for screen readers only, when a heading or placeholder already says what is being searched. Defaults to false. */
  hideLabel?: boolean;
  /** A quiet line under the field, such as what the search covers. An error replaces it. */
  description?: string;
  /** Why the search failed. Marks the field invalid and says so under it. */
  error?: string;
}

const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField({ label, value, onValueChange, shortcut, loading = false, resultCount, hideLabel = false, description, error, id, className, onKeyDown, "aria-describedby": describedBy, ...props }, ref) {
  const generated = useId(); const controlId = id ?? generated; const inputRef = useRef<HTMLInputElement | null>(null);
  const reduced = useReducedMotion();
  const message = error || description, messageId = message ? `${controlId}-message` : undefined;
  const setRefs = (node: HTMLInputElement | null) => { inputRef.current = node; if (typeof ref === "function") ref(node); else if (ref) ref.current = node; };
  useEffect(() => {
    if (!shortcut || props.disabled) return;
    const focus = (event: KeyboardEvent) => {
      if (event.key !== shortcut || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented || typing(event.target)) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener("keydown", focus);
    return () => document.removeEventListener("keydown", focus);
  }, [shortcut, props.disabled]);
  // Clearing returns focus to the field, since the clear button becomes inert.
  function clear() { onValueChange(""); inputRef.current?.focus(); }
  const count = value && resultCount !== undefined && !loading && !error ? `${resultCount} ${resultCount === 1 ? "result" : "results"}` : "";

  return <div className={styles.field}>
    <label htmlFor={controlId} className={hideLabel ? styles.srOnly : undefined}>{label}</label>
    <div className={styles.shell} data-filled={value ? "true" : undefined} data-disabled={props.disabled || undefined} data-readonly={props.readOnly || undefined} data-invalid={error ? true : undefined} data-loading={loading || undefined}
      // A press on the glass or the padding lands in the input, as the text cursor suggests.
      onMouseDown={event => { if (!(event.target as HTMLElement).closest("input, button")) { event.preventDefault(); inputRef.current?.focus(); } }}>
      {/* Both stay mounted and trade places, so starting and finishing a search never blinks. */}
      <span className={styles.glass} aria-hidden="true"><span className={styles.face} data-on={!loading || undefined}><Icon icon={Search01Icon} size={iconSize.md} /></span><span className={styles.face} data-on={loading || undefined}><span className={styles.spinner} /></span></span>
      <input {...props} ref={setRefs} id={controlId} type="search" value={value} aria-busy={loading || undefined} aria-invalid={error ? true : undefined} aria-describedby={[describedBy, messageId].filter(Boolean).join(" ") || undefined} onChange={event => onValueChange(event.target.value)} onKeyDown={event => { onKeyDown?.(event); if (event.key === "Escape" && value && !event.defaultPrevented && !props.readOnly) { event.preventDefault(); clear(); } }} className={[styles.input, className].filter(Boolean).join(" ")} />
      <AnimatePresence initial={false}>
        {count && <motion.span key="count" className={styles.count} aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.instant }} transition={reduced ? { duration: 0 } : transitions.enter}><AnimatedCounter value={resultCount!} /> {resultCount === 1 ? "result" : "results"}</motion.span>}
      </AnimatePresence>
      {/* The hint and the clear button share one reserved slot at the edge, so nothing shifts when they trade places. */}
      <span className={styles.end}>
        {shortcut && !value && <kbd className={styles.kbd} aria-hidden="true">{shortcut}</kbd>}
        <span className={styles.clearSlot} inert={!value}>
          <Button type="button" iconOnly variant="ghost" size="xs" disabled={props.disabled || props.readOnly} aria-label="Clear search" onClick={clear}><Icon icon={Cancel01Icon} size={iconSize.sm} /></Button>
        </span>
      </span>
    </div>
    <AnimatePresence initial={false}>
      {message && <motion.div key="message" className={styles.messageSlot} initial={reduced ? false : collapse.initial} animate={collapse.animate} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : collapse.exit} transition={reduced ? { duration: 0 } : collapse.transition}>
        <p id={messageId} className={styles.message} data-error={error ? true : undefined} role={error ? "alert" : undefined}>{message}</p>
      </motion.div>}
    </AnimatePresence>
    <span className={styles.srOnly} role="status">{count}</span>
  </div>;
});
