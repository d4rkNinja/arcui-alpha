/** Text style classes (.v2-display, .v2-title, ...) and status badges, built only from type tokens. */
export const type = `:where(:root) {
  & .v2-display { font: var(--weight-semibold) var(--v2-text-display)/var(--v2-leading-display) var(--font-display); letter-spacing: var(--tracking-display); }
  & .v2-title { font: var(--weight-semibold) var(--v2-text-title)/var(--v2-leading-title) var(--font-body); letter-spacing: var(--tracking-tight); }
  & .v2-heading { font: var(--weight-medium) var(--v2-text-heading)/var(--v2-leading-heading) var(--font-body); letter-spacing: var(--tracking-snug); }
  & .v2-body { font: var(--weight-regular) var(--v2-text-body)/var(--v2-leading-body) var(--font-body); letter-spacing: var(--tracking-body); }
  & .v2-label { font: var(--weight-medium) var(--v2-text-label)/var(--v2-leading-label) var(--font-body); letter-spacing: var(--tracking-body); }
  & .v2-caption { font: var(--weight-regular) var(--v2-text-caption)/var(--v2-leading-caption) var(--font-body); }
  & .v2-numeric { font: var(--weight-medium) var(--v2-text-numeric)/var(--v2-leading-numeric) var(--font-body); letter-spacing: var(--tracking-snug); font-variant-numeric: tabular-nums; }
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
  border-radius: var(--chip-radius);
  background: var(--v2-bg);
  color: var(--v2-ink);
  font: var(--weight-medium) var(--v2-text-caption)/var(--v2-leading-caption) var(--font-body);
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
