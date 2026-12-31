"use client";
// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.

import { ScrollArea } from "../../disclosure/scroll-area/scroll-area";
import { iconSize } from "../../../design-system/tokens/tokens";
import { Button } from "../../actions/button/button";
import { animate, AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { Tick02Icon, ArrowDown01Icon, Search01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { Plus } from "lucide-react";
import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { InputHTMLAttributes, KeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { GlideHighlight } from "../../../design-system/motion/indicator";
import { collapse } from "../../../design-system/motion/presets";
import styles from "./combobox.module.css";

export interface ComboboxOption {
  value: string;
  label: string;
  disabled?: boolean;
  keywords?: string[];
  icon?: ReactNode;
  /** A second, quieter line in the list, such as an email or a role. Typing searches it too. */
  description?: string;
}

export interface ComboboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "defaultValue" | "onChange" | "placeholder"> {
  label: string;
  options: ComboboxOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  description?: string;
  placeholder?: string;
  emptyMessage?: string;
  /** Validation message under the field. Marks it invalid and replaces the description. */
  error?: string;
  /** Shows the choice without letting it change: focusable and selectable, but the list never opens. */
  readOnly?: boolean;
  /** Shows a quiet progress row while options are being fetched. */
  loading?: boolean;
  className?: string;
  /** Adds a last row for text that matches no label. Return the new option's value to select it. */
  onCreate?: (label: string) => string | void;
  /** Wording of that row. */
  createLabel?: (query: string) => string;
}

/** The create row's value. The NUL keeps it from colliding with any option. */
const CREATE = "\u0000create";

/** The part of a label that matches the query, marked without disturbing the option accessible name. */
function MatchText({ text, query, className }: { text: string; query: string; className?: string }) {
  const needle = query.trim();
  const at = needle ? text.toLocaleLowerCase().indexOf(needle.toLocaleLowerCase()) : -1;
  if (at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<mark className={className}>{text.slice(at, at + needle.length)}</mark>{text.slice(at + needle.length)}</>;
}

/** Follows the listbox height with a critically damped spring, so filtering never snaps the menu. */
function AutoHeight({ children, reduceMotion }: { children: ReactNode; reduceMotion: boolean | null }) {
  const innerRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  useEffect(() => {
    const inner = innerRef.current;
    if (!inner) return;
    const observer = new ResizeObserver(() => setHeight(inner.offsetHeight));
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);
  return <motion.div className={styles.autoHeight} initial={false} animate={{ height }} transition={reduceMotion ? { duration: 0 } : motionTokens.spring.smooth}><div ref={innerRef}>{children}</div></motion.div>;
}

export const Combobox = forwardRef<HTMLInputElement, ComboboxProps>(function Combobox(
  {
    label,
    options,
    value: controlledValue,
    defaultValue = "",
    onValueChange,
    description,
    placeholder = "Search or select…",
    emptyMessage = "No matches found",
    loading = false,
    onCreate,
    createLabel = (text: string) => `Create “${text}”`,
    id,
    className,
    disabled,
    error,
    readOnly = false,
    onFocus,
    ...inputProps
  },
  forwardedRef,
) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const listboxId = `${controlId}-listbox`;
  const hintId = description ? `${controlId}-description` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const reduceMotion = useReducedMotion();
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const selectedValue = controlledValue ?? uncontrolledValue;
  const selectedOption = options.find((option) => option.value === selectedValue);

  useImperativeHandle(forwardedRef, () => inputRef.current as HTMLInputElement);

  const settledValue = useRef(selectedValue);
  useEffect(() => {
    if (settledValue.current === selectedValue) return;
    settledValue.current = selectedValue;
    const input = inputRef.current;
    if (!input || reduceMotion || (selectedValue && open)) return;
    const controls = animate(input, { opacity: [0.65, 1] }, { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.enter] });
    return () => controls.complete();
  }, [selectedValue, reduceMotion, open]);

  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return options;
    return options.filter((option) =>
      [option.label, option.description ?? "", ...(option.keywords ?? [])].some((term) => term.toLocaleLowerCase().includes(normalizedQuery)),
    );
  }, [options, query]);

  const typed = query.trim();
  const creatable = Boolean(onCreate && typed && !loading && !options.some((option) => option.label.toLocaleLowerCase() === typed.toLocaleLowerCase()));
  const rows: ComboboxOption[] = creatable ? [...filteredOptions, { value: CREATE, label: createLabel(typed) }] : filteredOptions;

  const enabledIndices = rows.reduce<number[]>((indices, option, index) => {
    if (!option.disabled) indices.push(index);
    return indices;
  }, []);

  useEffect(() => {
    if (!open) return;
    const activeOption = activeIndex >= 0 ? rows[activeIndex] : undefined;
    const option = activeOption ? optionRefs.current[activeOption.value] : null;
    const listbox = option?.parentElement;
    if (option && listbox) {
      const top = option.offsetTop;
      const bottom = top + option.offsetHeight;
      if (top < listbox.scrollTop) listbox.scrollTop = top;
      else if (bottom > listbox.scrollTop + listbox.clientHeight) listbox.scrollTop = bottom - listbox.clientHeight;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- rows is rebuilt every render; these are the inputs that change it
  }, [activeIndex, filteredOptions, open]);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  const choose = (option: ComboboxOption) => {
    if (option.disabled) return;
    const next = option.value === CREATE ? onCreate?.(typed) : option.value;
    if (typeof next === "string") {
      setUncontrolledValue(next);
      onValueChange?.(next);
    }
    setQuery("");
    setOpen(false);
    inputRef.current?.focus();
  };

  const clear = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setUncontrolledValue("");
    onValueChange?.("");
    setQuery("");
    setOpen(true);
    inputRef.current?.focus();
  };

  const openMenu = () => {
    if (disabled || readOnly) return;
    setOpen(true);
    setQuery("");
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (disabled || readOnly) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      if (!enabledIndices.length) return;
      const currentPosition = enabledIndices.indexOf(activeIndex);
      const nextPosition = event.key === "ArrowDown"
        ? (currentPosition + 1) % enabledIndices.length
        : (currentPosition - 1 + enabledIndices.length) % enabledIndices.length;
      setActiveIndex(enabledIndices[nextPosition]!);
      return;
    }
    if (event.key === "Enter" && open && activeIndex >= 0) {
      event.preventDefault();
      const option = rows[activeIndex];
      if (option) choose(option);
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      setQuery("");
      return;
    }
  };

  const inputValue = open ? query : selectedOption?.label ?? "";
  const activeOption = activeIndex >= 0 ? rows[activeIndex] : undefined;

  return (
    <div ref={rootRef} className={styles.field} onBlur={event => { if (open && !event.currentTarget.contains(event.relatedTarget as Node | null)) { setOpen(false); setQuery(""); } }}>
      <label htmlFor={controlId}>{label}</label>
      <div className={[styles.control, open ? styles.open : "", disabled ? styles.disabled : "", readOnly ? styles.readOnly : "", error ? styles.invalid : "", className ?? ""].filter(Boolean).join(" ")}>
        {(!query && selectedOption?.icon) || <Icon icon={Search01Icon} size={iconSize.md} className={styles.searchIcon} />}
        <input
          {...inputProps}
          ref={inputRef}
          id={controlId}
          type="text"
          role="combobox"
          value={inputValue}
          // While searching, the chosen label stays in place as muted placeholder copy instead of vanishing.
          placeholder={selectedOption?.label ?? placeholder}
          disabled={disabled}
          readOnly={readOnly}
          aria-describedby={error ? errorId : hintId}
          aria-invalid={error ? true : undefined}
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={open && activeOption ? `${controlId}-option-${activeOption.value}` : undefined}
          onFocus={(event) => {
            onFocus?.(event);
            openMenu();
          }}
          onClick={openMenu}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            // The best match is highlighted as you type, so Enter picks it.
            setActiveIndex(event.target.value.trim() ? 0 : -1);
          }}
          onKeyDown={handleKeyDown}
        />
        {selectedOption && !disabled && !readOnly && (
          <Button iconOnly variant="ghost" size="sm" type="button" className={styles.clear} aria-label="Clear selection"
            onMouseDown={event => event.preventDefault()} onClick={clear}>
            <Icon icon={Cancel01Icon} />
          </Button>
        )}
        {!readOnly && <Icon icon={ArrowDown01Icon} size={iconSize.md} className={styles.chevron} />}
      </div>
      {description && !error && <span id={hintId} className={styles.hint}>{description}</span>}
      <div role="alert">
        <AnimatePresence initial={false}>
          {error && <motion.span key="error" className={styles.errorSlot} {...collapse} transition={reduceMotion ? { duration: 0 } : collapse.transition}><span id={errorId} className={styles.error}>{error}</span></motion.span>}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            className={styles.popover}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97, filter: `blur(${motionTokens.blur.soft}px)` }}
            animate={{ opacity: 1, y: 0, scale: 1, ...(reduceMotion ? {} : { filter: "blur(0px)", transitionEnd: { filter: "none" } }), transition: reduceMotion ? { duration: motionTokens.duration.instant } : { ...motionTokens.spring.snappy, opacity: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.enter] }, filter: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.enter] } } }}
            exit={{ opacity: 0, ...(reduceMotion ? {} : { y: -4, scale: 0.98, filter: `blur(${motionTokens.blur.subtle}px)` }), transition: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } }}
            role="presentation"
          >
            <AutoHeight reduceMotion={reduceMotion}>
            <ScrollArea fade={0} viewportTabIndex={-1} id={listboxId} viewportClassName={styles.listbox} role="listbox" aria-label={`${label} options`}>
              <GlideHighlight className={styles.glide} selector='[data-active="true"]' hover={`.${styles.option}`} />
              {loading ? <div className={styles.empty} data-loading="" role="status"><span className={styles.spinner} aria-hidden="true" />Loading options</div> : <>{filteredOptions.length ? filteredOptions.map((option, index) => (
                <div
                  key={option.value}
                  ref={(element) => { optionRefs.current[option.value] = element; }}
                  id={`${controlId}-option-${option.value}`}
                  className={styles.option}
                  data-active={index === activeIndex ? "true" : undefined}
                  data-disabled={option.disabled ? "true" : undefined}
                  role="option"
                  aria-selected={option.value === selectedValue}
                  aria-disabled={option.disabled || undefined}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => !option.disabled && setActiveIndex(index)}
                  onClick={() => choose(option)}
                >
                  <span className={styles.optionContent}>{option.icon}<span className={styles.optionText}><span><MatchText text={option.label} query={query} className={styles.match} /></span>{option.description && <span className={styles.description}><MatchText text={option.description} query={query} className={styles.match} /></span>}</span></span>
                  {option.value === selectedValue && <Icon icon={Tick02Icon} size={iconSize.md} className={styles.check} />}
                </div>
              )) : creatable ? null : <motion.div className={styles.empty} role="status" initial={reduceMotion ? false : { opacity: 0, y: 4, filter: `blur(${motionTokens.blur.subtle}px)` }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }}>{emptyMessage}</motion.div>}
              {creatable && (
                <div
                  ref={(element) => { optionRefs.current[CREATE] = element; }}
                  id={`${controlId}-option-${CREATE}`}
                  className={`${styles.option} ${styles.create}`}
                  data-active={activeIndex === filteredOptions.length ? "true" : undefined}
                  role="option"
                  aria-selected={false}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(filteredOptions.length)}
                  onClick={() => choose(rows[filteredOptions.length]!)}
                >
                  <span className={styles.optionContent}><Plus size={iconSize.md} aria-hidden="true" /><span>{createLabel(typed)}</span></span>
                </div>
              )}</>}
            </ScrollArea>
            <span className={styles.srOnly} role="status" aria-live="polite">{query.trim() ? `${filteredOptions.length} ${filteredOptions.length === 1 ? "match" : "matches"}` : ""}</span>
            </AutoHeight>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

Combobox.displayName = "Combobox";
