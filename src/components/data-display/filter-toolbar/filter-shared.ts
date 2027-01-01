import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

export interface FilterChip {
  id: string;
  label: string;
  /** Display text for the chip. */
  value?: string;
  /** Stable option keys for multiple choices, independent of their display labels. */
  values?: string[];
  /** Local calendar day in YYYY-MM-DD format. */
  date?: string;
  /** End of a range, in YYYY-MM-DD format, when the operator is "between". */
  dateEnd?: string;
  /** Key of the chosen operator, such as "is", "not", "any", "none", "before". Only set for fields that define operators. */
  operator?: string;
}
/** One value a field can take. `hint` sits at the end of the row, for example a count. */
export interface FilterOption { value: string; label?: string; hint?: string | number; icon?: ReactNode; }
/** A way to compare a field with its value. `label` reads between the field and the value: "Status is any of Open". */
export interface FilterOperator { value: string; label: string; }
export interface FilterField {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Defaults to a single choice. Multiple choices are staged until Apply. */
  type?: "select" | "multi" | "date" | "text";
  /** Choices for select and multi fields. */
  options?: (string | FilterOption)[];
  /** Show a search input above choices. On by default for more than six choices and for loaded ones. */
  searchable?: boolean;
  /** First visible month when a date has not yet been selected. */
  initialMonth?: Date;
  /** Adds an operator step. Pass `filterOperators(type)` for the defaults. Without it the field only picks values. */
  operators?: FilterOperator[];
  /** Loads choices as the person types, for lists too large to ship. Replaces `options` while set. Receives an AbortSignal. */
  loadOptions?: (query: string, signal: AbortSignal) => Promise<(string | FilterOption)[]>;
}

/** The operators a field of this type usually offers. */
export function filterOperators(type: FilterField["type"] = "select"): FilterOperator[] {
  switch (type) {
    case "multi": return [{ value: "any", label: "is any of" }, { value: "none", label: "is none of" }];
    case "text": return [{ value: "contains", label: "contains" }, { value: "not-contains", label: "does not contain" }, { value: "is", label: "is" }];
    case "date": return [{ value: "is", label: "is" }, { value: "before", label: "is before" }, { value: "after", label: "is after" }, { value: "between", label: "is between" }];
    default: return [{ value: "is", label: "is" }, { value: "not", label: "is not" }];
  }
}

export const toOption = (entry: string | FilterOption): FilterOption => typeof entry === "string" ? { value: entry } : entry;
export const optionText = (entry: FilterOption) => entry.label ?? entry.value;
export const operatorLabel = (field: FilterField | undefined, key: string | undefined) => field?.operators?.find(entry => entry.value === key)?.label;

export const isoDay = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
export const fromIso = (day: string) => new Date(day + "T00:00:00");
export const dayText = (day: string) => fromIso(day).toLocaleDateString("en-US", { dateStyle: "medium" });

/** The in-progress value of one field, shared by the popover and the mobile sheet. */
export interface FilterDraft { operator?: string; values: string[]; text: string; date?: string; dateEnd?: string }

export function draftFromChip(field: FilterField, chip: FilterChip | undefined): FilterDraft {
  const operator = chip?.operator ?? field.operators?.[0]?.value;
  const labels = (field.options ?? []).map(toOption);
  const values = chip?.values ?? labels.filter(option => optionText(option) === chip?.value).map(option => option.value);
  return { operator, values: chip && !chip.values && !values.length && chip.value && field.type !== "text" && field.type !== "date" ? [chip.value] : values, text: field.type === "text" ? chip?.value ?? "" : "", date: chip?.date, dateEnd: chip?.dateEnd };
}

/** Turns a draft into a chip, or null when nothing is chosen. `labels` resolves keys to display text. */
export function chipFromDraft(field: FilterField, draft: FilterDraft, labels: Map<string, string>): FilterChip | null {
  const operator = field.operators ? draft.operator : undefined;
  if (field.type === "date") {
    if (!draft.date) return null;
    if (operator === "between") {
      if (!draft.dateEnd) return null;
      const [start, end] = draft.date <= draft.dateEnd ? [draft.date, draft.dateEnd] : [draft.dateEnd, draft.date];
      return { id: field.id, label: field.label, date: start, dateEnd: end, value: `${dayText(start)} to ${dayText(end)}`, operator };
    }
    return { id: field.id, label: field.label, date: draft.date, value: dayText(draft.date), operator };
  }
  if (field.type === "text") return draft.text.trim() ? { id: field.id, label: field.label, value: draft.text.trim(), operator } : null;
  if (!draft.values.length) return null;
  const text = draft.values.map(key => labels.get(key) ?? key).join(", ");
  return { id: field.id, label: field.label, value: text, values: field.type === "multi" ? draft.values : undefined, operator };
}

/** Matches a media query without a first-render mismatch: false on the server and for the first paint. */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    notify => { const media = window.matchMedia(query); media.addEventListener("change", notify); return () => media.removeEventListener("change", notify); },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export type OptionState = { options: FilterOption[]; status: "ready" | "loading" | "error"; retry: () => void };
/** Choices for a field. Static options filter locally; `loadOptions` runs debounced, aborts stale requests and reports errors. */
export function useFieldOptions(field: FilterField | null, query: string): OptionState {
  const load = field?.loadOptions;
  const [state, setState] = useState<{ options: FilterOption[]; status: OptionState["status"] }>({ options: [], status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const first = useRef(true);
  useEffect(() => { first.current = true; }, [field?.id]);
  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    setState(previous => ({ options: previous.options, status: "loading" }));
    const timer = window.setTimeout(() => {
      load(query.trim(), controller.signal).then(
        result => { if (!controller.signal.aborted) setState({ options: result.map(toOption), status: "ready" }); },
        () => { if (!controller.signal.aborted) setState({ options: [], status: "error" }); },
      );
    }, first.current ? 0 : 180);
    first.current = false;
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [load, query, attempt]);
  if (!field) return { options: [], status: "ready", retry: () => {} };
  if (load) return { ...state, retry: () => setAttempt(count => count + 1) };
  const needle = query.trim().toLowerCase();
  const options = (field.options ?? []).map(toOption).filter(entry => field.searchable === false || !needle || optionText(entry).toLowerCase().includes(needle));
  return { options, status: "ready", retry: () => {} };
}
