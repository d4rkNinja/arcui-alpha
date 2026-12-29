/**
 * THE source of truth for every design value in the ecosystem.
 * `npm run tokens` turns this file into tokens.css; motion presets import it directly.
 * Never edit tokens.css by hand and never repeat these values elsewhere.
 *
 * Three tiers, and a component may only reach downwards from the top one:
 *   1. primitive   raw ramps and scales. Never referenced by components.
 *   2. semantic    meaning per theme: surfaces, text, lines, actions, elevation.
 *   3. component   what a button, field, menu or table is made of. Density changes this tier.
 */

/* ────────────────────────────────  1. PRIMITIVES  ──────────────────────────────── */

/** A cool neutral ramp. The faint blue cast keeps greys from reading as dirty beside the accent. */
export const neutral = {
  0: 'oklch(100% 0 0)',
  25: 'oklch(98.7% .002 250)',
  50: 'oklch(97.6% .003 250)',
  100: 'oklch(96% .004 250)',
  200: 'oklch(92.4% .006 250)',
  300: 'oklch(86.6% .009 250)',
  400: 'oklch(72% .012 250)',
  500: 'oklch(52% .016 250)',
  600: 'oklch(43% .016 250)',
  700: 'oklch(36% .014 250)',
  800: 'oklch(28% .011 250)',
  850: 'oklch(23.5% .01 250)',
  900: 'oklch(19.6% .009 250)',
  925: 'oklch(16.4% .008 250)',
  950: 'oklch(13.6% .007 250)',
  1000: 'oklch(0% 0 0)',
} as const

/** Ink used by every shadow, so shadows are tinted the same way everywhere. */
const ink = (alpha: number) => `oklch(22% .03 250 / ${alpha})`
const shade = (alpha: number) => `oklch(0% 0 0 / ${alpha})`
const light = (alpha: number) => `oklch(100% 0 0 / ${alpha})`

/* ────────────────────────────────  2. SEMANTIC  ──────────────────────────────── */

export const color = {
  light: {
    background: neutral[25],
    surface: neutral[0],
    'surface-raised': neutral[0],
    'surface-muted': neutral[100],
    'surface-sunken': neutral[50],
    'surface-inverse': neutral[900],
    /* The lifted pill inside a sunken track: tabs, segments, switches between views. */
    'surface-selected': neutral[0],
    foreground: 'oklch(21% .014 250)',
    'foreground-inverse': neutral[25],
    'text-secondary': neutral[600],
    'text-muted': neutral[500],
    border: neutral[200],
    'border-subtle': 'oklch(94.8% .004 250)',
    'border-strong': neutral[300],
    'control-track': 'oklch(90% .008 250)',
    'control-track-hover': 'oklch(86% .01 250)',
    'control-thumb': neutral[0],
    'control-thumb-shadow': `0 0 0 .5px ${ink(0.08)}, 0 1px 2px ${ink(0.18)}, 0 2px 6px ${ink(0.08)}`,
    /* Lines drawn with light and ink: they stay correct over any surface, unlike a solid border colour. */
    'edge-light': light(0.9),
    'edge-light-strong': light(0.24),
    ring: ink(0.08),
    'ring-strong': ink(0.15),
    highlight: ink(0.055),
    'highlight-strong': ink(0.09),
    'accent-soft-mix': '9%',
    'accent-soft-mix-hover': '14%',
    'tone-blue': 'oklch(52% .18 258)',
    'tone-teal': 'oklch(50% .095 182)',
    'tone-sky': 'oklch(51% .11 240)',
    'tone-orchid': 'oklch(52% .17 322)',
    'tone-violet': 'oklch(51% .16 290)',
    'tone-rose': 'oklch(53% .18 10)',
    'tone-amber': 'oklch(53% .12 68)',
    'v2-green': 'oklch(50% .15 150)',
    'v2-amber': 'oklch(50% .13 65)',
    'v2-red': 'oklch(53% .21 25)',
    'v2-tint': '7%',
    'v2-edge': '18%',
    scrim: ink(0.28),
    'arc-gradient-from': 'oklch(90% .045 300)',
    'arc-gradient-to': 'oklch(92% .045 65)',
    'arc-gradient-foreground': 'oklch(22% .01 300)',
    'arc-gradient-soft': 'linear-gradient(135deg, oklch(97.5% .016 300), oklch(98% .016 65))',
    'arc-gradient-line': 'linear-gradient(100deg, oklch(83% .06 300), oklch(86% .06 65))',
    'arc-gradient-ink': 'linear-gradient(100deg, oklch(47% .1 300), oklch(50% .09 55))',
    'syntax-string': 'oklch(46% .13 150)',
    'syntax-number': 'oklch(50% .14 55)',
    'syntax-type': 'oklch(46% .13 230)',
    'syntax-function': 'oklch(43% .12 25)',
    'syntax-property': 'oklch(44% .12 85)',
    'series-1': '#00776b',
    'series-2': '#7128a5',
    'series-3': '#925900',
    'series-4': '#1a6cb3',
    /* Elevation. Each step is an edge of light plus layered ink, so nothing looks like a single blurred smudge. */
    'shadow-control': `inset 0 1px 0 ${light(0.9)}, 0 1px 1px ${ink(0.05)}, 0 1px 3px -1px ${ink(0.09)}`,
    'shadow-control-hover': `inset 0 1px 0 ${light(0.9)}, 0 2px 4px -1px ${ink(0.08)}, 0 4px 10px -4px ${ink(0.12)}`,
    'shadow-pressed': `inset 0 1px 3px ${ink(0.14)}`,
    'shadow-accent': `inset 0 1px 0 ${light(0.24)}, inset 0 -1px 0 ${shade(0.16)}, 0 1px 2px ${ink(0.18)}`,
    'shadow-accent-hover': `inset 0 1px 0 ${light(0.3)}, inset 0 -1px 0 ${shade(0.16)}, 0 4px 12px -4px ${ink(0.3)}`,
    'shadow-resting': `0 0 0 .5px ${ink(0.04)}, 0 1px 2px ${ink(0.05)}`,
    'shadow-raised': `0 0 0 1px ${ink(0.05)}, 0 4px 8px -4px ${ink(0.08)}, 0 12px 28px -10px ${ink(0.14)}`,
    'shadow-floating': `0 0 0 1px ${ink(0.07)}, 0 6px 12px -6px ${ink(0.12)}, 0 20px 44px -12px ${ink(0.22)}`,
    'shadow-modal': `0 0 0 1px ${ink(0.08)}, 0 12px 24px -12px ${ink(0.18)}, 0 40px 80px -20px ${ink(0.32)}`,
  },
  dark: {
    background: neutral[925],
    surface: neutral[900],
    'surface-raised': neutral[850],
    'surface-muted': 'oklch(24.6% .01 250)',
    'surface-sunken': neutral[950],
    'surface-inverse': neutral[100],
    'surface-selected': 'oklch(31% .013 250)',
    foreground: 'oklch(94.4% .004 250)',
    'foreground-inverse': neutral[900],
    'text-secondary': 'oklch(78% .012 250)',
    'text-muted': 'oklch(69% .014 250)',
    border: 'oklch(29% .011 250)',
    'border-subtle': 'oklch(25% .01 250)',
    'border-strong': 'oklch(37% .014 250)',
    'control-track': 'oklch(33% .012 250)',
    'control-track-hover': 'oklch(38% .014 250)',
    'control-thumb': 'oklch(97% 0 0)',
    'control-thumb-shadow': `0 0 0 .5px ${shade(0.3)}, 0 1px 2px ${shade(0.35)}, 0 2px 6px ${shade(0.2)}`,
    'edge-light': light(0.06),
    'edge-light-strong': light(0.28),
    ring: light(0.08),
    'ring-strong': light(0.16),
    highlight: light(0.06),
    'highlight-strong': light(0.1),
    'accent-soft-mix': '15%',
    'accent-soft-mix-hover': '22%',
    'tone-blue': 'oklch(74% .15 255)',
    'tone-teal': 'oklch(79% .13 182)',
    'tone-sky': 'oklch(79% .095 236)',
    'tone-orchid': 'oklch(76% .15 322)',
    'tone-violet': 'oklch(74% .125 290)',
    'tone-rose': 'oklch(71% .155 8)',
    'tone-amber': 'oklch(83% .12 78)',
    'v2-green': 'oklch(78% .175 150)',
    'v2-amber': 'oklch(84% .16 78)',
    'v2-red': 'oklch(72% .18 23)',
    'v2-tint': '12%',
    'v2-edge': '24%',
    scrim: shade(0.6),
    'arc-gradient-from': 'oklch(38% .05 300)',
    'arc-gradient-to': 'oklch(40% .045 60)',
    'arc-gradient-foreground': 'oklch(96% .005 300)',
    'arc-gradient-soft': 'linear-gradient(135deg, oklch(23.5% .016 300), oklch(24% .014 65))',
    'arc-gradient-line': 'linear-gradient(100deg, oklch(48% .06 300), oklch(52% .055 65))',
    'arc-gradient-ink': 'linear-gradient(100deg, oklch(82% .07 300), oklch(86% .065 70))',
    'syntax-string': 'oklch(77% .15 150)',
    'syntax-number': 'oklch(80% .14 75)',
    'syntax-type': 'oklch(79% .13 230)',
    'syntax-function': 'oklch(80% .13 25)',
    'syntax-property': 'oklch(79% .12 85)',
    'series-1': '#2fc9b4',
    'series-2': '#c46be0',
    'series-3': '#f08020',
    'series-4': '#55adff',
    'shadow-control': `inset 0 1px 0 ${light(0.06)}, 0 1px 2px ${shade(0.35)}`,
    'shadow-control-hover': `inset 0 1px 0 ${light(0.09)}, 0 3px 8px -2px ${shade(0.5)}`,
    'shadow-pressed': `inset 0 1px 3px ${shade(0.45)}`,
    'shadow-accent': `inset 0 1px 0 ${light(0.3)}, inset 0 -1px 0 ${shade(0.22)}, 0 1px 2px ${shade(0.4)}`,
    'shadow-accent-hover': `inset 0 1px 0 ${light(0.36)}, inset 0 -1px 0 ${shade(0.22)}, 0 4px 14px -4px ${shade(0.6)}`,
    'shadow-resting': `inset 0 1px 0 ${light(0.035)}, 0 1px 2px ${shade(0.3)}`,
    'shadow-raised': `inset 0 1px 0 ${light(0.05)}, 0 0 0 1px ${light(0.03)}, 0 12px 28px -10px ${shade(0.55)}`,
    'shadow-floating': `inset 0 1px 0 ${light(0.07)}, 0 0 0 1px ${light(0.07)}, 0 20px 44px -12px ${shade(0.7)}`,
    'shadow-modal': `inset 0 1px 0 ${light(0.08)}, 0 0 0 1px ${light(0.08)}, 0 40px 80px -20px ${shade(0.8)}`,
  },
} as const

/** Aliases resolved per theme. */
export const aliases = {
  'tone-green': 'var(--v2-green)',
  success: 'var(--v2-green)',
  warning: 'var(--v2-amber)',
  danger: 'var(--v2-red)',
  info: 'var(--v2-blue)',
  'v2-blue': 'var(--tone-blue)',
  'v2-neutral': 'var(--text-secondary)',
  'focus-ring': 'transparent',
  'copy-done': 'var(--foreground)',
  'arc-gradient': 'linear-gradient(100deg, var(--arc-gradient-from), var(--arc-gradient-to))',
} as const

/** Values derived from the active accent. Re-declared at every theme and accent scope so nested scopes recolour. */
export const accentDerived = {
  'control-on-subtle': 'color-mix(in oklab, var(--control-on) 10%, transparent)',
  'accent-soft': 'color-mix(in oklab, var(--accent) var(--accent-soft-mix), var(--surface))',
  'accent-soft-hover': 'color-mix(in oklab, var(--accent) var(--accent-soft-mix-hover), var(--surface))',
  'accent-soft-lit': 'linear-gradient(180deg, color-mix(in oklab, var(--accent) calc(var(--accent-soft-mix) - 3%), var(--surface)), color-mix(in oklab, var(--accent) calc(var(--accent-soft-mix) + 2%), var(--surface)))',
  'accent-soft-ring': 'inset 0 1px 0 var(--edge-light), inset 0 0 0 1px color-mix(in oklab, var(--accent) 16%, transparent), 0 1px 1px color-mix(in oklab, var(--accent) 10%, transparent)',
  'accent-line': 'color-mix(in oklab, var(--accent) 42%, var(--surface))',
  'accent-hover': 'color-mix(in oklab, var(--accent) 90%, var(--foreground))',
  /* The bar a field draws from its centre on focus. Use as a background layer: `var(--focus-edge) / <width> var(--border-width-thick)`. */
  'focus-edge': 'linear-gradient(var(--accent), var(--accent)) no-repeat center bottom',
} as const

type AccentSet = {
  accent: string; strong: string; subtle: string; foreground: string
  control: string; thumbOn: string; glyph: string
  /** Text-safe version of the accent, for links and small accent text. Defaults to `accent`. */
  link?: string
}
export type AccentName = 'pine' | 'blue' | 'neutral' | 'violet' | 'green' | 'amber' | 'orange' | 'coral' | 'rose'
export const defaultAccent: AccentName = 'pine'

export const accent: Record<AccentName, { light: AccentSet; dark: AccentSet }> = {
  pine: {
    light: { accent: 'oklch(46.5% .09 184)', strong: 'oklch(38% .076 185)', subtle: 'color-mix(in oklab, oklch(46.5% .09 184) 11%, transparent)', foreground: neutral[0], control: 'oklch(46.5% .09 184)', thumbOn: neutral[0], glyph: neutral[0] },
    dark: { accent: 'oklch(77% .112 179)', strong: 'oklch(86% .09 179)', subtle: 'color-mix(in oklab, oklch(77% .112 179) 18%, transparent)', foreground: 'oklch(18% .035 185)', control: 'oklch(77% .112 179)', thumbOn: 'oklch(18% .035 185)', glyph: 'oklch(18% .035 185)' },
  },
  blue: {
    light: { accent: 'oklch(52% .2 259)', strong: 'oklch(45% .18 259)', subtle: 'color-mix(in oklab, oklch(52% .2 259) 12%, transparent)', foreground: neutral[0], control: 'oklch(52% .2 259)', thumbOn: neutral[0], glyph: neutral[0] },
    dark: { accent: 'oklch(54% .19 258)', strong: 'oklch(78% .12 258)', subtle: 'color-mix(in oklab, oklch(54% .19 258) 22%, transparent)', foreground: neutral[0], control: 'oklch(54% .19 258)', thumbOn: neutral[0], glyph: neutral[0], link: 'oklch(73% .16 257)' },
  },
  neutral: {
    light: { accent: neutral[850], strong: neutral[900], subtle: ink(0.1), foreground: neutral[0], control: neutral[850], thumbOn: neutral[0], glyph: neutral[0] },
    dark: { accent: 'oklch(90% .004 250)', strong: neutral[25], subtle: light(0.13), foreground: neutral[925], control: 'oklch(93% .004 250)', thumbOn: neutral[900], glyph: neutral[900] },
  },
  violet: {
    light: { accent: '#6b39f0', strong: '#5528ce', subtle: 'rgb(119 71 255 / .13)', foreground: '#ffffff', control: '#6b39f0', thumbOn: '#ffffff', glyph: '#ffffff' },
    dark: { accent: '#a78bff', strong: '#c7b7ff', subtle: 'rgb(119 71 255 / .22)', foreground: '#150c2e', control: '#8a66ff', thumbOn: '#ffffff', glyph: '#ffffff' },
  },
  green: {
    light: { accent: '#087c54', strong: '#065f40', subtle: 'rgb(13 184 121 / .13)', foreground: '#ffffff', control: '#0b8f60', thumbOn: '#ffffff', glyph: '#ffffff' },
    dark: { accent: '#53dca6', strong: '#93efd0', subtle: 'rgb(13 184 121 / .2)', foreground: '#08160f', control: '#1fae78', thumbOn: '#ffffff', glyph: '#ffffff' },
  },
  amber: {
    light: { accent: '#8f5b00', strong: '#754a00', subtle: 'rgb(243 173 32 / .16)', foreground: '#ffffff', control: '#eda11a', thumbOn: '#ffffff', glyph: '#2a1c03' },
    dark: { accent: '#ffcb62', strong: '#ffe0a1', subtle: 'rgb(243 173 32 / .2)', foreground: '#20190d', control: '#e8a52a', thumbOn: '#ffffff', glyph: '#241803' },
  },
  orange: {
    light: { accent: '#aa4700', strong: '#8a3900', subtle: 'rgb(244 129 32 / .13)', foreground: '#ffffff', control: '#c85a08', thumbOn: '#ffffff', glyph: '#ffffff' },
    dark: { accent: '#ffad5e', strong: '#ffd0a0', subtle: 'rgb(244 129 32 / .2)', foreground: '#17130f', control: '#ef873a', thumbOn: '#ffffff', glyph: '#ffffff' },
  },
  coral: {
    light: { accent: '#b92c27', strong: '#97201c', subtle: 'rgb(241 95 85 / .14)', foreground: '#ffffff', control: '#cf3f36', thumbOn: '#ffffff', glyph: '#ffffff' },
    dark: { accent: '#ff9386', strong: '#ffc1ba', subtle: 'rgb(241 95 85 / .2)', foreground: '#21110f', control: '#ec6a60', thumbOn: '#ffffff', glyph: '#ffffff' },
  },
  rose: {
    light: { accent: '#ae2570', strong: '#8d1a59', subtle: 'rgb(237 78 157 / .14)', foreground: '#ffffff', control: '#c7337f', thumbOn: '#ffffff', glyph: '#ffffff' },
    dark: { accent: '#ff8bc5', strong: '#ffc0df', subtle: 'rgb(237 78 157 / .2)', foreground: '#250f1b', control: '#e457a0', thumbOn: '#ffffff', glyph: '#ffffff' },
  },
}

/* Scales shared by the semantic and component tiers. */

export const space = {
  px: '1px', '0-5': '.125rem', 1: '.25rem', '1-5': '.375rem', 2: '.5rem', '2-5': '.625rem', 3: '.75rem', '3-5': '.875rem',
  4: '1rem', 5: '1.125rem', 6: '1.25rem', 7: '1.375rem', 8: '1.5rem', 9: '1.75rem', 10: '2rem', 11: '2.25rem',
  12: '2.5rem', 14: '2.75rem', 16: '3rem', 20: '3.5rem', 24: '4rem',
} as const
/**
 * The 4px grid for fixed geometry (artwork, chart plots, column widths): `calc(var(--unit) * 9)`.
 * It never changes with density. Anything a person operates uses a component token instead.
 */
export const unit = '.25rem'
/**
 * `control`, `panel`, `surface` and `pill` are the semantic radii that brand themes override. The t-shirt steps are fixed
 * radii for details nested inside them, so a rounded brand does not turn every chip and swatch into a circle.
 */
export const radius = {
  '2xs': '.125rem', xs: '.25rem', sm: '.375rem', md: '.5rem', lg: '.625rem', xl: '.75rem', '2xl': '.875rem', '3xl': '1rem', '4xl': '1.25rem',
  control: '.625rem', panel: '1rem', surface: '1.25rem', pill: '9999px',
} as const
export const controlHeight = { xs: '1.75rem', sm: '2rem', md: '2.5rem', lg: '3rem' } as const
export const size = {
  'icon-xs': '.75rem', 'icon-sm': '.875rem', 'icon-md': '1rem', 'icon-lg': '1.25rem', 'icon-xl': '1.5rem',
  'touch-target': '2.75rem',
  'touch-field-size': '1rem',
  'width-popover': '18rem', 'width-panel': '24rem', 'width-dialog': '30rem', 'width-prose': '42rem',
  'width-page': '76rem', 'width-sidebar': '15rem', 'width-rail': '3.5rem',
  'height-chart': '15rem', 'height-screen': '40rem',
} as const
/** Icon glyph sizes in pixels, for the size prop of icon components. CSS uses --icon-*. */
export const iconSize = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24 } as const
export const borderWidth = { 'border-width': '1px', 'border-width-medium': '1.5px', 'border-width-thick': '2px', 'border-width-heavy': '3px' } as const
export const fontFamily = {
  display: 'var(--font-geist, "Geist Variable"), sans-serif',
  body: 'var(--font-inter, "Inter Variable"), sans-serif',
  mono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
  emoji: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"',
} as const
export const fontWeight = { regular: '400', medium: '500' } as const
export const fontSize = {
  '3xs': '.625rem', '2xs': '.6875rem', xs: '.75rem', sm: '.8125rem', base: '.875rem', lg: '.9375rem', xl: '1.125rem',
  '2xl': '1.25rem', '3xl': '1.5rem', '4xl': '2rem', '5xl': '2.5rem',
} as const
export const tracking = { display: '-.032em', tight: '-.022em', snug: '-.012em', body: '-.005em', wide: '.05em', wider: '.08em' } as const
export const leading = { none: '1', display: '1.1', tight: '1.25', snug: '1.35', body: '1.45', relaxed: '1.6', loose: '1.75' } as const
/** Preserve the line metrics of the public v2 type classes independently of density. */
export const typeMetrics = {
  display: '1.125', title: '1.3', heading: '1.333', body: '1.46', label: '1.38', caption: '1.333', numeric: '1.43',
} as const
/** Fixed line boxes, for rows that must align to a pixel height instead of scaling with their font size. */
export const lineBox = { xs: '1rem', sm: '1.25rem', md: '1.5rem', lg: '1.75rem', xl: '2rem' } as const
/** Pure black and white, identical in every theme: masks, QR codes and edges drawn over media. */
export const staticColor = { white: neutral[0], black: neutral[1000] } as const
export const opacity = { wash: '.08', faint: '.16', soft: '.32', disabled: '.48', muted: '.64', strong: '.84', near: '.92' } as const
export const zIndex = { base: '0', raised: '1', sticky: '10', header: '20', dropdown: '40', overlay: '50', modal: '60', toast: '70', tooltip: '80' } as const
export const breakpoint = { xs: 320, sm: 375, md: 768, lg: 1024, xl: 1440 } as const
export const accessibility = { 'focus-outline-width': '2px', 'focus-outline-offset': '2px', 'min-target': '2.75rem', 'min-contrast-text': '4.5' } as const

/* ────────────────────────────────  3. COMPONENT  ──────────────────────────────── */

/**
 * What each kind of component is made of. Values reference the semantic tier, so most of them follow density on their own;
 * `density` below overrides the rest.
 */
export const component = {
  'text-field': 'max(var(--text-sm), var(--text-field-floor))',
  'v2-text-display': 'var(--text-4xl)',
  'v2-text-title': 'var(--text-2xl)',
  'v2-text-heading': 'var(--text-lg)',
  'v2-text-body': 'var(--text-sm)',
  'v2-text-label': 'var(--text-sm)',
  'v2-text-caption': 'var(--text-xs)',
  'v2-text-numeric': 'var(--text-base)',
  'button-height': 'var(--control-height-md)',
  'button-pad-x': 'var(--space-8)',
  'button-gap': 'var(--space-2)',
  'field-height': 'var(--control-height-md)',
  'field-pad-x': 'var(--space-3)',
  'field-gap': 'var(--space-2)',
  'field-bg': 'var(--surface)',
  /* A field is a shallow well: the inverse of the raised buttons beside it. */
  'field-shadow': 'inset 0 1px 2px var(--highlight)',
  'field-border': 'var(--border-strong)',
  'field-border-hover': 'color-mix(in oklab, var(--text-muted) 55%, var(--border-strong))',
  'menu-pad': 'var(--space-1)',
  'menu-item-height': 'var(--control-height-sm)',
  'menu-item-pad-x': 'var(--space-3)',
  /* Concentric with the menu: outer radius minus the padding around the item. */
  'menu-item-radius': 'max(var(--radius-xs), calc(var(--radius-panel) - var(--menu-pad)))',
  'tab-height': 'var(--control-height-sm)',
  'tab-pad-x': 'var(--space-3)',
  'indicator-radius': 'max(var(--radius-xs), calc(var(--radius-control) - var(--space-0-5)))',
  'nav-item-height': 'var(--control-height-sm)',
  'row-height': 'var(--table-row-height)',
  'table-row-height': '2.5rem',
  'table-head-height': '2.125rem',
  'table-cell-pad-x': 'var(--space-3)',
  'card-pad': 'clamp(var(--space-4), 4vw, var(--space-8))',
  'card-gap': 'var(--space-4)',
  'dialog-pad': 'clamp(var(--space-4), 4vw, var(--space-8))',
  'toolbar-height': 'var(--control-height-lg)',
  'chip-height': '1.5rem',
  'chip-pad-x': 'var(--space-2)',
  'avatar-size': 'var(--control-height-sm)',
  'check-size': '1rem',
  'switch-width': '2rem',
  'switch-height': '1.125rem',
  'slider-track': '.25rem',
  'slider-thumb': '1rem',
} as const

export type Density = 'compact' | 'default' | 'comfortable'
export const defaultDensity: Density = 'default'

/** Keys any density overrides. Every density block declares all of them, so a nested scope can go back to `default`. */
export const density: Record<Density, Record<string, string>> = {
  compact: {
    'control-height-xs': '1.5rem', 'control-height-sm': '1.75rem', 'control-height-md': '2rem', 'control-height-lg': '2.25rem',
    'radius-control': '.5rem', 'radius-panel': '.75rem', 'radius-surface': '1rem',
    'space-3': '.75rem', 'space-3-5': '.75rem', 'space-4': '.75rem', 'space-5': '1rem', 'space-6': '1rem', 'space-7': '1rem', 'space-8': '1.25rem', 'space-9': '1.5rem', 'space-10': '1.5rem', 'space-11': '1.75rem', 'space-12': '2rem', 'space-14': '2.5rem', 'space-16': '2.5rem', 'space-20': '3rem', 'space-24': '3.5rem',
    'table-row-height': '2rem', 'table-head-height': '1.875rem', 'chip-height': '1.25rem', 'switch-width': '1.75rem', 'switch-height': '1rem', 'slider-thumb': '.875rem',
  },
  default: {},
  comfortable: {
    'text-sm': '.875rem', 'text-base': '.9375rem', 'text-lg': '1.0625rem', 'text-xl': '1.25rem', 'text-2xl': '1.5rem', 'text-3xl': '1.875rem', 'text-4xl': '2.5rem', 'text-5xl': '3.25rem',
    'control-height-xs': '2rem', 'control-height-sm': '2.5rem', 'control-height-md': '3rem', 'control-height-lg': '3.5rem',
    'radius-control': '.75rem', 'radius-panel': '1rem', 'radius-surface': '1.375rem',
    'space-3': '1rem', 'space-3-5': '1rem', 'space-4': '1.25rem', 'space-5': '1.25rem', 'space-6': '1.5rem', 'space-7': '1.5rem', 'space-8': '1.75rem', 'space-9': '2rem', 'space-10': '2.25rem', 'space-11': '2.5rem', 'space-12': '3rem', 'space-14': '3.25rem', 'space-16': '3.5rem', 'space-20': '4rem', 'space-24': '4.5rem',
    'table-row-height': '3rem', 'table-head-height': '2.5rem', 'chip-height': '1.625rem', 'switch-width': '2.375rem', 'switch-height': '1.375rem', 'check-size': '1.125rem', 'slider-thumb': '1.125rem',
  },
}

/**
 * Frame tokens used by the framed original items (blocks and the components not vendored from Arc).
 * They share the accent and radii of everything else; only the hairline frame and head band are theirs.
 */
export const frame = { 'frame-radius': 'var(--radius-panel)', 'frame-border': 'var(--border-width) solid var(--border)', 'frame-head': 'color-mix(in oklab, var(--surface-muted) 24%, var(--surface))' } as const

/** Brand themes: override any token by name. Add a brand here and every component follows. */
export const brands: Record<string, Record<string, string>> = {
  default: {},
  sharp: { 'radius-control': '.25rem', 'radius-panel': '.375rem', 'radius-surface': '.5rem' },
  soft: { 'radius-control': '9999px', 'radius-panel': '1.5rem', 'radius-surface': '2rem' },
  editorial: { 'font-display': 'Georgia, "Times New Roman", serif', 'radius-control': '.375rem', 'radius-panel': '.5rem', 'radius-surface': '.75rem', 'tracking-display': '-.012em' },
}

/* ────────────────────────────────  MOTION  ──────────────────────────────── */

/** Seconds for Motion, emitted as ms for CSS. */
export const duration = { instant: 0.08, fast: 0.14, exit: 0.12, standard: 0.18, considered: 0.28, spring: 0.24, slow: 0.36, deliberate: 0.48, ambient: 1.6 } as const
/** Waits before something starts: hover intent, tooltips, and the gap between a surface and its contents. */
export const delay = { none: 0, follow: 0.04, intent: 0.12, tooltip: 0.35 } as const
/** How far things travel when they enter, in pixels. */
export const distance = { nudge: 2, sm: 4, md: 8, lg: 16, xl: 24 } as const
/** Scale endpoints. Nothing ever enters from scale 0. */
export const scale = { press: 0.97, 'press-wide': 0.985, 'press-icon': 0.93, enter: 0.96, drag: 1.03 } as const
/** Periods for looping CSS animations. Kept out of `duration` because reduced motion zeroes those, and a loop needs its own branch. */
export const loop = { spin: 0.7, pulse: 1.4, shimmer: 1.8, breathe: 2.4, drift: 40 } as const
export const easing = {
  enter: [0.16, 1, 0.3, 1],
  standard: [0.22, 1, 0.36, 1],
  exit: [0.7, 0, 0.84, 0],
  inOut: [0.65, 0, 0.35, 1],
  /** A surface growing into another: slow away and slow to arrive. */
  morph: [0.4, 0.1, 0.4, 1],
  /** Fast out, long soft landing, never past the target. */
  landing: [0.12, 0.8, 0.16, 1],
} as const
/** Motion values for items built on the first motion scale (`motionTokens`): slightly longer than `duration`. */
export const durationV1 = { instant: 0.1, fast: 0.15, exit: 0.14, standard: 0.2, considered: 0.36 } as const

/** Press depth and hover travel. Zeroed under reduced motion. */
export const interaction = { 'press-scale': 'var(--scale-press)', 'press-scale-icon': 'var(--scale-press-icon)', 'hover-lift': 'calc(-1 * var(--distance-nudge))' } as const

/** Critically damped CSS spring (no overshoot). */
export const easeSpringCss = 'linear(0, 0.0213, 0.0739, 0.1443, 0.2235, 0.305, 0.3849, 0.4606, 0.5305, 0.594, 0.6508, 0.7011, 0.7452, 0.7836, 0.8168, 0.8454, 0.8699, 0.8907, 0.9084, 0.9234, 0.9361, 0.9467, 0.9557, 0.9632, 0.9694, 0.9747, 0.979, 0.9826, 0.9857, 0.9882, 0.9902, 0.992, 0.9934, 0.9946, 0.9955, 0.9963, 1)'
/** A CSS spring with one small overshoot, for confirmations and toggles. */
export const easeBounceCss = 'linear(0, 0.0577, 0.194, 0.3695, 0.5539, 0.7268, 0.8759, 0.996, 1.0862, 1.1481, 1.1852, 1.2019, 1.1,  1.052, 1.018, 0.995, 0.984, 0.982, 0.987, 0.994, 1)'

export const spring = {
  responsive: { type: 'spring', stiffness: 520, damping: 44 },
  gentle: { type: 'spring', stiffness: 340, damping: 34 },
  snappy: { type: 'spring', visualDuration: 0.16, bounce: 0 },
  smooth: { type: 'spring', visualDuration: 0.24, bounce: 0 },
  morph: { type: 'spring', visualDuration: 0.24, bounce: 0 },
  resize: { type: 'spring', stiffness: 1156, damping: 68 },
  collapse: { type: 'spring', stiffness: 1764, damping: 84 },
  roll: { type: 'spring', visualDuration: 0.6, bounce: 0 },
  /** A handle trailing the pointer on a soft tether. */
  tether: { type: 'spring', stiffness: 420, damping: 36, mass: 0.7 },
  /** Soft bodies that wobble before they settle. */
  jelly: { type: 'spring', stiffness: 300, damping: 28.4 },
  /** Gestures and celebratory moments only. */
  playful: { type: 'spring', visualDuration: 0.36, bounce: 0.22 },
  /** The front edge of an elastic indicator: it arrives first. */
  lead: { type: 'spring', stiffness: 700, damping: 50 },
  /** The back edge of an elastic indicator: it catches up, so the pill stretches and settles. */
  trail: { type: 'spring', stiffness: 320, damping: 34 },
  /** A highlight following the pointer or the arrow keys between rows. */
  glide: { type: 'spring', stiffness: 900, damping: 62 },
} as const
export const stagger = { char: 0.016, word: 0.04, line: 0.08, item: 0.035 } as const
export const blur = { subtle: 2, soft: 4, text: 8, backdrop: 6 } as const

/* ────────────────────────────────  CHART SERIES  ──────────────────────────────── */

/**
 * Series 1 is the accent; series 2 to 4 rotate its hue at lightness steps around it, so charts follow
 * every accent. A neutral accent falls back to teal. The hex values in `color` serve browsers without relative colour.
 */
const chroma = 'sign(max(c - .02, 0))'
const hue = (turn: number) => `calc(h * ${chroma} + 190 * (1 - ${chroma}) + ${turn})`
const series = (base: number, steps: { offset: string; c: number; turn: number }[], range: string) => [
  `oklch(from var(--accent) calc(l * ${chroma} + ${base} * (1 - ${chroma})) calc(c * ${chroma} + .11 * (1 - ${chroma})) calc(h * ${chroma} + 190 * (1 - ${chroma})))`,
  ...steps.map((s) => `oklch(from var(--accent) clamp(${range.replace('x', `l * ${chroma} + ${base} * (1 - ${chroma})${s.offset}`)}) ${s.c} ${hue(s.turn)})`),
]
export const seriesFromAccent = {
  light: series(0.55, [{ offset: ' - 0.06', c: 0.19, turn: 118 }, { offset: ' + 0.14', c: 0.15, turn: 242 }, { offset: '', c: 0.19, turn: 68 }], '.45, x, .76'),
  dark: series(0.76, [{ offset: ' - 0.14', c: 0.2, turn: 128 }, { offset: ' + 0.02', c: 0.17, turn: 232 }, { offset: ' - 0.08', c: 0.17, turn: 74 }], '.485, x, .78'),
}
