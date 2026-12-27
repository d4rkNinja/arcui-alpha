/** Text style classes (.v2-display, .v2-title, ...) and status badges, built only from type tokens. */
export const type = `:where(:root) {
  & .v2-display { font: var(--weight-medium) var(--v2-text-display)/1.125 var(--font-display); letter-spacing: var(--tracking-display); }
  & .v2-title { font: var(--weight-medium) var(--v2-text-title)/1.3 var(--font-body); letter-spacing: var(--tracking-tight); }
  & .v2-heading { font: var(--weight-medium) var(--v2-text-heading)/1.333 var(--font-body); letter-spacing: var(--tracking-snug); }
  & .v2-body { font: var(--weight-regular) var(--v2-text-body)/1.46 var(--font-body); letter-spacing: var(--tracking-body); }
  & .v2-label { font: var(--weight-medium) var(--v2-text-label)/1.38 var(--font-body); letter-spacing: var(--tracking-body); }
  & .v2-caption { font: var(--weight-regular) var(--v2-text-caption)/1.333 var(--font-body); }
  & .v2-numeric { font: var(--weight-medium) var(--v2-text-numeric)/1.43 var(--font-body); letter-spacing: var(--tracking-snug); font-variant-numeric: tabular-nums; }
}
:is(.v2-status, .v2-badge) {
  --v2-ink: var(--v2-neutral);
  &[data-tone="blue"] { --v2-ink: var(--v2-blue); }
  &[data-tone="green"] { --v2-ink: var(--v2-green); }
  &[data-tone="amber"] { --v2-ink: var(--v2-amber); }
  &[data-tone="red"] { --v2-ink: var(--v2-red); }
  --v2-bg: color-mix(in oklab, var(--v2-ink) var(--v2-tint), var(--surface));
  --v2-border: color-mix(in oklab, var(--v2-ink) var(--v2-edge), var(--surface));
}
.v2-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: calc(var(--space-1) / 2) var(--space-2);
  border: var(--border-width) solid var(--v2-border);
  border-radius: var(--radius-pill);
  background: var(--v2-bg);
  color: var(--v2-ink);
  font: var(--weight-medium) var(--v2-text-caption)/1.333 var(--font-body);
  white-space: nowrap;
}`

export const textStyle = {
  display: 'v2-display',
  title: 'v2-title',
  heading: 'v2-heading',
  body: 'v2-body',
  label: 'v2-label',
  caption: 'v2-caption',
  numeric: 'v2-numeric',
} as const
export type TextStyle = keyof typeof textStyle
