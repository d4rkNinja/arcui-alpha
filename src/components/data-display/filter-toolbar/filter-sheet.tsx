"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { distance } from "../../../design-system/tokens/tokens";
import { AnimatePresence, motion } from "motion/react";
import { FilterIcon } from "@hugeicons/core-free-icons";
import { Icon } from "../../../utilities/arc/icons";
import { Button } from "../../actions/button/button";
import { BottomSheet } from "../../overlays/bottom-sheet/bottom-sheet";
import { SearchField } from "../../inputs/search-field/search-field";
import { AnimatedCounter } from "../animated-counter/animated-counter";
import { useReducedMotion } from "../../../hooks/use-reduced-motion";
import { motionTokensV2 as motionTokens } from "../../../design-system/motion/motion-tokens";
import { collapse, press } from "../../../design-system/motion/presets";
import { CountBadge, DrawnTick, OperatorPicker } from "./filter-menu";
import { chipFromDraft, draftFromChip, optionText, toOption, useFieldOptions } from "./filter-shared";
import type { FilterChip, FilterDraft, FilterField } from "./filter-shared";
import styles from "./filter-toolbar.module.css";

const sameChip = (a: FilterChip | null | undefined, b: FilterChip | null | undefined) => (a?.value ?? "") === (b?.value ?? "") && (a?.operator ?? "") === (b?.operator ?? "") && (a?.date ?? "") === (b?.date ?? "") && (a?.dateEnd ?? "") === (b?.dateEnd ?? "");

/** Opens and closes its own width, gap included, without leaving the DOM, so names stay intact. */
function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  const reduced = useReducedMotion() ?? false;
  return <motion.span className={styles.fold} initial={false} animate={{ width: open ? "auto" : 0, opacity: open ? 1 : 0, marginRight: open ? 0 : -distance.md }} transition={reduced ? { duration: 0 } : motionTokens.spring.resize}>{children}</motion.span>;
}

function Choices({ field, draft, update, labels }: { field: FilterField; draft: FilterDraft; update: (patch: Partial<FilterDraft>) => void; labels: Map<string, string> }) {
  const [query, setQuery] = useState("");
  const multi = field.type === "multi";
  const searchable = field.searchable !== false && (!!field.loadOptions || (field.options?.length ?? 0) > 8);
  const { options, status, retry } = useFieldOptions(field, query);
  options.forEach(option => labels.set(option.value, optionText(option)));
  // Chosen values stay visible while a search narrows the list, so a selection never disappears from view.
  const chosen = draft.values.filter(key => !options.some(option => option.value === key)).map(key => ({ value: key, label: labels.get(key) ?? key }));
  const all = [...chosen, ...options];
  const toggle = (key: string) => update({ values: multi ? (draft.values.includes(key) ? draft.values.filter(entry => entry !== key) : [...draft.values, key]) : draft.values.includes(key) ? [] : [key] });
  return <div className={styles.sheetChoices}>
    {searchable && <SearchField label={`Search ${field.label.toLowerCase()}`} placeholder={`Search ${field.label.toLowerCase()}`} value={query} onValueChange={setQuery} loading={status === "loading" && !!field.loadOptions && !!query} />}
    {status === "error" ? <p className={styles.note} role="alert">Could not load options <Button size="xs" variant="secondary" type="button" onClick={retry}>Try again</Button></p>
      : status === "loading" && !all.length ? <div className={styles.skeleton} role="status" aria-label="Loading options"><span /><span /><span /></div>
        : all.length ? <div className={styles.pills} role="group" aria-label={field.label}>
          {all.map(entry => {
            const option = toOption(entry), on = draft.values.includes(option.value);
            return <motion.button key={option.value} type="button" className={styles.pill} aria-pressed={on} title={optionText(option)} onClick={() => toggle(option.value)} {...press}>
              <Fold open={on}><DrawnTick on={on} /></Fold>
              <span className={styles.pillText}>{optionText(option)}</span>
              {option.hint != null ? <span className={styles.pillHint}>{option.hint}</span> : null}
            </motion.button>;
          })}
        </div> : <p className={styles.note} role="status">No matching options</p>}
  </div>;
}

function SheetForm({ fields, active, onSelect, onRemove, onDone, focusField }: { focusField?: string; fields: FilterField[]; active: FilterChip[]; onSelect: (chip: FilterChip, field: FilterField) => void; onRemove: (id: string) => void; onDone: () => void }) {
  const labels = useRef(new Map<string, string>()).current;
  fields.forEach(field => (field.options ?? []).map(toOption).forEach(option => labels.set(option.value, optionText(option))));
  const [drafts, setDrafts] = useState<Record<string, FilterDraft>>(() => Object.fromEntries(fields.map(field => [field.id, draftFromChip(field, active.find(chip => chip.id === field.id))])));
  useEffect(() => {
    if (!focusField) return;
    const timer = window.setTimeout(() => document.querySelector<HTMLElement>(`[data-sheet-field="${CSS.escape(focusField)}"]`)?.scrollIntoView({ block: "start", behavior: "auto" }), 120);
    return () => window.clearTimeout(timer);
  }, [focusField]);
  const chips = fields.map(field => ({ field, chip: chipFromDraft(field, drafts[field.id]!, labels) }));
  const staged = chips.filter(entry => entry.chip).length;
  const dirty = chips.some(({ field, chip }) => !sameChip(chip, active.find(entry => entry.id === field.id)));
  const reduced = useReducedMotion() ?? false;
  const patch = (field: FilterField, change: Partial<FilterDraft>) => setDrafts(previous => ({ ...previous, [field.id]: { ...previous[field.id]!, ...change } }));
  function apply() {
    for (const { field, chip } of chips) {
      const existing = active.find(entry => entry.id === field.id);
      if (chip && !sameChip(chip, existing)) onSelect(chip, field);
      else if (!chip && existing) onRemove(field.id);
    }
    onDone();
  }
  return <form className={styles.sheetForm} onSubmit={event => { event.preventDefault(); apply(); }}>
    {fields.map(field => {
      const draft = drafts[field.id]!, headId = `sheet-${field.id}`, has = !!chips.find(entry => entry.field === field)?.chip;
      return <section key={field.id} className={styles.sheetSection} data-sheet-field={field.id} aria-labelledby={headId}>
        <div className={styles.sheetHead}>
          <h3 id={headId} className={styles.sheetTitle}>{field.icon ? <span className={styles.itemIcon} aria-hidden="true">{field.icon}</span> : null}{field.label}</h3>
          <AnimatePresence initial={false}>
            {has && <motion.span key="clear" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : motionTokens.duration.fast }}>
              <Button size="xs" variant="ghost" type="button" aria-label={`Clear ${field.label}`} onClick={() => patch(field, { values: [], text: "", date: undefined, dateEnd: undefined })}>Clear</Button>
            </motion.span>}
          </AnimatePresence>
        </div>
        {field.operators?.length ? <OperatorPicker field={field} value={draft.operator} onChange={operator => patch(field, { operator })} /> : null}
        {field.type === "date"
          ? <div className={styles.dates}>
            <input type="date" className={styles.input} aria-label={`${field.label}${draft.operator === "between" ? " start" : ""}`} value={draft.date ?? ""} onChange={event => patch(field, { date: event.target.value || undefined })} />
            <AnimatePresence initial={false}>
              {draft.operator === "between" && <motion.div key="end" {...(reduced ? {} : collapse)} className={styles.dateEnd}><input type="date" className={styles.input} aria-label={`${field.label} end`} value={draft.dateEnd ?? ""} min={draft.date} onChange={event => patch(field, { dateEnd: event.target.value || undefined })} /></motion.div>}
            </AnimatePresence>
          </div>
          : field.type === "text"
            ? <input type="search" className={styles.input} aria-label={field.label} placeholder={field.label} value={draft.text} onChange={event => patch(field, { text: event.target.value })} />
            : <Choices field={field} draft={draft} update={change => patch(field, change)} labels={labels} />}
      </section>;
    })}
    <div className={styles.sheetFooter}>
      <Button variant="ghost" type="button" disabled={!staged} onClick={() => setDrafts(Object.fromEntries(fields.map(field => [field.id, { ...draftFromChip(field, undefined) }])))}>Reset</Button>
      <Button type="submit" disabled={!dirty}>Apply{staged ? <> <span className={styles.inline}><AnimatedCounter value={staged} size="sm" /></span></> : null}</Button>
    </div>
  </form>;
}

/** The Filters button and bottom sheet used under 640px, in place of the popover. Changes stage until Apply. */
export function FilterSheet({ fields, active, onSelect, onRemove, label = "Filters", open, onOpenChange, focusField, condensed }: { /** Show the icon and count only, to give a neighbouring search the room. */ condensed?: boolean; open: boolean; onOpenChange: (open: boolean) => void; focusField?: string; fields: FilterField[]; active: FilterChip[]; onSelect: (chip: FilterChip, field: FilterField) => void; onRemove: (id: string) => void; label?: string }) {
  return <BottomSheet open={open} onOpenChange={onOpenChange} title={label} description="Choose conditions, then apply." detents={[0.92]}
    trigger={<Button variant="secondary" size="sm" type="button" className={styles.sheetTrigger} data-filter-trigger="" aria-haspopup="dialog">
      <span className={styles.face}><Icon icon={FilterIcon} /><Fold open={!condensed}>{label}</Fold><CountBadge count={active.length} /></span>
    </Button>}>
    <SheetForm fields={fields} active={active} onSelect={onSelect} onRemove={onRemove} focusField={focusField} onDone={() => onOpenChange(false)} />
  </BottomSheet>;
}
