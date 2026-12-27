/** Line drawings for the run timeline, on a 24 by 24 grid. Stroke only, drawn in the current text color. */
export const TOOL_PATHS: { [kind: string]: string } = {
  /** A stack of discs: the seed lot database and tray register. */
  database: 'M5 6c0-1.5 3-3 7-3s7 1.5 7 3-3 3-7 3-7-1.5-7-3z M5 6v6c0 1.5 3 3 7 3s7-1.5 7-3V6 M5 12v6c0 1.5 3 3 7 3s7-1.5 7-3v-6',
  /** A thermometer: the soil probe logger. */
  probe: 'M10 4a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z M12 9v8',
  /** A magnifier: any lookup. */
  search: 'M4 10a6 6 0 1 0 12 0a6 6 0 1 0-12 0 M15 15l5 5',
  /** A folded notes card. */
  notes: 'M6 3h9l4 4v14H6z M9 12h7 M9 16h7',
  /** A sprout, for any other tool. */
  tool: 'M12 21v-8 M12 13c0-4-3-6-7-6 0 4 3 6 7 6z M12 11c0-3 2-5 6-5 0 3-2 5-6 5z',
}

/** A seed, used as the mark next to each model name. */
export const MODEL_PATH = 'M12 3c4 4 6 7 6 10a6 6 0 0 1-12 0c0-3 2-6 6-10z M12 9v8'
