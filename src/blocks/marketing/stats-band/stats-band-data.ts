// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.
/**
 * A small visual that proves the number beside it. Every kind is optional; a stat without one is just the number.
 * - `trend`: a sparkline of a series, oldest first, such as twelve monthly totals.
 * - `uptime`: one bar per day as a percentage. Full days are full height; a day with downtime is visibly shorter.
 * - `distribution`: a histogram of equal width bins across `0..max`, with the bars below `marker` (the median) inked.
 * - `map`: a dotted world with a dot lit for each [longitude, latitude] point.
 */
export type StatVisual =
  | { kind: "trend"; values: number[] }
  | { kind: "uptime"; days: number[] }
  | { kind: "distribution"; bins: number[]; max: number; marker: number }
  | { kind: "map"; points: [number, number][] };

export interface Stat {
  /** The final number. The band counts up to it. */
  value: number;
  /** Text before the number, such as "$". */
  prefix?: string;
  /** Text after the number, such as "%", "ms", or "+". */
  suffix?: string;
  /** Digits after the decimal point. Defaults to 0. */
  decimals?: number;
  /** `compact` shortens large numbers to 2.3M or 12K. The unit renders like a suffix. Defaults to `standard`. */
  notation?: "standard" | "compact";
  label: string;
  /** One short supporting line under the number. */
  detail?: string;
  /** One line of context that replaces the detail while the stat is hovered or focused, such as "Up from 41% last year". */
  context?: string;
  /** A tiny chart that draws in after the number lands. */
  visual?: StatVisual;
}

/** 90 days of uptime, oldest first: 23 minutes down on day 52 and 3 minutes on day 24. */
const uptimeDays = Array.from({ length: 90 }, (_, day) => day === 51 ? 98.4 : day === 23 ? 99.79 : 100);

/** 18 ingest regions as [longitude, latitude]. */
const regions: [number, number][] = [
  [-122.4, 37.8], [-96.8, 32.8], [-77.5, 39], [-79.4, 43.7], [-46.6, -23.5], [-70.7, -33.4],
  [-6.3, 53.3], [2.35, 48.9], [8.7, 50.1], [18, 59.3], [3.4, 6.5], [28, -26.2], [55.3, 25.3],
  [72.9, 19.1], [103.8, 1.35], [139.7, 35.7], [127, 37.6], [151.2, -33.9],
];

export const stats: Stat[] = [
  {
    value: 1_800_000_000, notation: "compact", decimals: 1, label: "Usage events in the last 12 months",
    detail: "Across 640 workspaces", context: "Up from 1.1B the year before",
    visual: { kind: "trend", values: [96, 104, 101, 118, 126, 139, 152, 161, 176, 188, 210, 229] },
  },
  {
    value: 99.98, decimals: 2, suffix: "%", label: "Events API uptime over 90 days",
    detail: "Measured every 30 seconds", context: "26 minutes down, 23 of them on one day",
    visual: { kind: "uptime", days: uptimeDays },
  },
  {
    value: 42, suffix: "ms", label: "Median ingest time",
    detail: "From request to stored", context: "p95 is 110 ms, down from 164 ms",
    visual: { kind: "distribution", bins: [2, 8, 18, 26, 15, 10, 7, 5, 3, 2, 1.5, 1, .8, .7, .5, .3], max: 160, marker: 42 },
  },
  {
    value: 18, label: "Regions that accept events",
    detail: "Data stays in the region you pick", context: "Three added this year, including Lagos",
    visual: { kind: "map", points: regions },
  },
];
