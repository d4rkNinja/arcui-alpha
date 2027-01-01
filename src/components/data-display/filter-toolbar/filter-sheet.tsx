"use client";

import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { AnimatePresence, motion, useIsPresent, type HTMLMotionProps } from "motion/react";
import { ArrowLeft01Icon, ArrowRight01Icon, Cancel01Icon, FilterIcon } from "@hugeicons/core-free-icons";
import { distance, iconSize } from "../../../design-system/tokens/tokens";
import { Icon } from "../../../utilities/arc/icons";
import { Button } from "../../actions/button/button";
import { BottomSheet } from "../../overlays/bottom-sheet/bottom-sheet";
import { AnimatedCounter } from "../animated-counter/animated-counter";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { FieldEditor } from "./filter-editor";
import { CountBadge } from "./filter-menu";
import { chipFromDraft, draftFromChip, operatorLabel, optionText, toOption } from "./filter-shared";
import type { FilterChip, FilterDraft, FilterField } from "./filter-shared";
import styles from "./filter-toolbar.module.css";

const sameChip = (a: FilterChip | null | undefined, b: FilterChip | null | undefined) => (a?.value ?? "") === (b?.value ?? "") && (a?.operator ?? "") === (b?.operator ?? "") && (a?.date ?? "") === (b?.date ?? "") && (a?.dateEnd ?? "") === (b?.dateEnd ?? "");

/** A page of the drawer. A page on its way out is inert. */
function Page({ ref, children, ...props }: HTMLMotionProps<"div">) {
  const present = useIsPresent();
  return <motion.div ref={ref} {...props} data-leaving={present ? undefined : ""} inert={!present}>{children}</motion.div>;
}

function SheetForm({ fields, active, onSelect, onRemove, onDone, focusField, escape }: { /** Filled with the step back to run when Escape is pressed on an editor page. */ escape: RefObject<(() => void) | null>; focusField?: string; fields: FilterField[]; active: FilterChip[]; onSelect: (chip: FilterChip, field: FilterField) => void; onRemove: (id: string) => void; onDone: () => void }) {
  const reduced = useReducedMotion() ?? false;
  const [labels] = useState(() => new Map<string, string>());
  fields.forEach(field => (field.options ?? []).map(toOption).forEach(option => labels.set(option.value, optionText(option))));
  active.forEach(chip => chip.values?.forEach((key, index) => { if (!labels.has(key)) labels.set(key, chip.value?.split(", ")[index] ?? key); }));
  const [drafts, setDrafts] = useState<Record<string, FilterDraft>>(() => Object.fromEntries(fields.map(field => [field.id, draftFromChip(field, active.find(chip => chip.id === field.id))])));
  const [page, setPage] = useState<{ id: string | null; dir: 1 | -1 }>({ id: fields.some(field => field.id === focusField) ? focusField! : null, dir: 1 });
  const form = useRef<HTMLFormElement>(null);
  const wantFocus = useRef<string | null>(null);
  const field = fields.find(entry => entry.id === page.id);
  const chips = fields.map(entry => ({ field: entry, chip: chipFromDraft(entry, drafts[entry.id]!, labels) }));
  const staged = chips.filter(entry => entry.chip).length;
  const dirty = chips.some(({ field: entry, chip }) => !sameChip(chip, active.find(other => other.id === entry.id)));
  const patch = (id: string, change: Partial<FilterDraft>) => setDrafts(previous => ({ ...previous, [id]: { ...previous[id]!, ...change, ...(change.operator && change.operator !== "between" ? { dateEnd: undefined } : {}) } }));
  const clear = (entry: FilterField) => setDrafts(previous => ({ ...previous, [entry.id]: draftFromChip(entry, undefined) }));
  function open(id: string) { wantFocus.current = "back"; setPage({ id, dir: 1 }); }
  function back() { wantFocus.current = page.id; setPage({ id: null, dir: -1 }); }
  useLayoutEffect(() => { escape.current = page.id ? back : null; });
  useLayoutEffect(() => {
    const request = wantFocus.current, node = form.current;
    if (!request || !node) return;
    wantFocus.current = null;
    node.parentElement?.scrollTo?.({ top: 0 });
    const target = request === "back" ? node.querySelector<HTMLElement>("[data-sheet-back]") : node.querySelector<HTMLElement>(`[data-sheet-field="${CSS.escape(request)}"]`);
    target?.focus({ preventScroll: true });
  }, [page.id]);
  function apply() {
    for (const { field: entry, chip } of chips) {
      const existing = active.find(other => other.id === entry.id);
      if (chip && !sameChip(chip, existing)) onSelect(chip, entry);
      else if (!chip && existing) onRemove(entry.id);
    }
    onDone();
  }
  const leaving = { duration: reduced ? 0 : motionTokens.duration.instant };
  const variants = {
    initial: (dir: number) => reduced ? { opacity: 0 } : { opacity: 0, x: dir * distance.xl },
    animate: { opacity: 1, x: 0 },
    exit: (dir: number) => reduced ? { opacity: 0, transition: leaving } : { opacity: 0, x: dir * -distance.xl, transition: leaving },
  };
  const arriving = reduced ? { duration: 0 } : { ...motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast, delay: motionTokens.duration.instant } };
  const summary = (entry: FilterField) => { const chip = chips.find(other => other.field === entry)?.chip; return chip ? [operatorLabel(entry, chip.operator), chip.value].filter(Boolean).join(" ") : ""; };

  return <form ref={form} className={styles.sheetForm} onSubmit={event => { event.preventDefault(); apply(); }}>
    <div className={styles.sheetPages}>
      <AnimatePresence initial={false} mode="popLayout" custom={page.dir}>
        <Page key={field?.id ?? "fields"} className={styles.sheetPage} custom={page.dir} variants={variants} initial="initial" animate="animate" exit="exit" transition={arriving}>
          {!field ? <ul className={styles.sheetFields}>
            {fields.map(entry => {
              const text = summary(entry);
              return <li key={entry.id} className={styles.sheetRow}>
                <button type="button" className={styles.sheetField} data-sheet-field={entry.id} data-set={text ? "" : undefined} onClick={() => open(entry.id)}>
                  {entry.icon ? <span className={styles.itemIcon} aria-hidden="true">{entry.icon}</span> : null}
                  <span className={styles.sheetFieldText}><span>{entry.label}</span><span className={styles.sheetSummary}>{text || "Any"}</span></span>
                  <Icon icon={ArrowRight01Icon} className={styles.chevron} />
                </button>
                <AnimatePresence initial={false}>
                  {text && <motion.span key="clear" className={styles.sheetClear} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: leaving }}>
                    <Button variant="ghost" size="sm" iconOnly type="button" aria-label={`Clear ${entry.label}`} onClick={() => clear(entry)}><Icon icon={Cancel01Icon} size={iconSize.sm} /></Button>
                  </motion.span>}
                </AnimatePresence>
              </li>;
            })}
          </ul> : <section aria-label={field.label}>
            <div className={styles.sheetHead}>
              <Button variant="ghost" size="sm" type="button" className={styles.sheetBack} data-sheet-back="" aria-label="Back to all filters" onClick={back}><Icon icon={ArrowLeft01Icon} className={styles.flip} />All filters</Button>
              <h3 className={styles.sheetTitle}>{field.icon ? <span className={styles.itemIcon} aria-hidden="true">{field.icon}</span> : null}{field.label}</h3>
            </div>
            <FieldEditor field={field} draft={drafts[field.id]!} onDraft={change => patch(field.id, change)} labels={labels}
              // One answer finishes a single choice, a day or a range, so it steps back to the list by itself.
              onComplete={() => back()} />
          </section>}
        </Page>
      </AnimatePresence>
    </div>
    <div className={styles.sheetFooter}>
      {field
        ? <Button variant="ghost" type="button" disabled={!chips.find(entry => entry.field === field)?.chip} onClick={() => clear(field)}>Clear</Button>
        : <Button variant="ghost" type="button" disabled={!staged} onClick={() => setDrafts(Object.fromEntries(fields.map(entry => [entry.id, draftFromChip(entry, undefined)])))}>Reset</Button>}
      <Button type="submit" disabled={!dirty}>Apply{staged ? <> <span className={styles.inline}><AnimatedCounter value={staged} size="sm" /></span></> : null}</Button>
    </div>
  </form>;
}

/** The Filters button and bottom drawer used on phones, in place of the popover. Changes stage until Apply. */
export function FilterSheet({ fields, active, onSelect, onRemove, label = "Filters", open, onOpenChange, focusField, condensed }: { /** Show the icon and count only, to give a neighbouring search the room. */ condensed?: boolean; open: boolean; onOpenChange: (open: boolean) => void; focusField?: string; fields: FilterField[]; active: FilterChip[]; onSelect: (chip: FilterChip, field: FilterField) => void; onRemove: (id: string) => void; label?: string }) {
  const reduced = useReducedMotion() ?? false;
  const escape = useRef<(() => void) | null>(null);
  return <BottomSheet open={open} onOpenChange={onOpenChange} title={label} description="Choose conditions, then apply." detents={[0.92]}
    // Escape steps out one level at a time, like the desktop menu.
    onEscapeKeyDown={event => { if (escape.current) { event.preventDefault(); escape.current(); } }}
    trigger={<Button variant="secondary" size="sm" type="button" className={styles.trigger} data-filter-trigger="" aria-haspopup="dialog" aria-label={condensed ? `${label}${active.length ? `, ${active.length} active` : ""}` : undefined}>
      <span className={styles.face}><Icon icon={FilterIcon} />
        <motion.span className={styles.fold} initial={false} animate={{ width: condensed ? 0 : "auto", opacity: condensed ? 0 : 1, marginRight: condensed ? -distance.md : 0 }} transition={reduced ? { duration: 0 } : motionTokens.spring.resize}>{label}</motion.span>
        <CountBadge count={active.length} /></span>
    </Button>}>
    <SheetForm escape={escape} fields={fields} active={active} onSelect={onSelect} onRemove={onRemove} focusField={focusField} onDone={() => onOpenChange(false)} />
  </BottomSheet>;
}
