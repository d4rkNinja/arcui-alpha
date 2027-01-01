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

/** A near-monochrome ramp: soft whites, misty greys and gentle charcoal, with only a trace of cool in the middle. */
export const neutral = {
  0: '#ffffff',
  25: '#fafafa',
  50: '#f7f7f8',
  100: '#f1f2f3',
  200: '#ebecee',
  300: '#dcdde1',
  400: '#a1a1aa',
  500: '#62656e',
  600: '#50545c',
  700: '#3f4046',
  800: '#27272a',
  850: '#202022',
  900: '#19191b',
  925: '#141415',
  950: '#101011',
  1000: '#000000',
} as const

/** Ink used by every shadow, so shadows are tinted the same way everywhere. */
const ink = (alpha: number) => `oklch(21% .012 275 / ${alpha})`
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
    'surface-inverse': '#1c1c1f',
    /* The lifted pill inside a sunken track: tabs, segments, switches between views. */
    'surface-selected': neutral[0],
    foreground: '#171717',
    'foreground-inverse': neutral[25],
    'text-secondary': neutral[600],
    'text-muted': neutral[500],
    border: ink(0.085),
    'border-subtle': ink(0.055),
    'border-strong': ink(0.13),
    'control-track': neutral[300],
    'control-track-hover': '#d0d1d6',
    /* The edge that identifies a text field or switch on any surface: 3:1 or better (WCAG 1.4.11). Hairline order tokens stay for dividers. */
    'control-border': '#8a8d96',
    'control-thumb': neutral[0],
    'control-thumb-shadow': `0 0 0 .5px ${ink(0.07)}, 0 1px 2px ${ink(0.14)}, 0 2px 6px ${ink(0.07)}`,
    /* Lines drawn with light and ink: they stay correct over any surface, unlike a solid border colour. */
    'edge-light': light(0.9),
    'edge-light-strong': light(0.22),
    ring: ink(0.07),
    'ring-strong': ink(0.125),
    highlight: ink(0.045),
    'highlight-strong': ink(0.075),
    'accent-soft-mix': '8%',
    'accent-soft-mix-hover': '12%',
    'tone-blue': 'oklch(52% .15 258)',
    'tone-teal': 'oklch(50% .085 182)',
    'tone-sky': 'oklch(51% .095 240)',
    'tone-orchid': 'oklch(52% .14 322)',
    'tone-violet': 'oklch(51% .135 290)',
    'tone-rose': 'oklch(53% .15 10)',
    'tone-amber': 'oklch(52% .105 68)',
    'v2-green': 'oklch(50% .12 152)',
    'v2-amber': 'oklch(50% .11 65)',
    'v2-red': 'oklch(53% .18 25)',
    'v2-tint': '7%',
    'v2-edge': '16%',
    scrim: ink(0.2),
    /* Frosted glass. Level 3 is for panels that sit on the page, level 4 for surfaces that float over it. */
    'glass-frosted-opacity': '89%',
    'glass-floating-opacity': '83%',
    'glass-saturation': '1.14',
    'arc-gradient-from': 'oklch(91% .03 300)',
    'arc-gradient-to': 'oklch(93% .03 65)',
    'arc-gradient-foreground': 'oklch(22% .008 300)',
    'arc-gradient-soft': 'linear-gradient(135deg, oklch(97.8% .01 300), oklch(98.2% .01 65))',
    'arc-gradient-line': 'linear-gradient(100deg, oklch(84% .045 300), oklch(87% .045 65))',
    'arc-gradient-ink': 'linear-gradient(100deg, oklch(47% .09 300), oklch(50% .08 55))',
    'syntax-string': 'oklch(46% .11 150)',
    'syntax-number': 'oklch(50% .12 55)',
    'syntax-type': 'oklch(46% .11 230)',
    'syntax-function': 'oklch(43% .11 25)',
    'syntax-property': 'oklch(44% .1 85)',
    'series-1': '#00776b',
    'series-2': '#7128a5',
    'series-3': '#925900',
    'series-4': '#1a6cb3',
    /* Elevation: contact, resting, raised, floating, modal. Several faint layers, so light falls off the way it does on paper. */
    'shadow-control': `inset 0 1px 0 ${light(0.9)}, 0 1px 1px ${ink(0.035)}, 0 1px 3px -1px ${ink(0.07)}`,
    'shadow-control-hover': `inset 0 1px 0 ${light(0.9)}, 0 1px 2px ${ink(0.04)}, 0 3px 8px -3px ${ink(0.1)}`,
    'shadow-pressed': `inset 0 1px 2px ${ink(0.1)}`,
    'shadow-accent': `inset 0 1px 0 ${light(0.2)}, inset 0 -1px 0 ${shade(0.12)}, 0 1px 2px ${ink(0.14)}`,
    'shadow-accent-hover': `inset 0 1px 0 ${light(0.26)}, inset 0 -1px 0 ${shade(0.12)}, 0 4px 12px -4px ${ink(0.22)}`,
    'shadow-resting': `0 0 0 .5px ${ink(0.025)}, 0 1px 2px ${ink(0.035)}, 0 2px 8px -4px ${ink(0.04)}`,
    'shadow-raised': `0 0 0 1px ${ink(0.035)}, 0 1px 2px ${ink(0.035)}, 0 4px 10px -4px ${ink(0.06)}, 0 14px 28px -12px ${ink(0.1)}`,
    'shadow-floating': `inset 0 1px 0 ${light(0.7)}, 0 0 0 1px ${ink(0.06)}, 0 2px 4px -2px ${ink(0.05)}, 0 8px 16px -8px ${ink(0.08)}, 0 22px 44px -16px ${ink(0.135)}`,
    'shadow-modal': `inset 0 1px 0 ${light(0.7)}, 0 0 0 1px ${ink(0.06)}, 0 4px 8px -4px ${ink(0.07)}, 0 16px 32px -16px ${ink(0.12)}, 0 40px 88px -24px ${ink(0.18)}`,
  },
  dark: {
    background: neutral[950],
    surface: neutral[900],
    'surface-raised': neutral[850],
    'surface-muted': '#242427',
    'surface-sunken': neutral[925],
    'surface-inverse': '#f4f4f5',
    'surface-selected': '#303034',
    foreground: '#f4f4f5',
    'foreground-inverse': neutral[900],
    'text-secondary': '#bdbdc5',
    'text-muted': '#a7a7b0',
    border: light(0.105),
    'border-subtle': light(0.07),
    'border-strong': light(0.17),
    'control-track': '#35353a',
    'control-track-hover': '#404046',
    'control-border': '#76767e',
    'control-thumb': '#f7f7f8',
    'control-thumb-shadow': `0 0 0 .5px ${shade(0.28)}, 0 1px 2px ${shade(0.32)}, 0 2px 6px ${shade(0.18)}`,
    'edge-light': light(0.055),
    'edge-light-strong': light(0.24),
    ring: light(0.075),
    'ring-strong': light(0.13),
    highlight: light(0.055),
    'highlight-strong': light(0.09),
    'accent-soft-mix': '13%',
    'accent-soft-mix-hover': '19%',
    'tone-blue': 'oklch(76% .125 255)',
    'tone-teal': 'oklch(80% .105 182)',
    'tone-sky': 'oklch(80% .08 236)',
    'tone-orchid': 'oklch(77% .125 322)',
    'tone-violet': 'oklch(75% .105 290)',
    'tone-rose': 'oklch(73% .13 8)',
    'tone-amber': 'oklch(83% .1 78)',
    'v2-green': 'oklch(78% .14 152)',
    'v2-amber': 'oklch(83% .125 78)',
    'v2-red': 'oklch(73% .15 23)',
    'v2-tint': '11%',
    'v2-edge': '22%',
    scrim: shade(0.52),
    'glass-frosted-opacity': '89%',
    'glass-floating-opacity': '84%',
    'glass-saturation': '1.08',
    'arc-gradient-from': 'oklch(37% .035 300)',
    'arc-gradient-to': 'oklch(39% .032 60)',
    'arc-gradient-foreground': 'oklch(96% .004 300)',
    'arc-gradient-soft': 'linear-gradient(135deg, oklch(23.5% .01 300), oklch(24% .009 65))',
    'arc-gradient-line': 'linear-gradient(100deg, oklch(47% .042 300), oklch(51% .04 65))',
    'arc-gradient-ink': 'linear-gradient(100deg, oklch(82% .06 300), oklch(86% .055 70))',
    'syntax-string': 'oklch(77% .12 150)',
    'syntax-number': 'oklch(80% .11 75)',
    'syntax-type': 'oklch(79% .1 230)',
    'syntax-function': 'oklch(80% .11 25)',
    'syntax-property': 'oklch(79% .1 85)',
    'series-1': '#2fc9b4',
    'series-2': '#c46be0',
    'series-3': '#f08020',
    'series-4': '#55adff',
    'shadow-control': `inset 0 1px 0 ${light(0.05)}, 0 1px 2px ${shade(0.28)}`,
    'shadow-control-hover': `inset 0 1px 0 ${light(0.075)}, 0 1px 2px ${shade(0.28)}, 0 4px 10px -4px ${shade(0.4)}`,
    'shadow-pressed': `inset 0 1px 2px ${shade(0.36)}`,
    'shadow-accent': `inset 0 1px 0 ${light(0.26)}, inset 0 -1px 0 ${shade(0.18)}, 0 1px 2px ${shade(0.32)}`,
    'shadow-accent-hover': `inset 0 1px 0 ${light(0.32)}, inset 0 -1px 0 ${shade(0.18)}, 0 4px 14px -4px ${shade(0.48)}`,
    'shadow-resting': `inset 0 1px 0 ${light(0.03)}, 0 1px 2px ${shade(0.24)}, 0 2px 8px -4px ${shade(0.24)}`,
    'shadow-raised': `inset 0 1px 0 ${light(0.045)}, 0 0 0 1px ${light(0.03)}, 0 2px 4px -2px ${shade(0.3)}, 0 14px 28px -12px ${shade(0.46)}`,
    'shadow-floating': `inset 0 1px 0 ${light(0.065)}, 0 0 0 1px ${light(0.07)}, 0 4px 8px -4px ${shade(0.3)}, 0 12px 24px -12px ${shade(0.32)}, 0 28px 56px -20px ${shade(0.42)}`,
    'shadow-modal': `inset 0 1px 0 ${light(0.07)}, 0 0 0 1px ${light(0.075)}, 0 16px 32px -16px ${shade(0.5)}, 0 40px 88px -24px ${shade(0.54)}`,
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
  'material-scrim-filter': 'blur(var(--blur-backdrop)) saturate(.9)',
  'success-text': 'color-mix(in oklab, var(--success) 70%, var(--foreground))',
  'warning-text': 'color-mix(in oklab, var(--warning) 70%, var(--foreground))',
  'danger-text': 'color-mix(in oklab, var(--danger) 76%, var(--foreground))',
  /* Pair the material background with its filter on the same layer. */
  'material-frosted': 'color-mix(in oklab, var(--surface-raised) var(--glass-frosted-opacity), transparent)',
  'material-frosted-filter': 'blur(var(--blur-frosted)) saturate(var(--glass-saturation))',
  'material-floating': 'color-mix(in oklab, var(--surface-raised) var(--glass-floating-opacity), transparent)',
  'material-floating-filter': 'blur(var(--blur-floating)) saturate(var(--glass-saturation))',
  /* Frosted overlays: hairline edge and elevation. Pair with material-frosted or material-floating on the same layer. */
  'glass-border': 'color-mix(in oklab, var(--border-strong) 70%, transparent)',
  'glass-shadow-frosted': 'var(--shadow-floating)',
  'glass-shadow-floating': 'var(--shadow-modal)',
  /* Atmosphere for empty ground: a faint dot matrix and a soft fall of light. Both are meant to be noticed late. */
  'atmosphere-dot': 'color-mix(in oklab, var(--foreground) 8%, transparent)',
  'atmosphere-dots': 'radial-gradient(circle at center, var(--atmosphere-dot) 1px, transparent 1.5px) center / 20px 20px',
  'atmosphere-light': 'radial-gradient(120% 80% at 50% 0%, var(--surface), transparent 68%)',
} as const

/** Values derived from the active accent. Re-declared at every theme and accent scope so nested scopes recolour. */
export const accentDerived = {
  'control-on-subtle': 'color-mix(in oklab, var(--control-on) 10%, transparent)',
  'accent-wash': 'color-mix(in oklab, var(--accent) 6%, var(--surface))',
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
    light: { accent: 'oklch(45.5% .078 186)', strong: 'oklch(37.5% .066 187)', subtle: 'color-mix(in oklab, oklch(45.5% .078 186) 10%, transparent)', foreground: neutral[0], control: 'oklch(45.5% .078 186)', thumbOn: neutral[0], glyph: neutral[0] },
    dark: { accent: 'oklch(78% .092 180)', strong: 'oklch(87% .074 180)', subtle: 'color-mix(in oklab, oklch(78% .092 180) 16%, transparent)', foreground: 'oklch(19% .028 186)', control: 'oklch(78% .092 180)', thumbOn: 'oklch(19% .028 186)', glyph: 'oklch(19% .028 186)' },
  },
  blue: {
    light: { accent: 'oklch(52% .2 259)', strong: 'oklch(45% .18 259)', subtle: 'color-mix(in oklab, oklch(52% .2 259) 12%, transparent)', foreground: neutral[0], control: 'oklch(52% .2 259)', thumbOn: neutral[0], glyph: neutral[0] },
    dark: { accent: 'oklch(54% .19 258)', strong: 'oklch(78% .12 258)', subtle: 'color-mix(in oklab, oklch(54% .19 258) 22%, transparent)', foreground: neutral[0], control: 'oklch(54% .19 258)', thumbOn: neutral[0], glyph: neutral[0], link: 'oklch(73% .16 257)' },
  },
  neutral: {
    light: { accent: neutral[850], strong: neutral[900], subtle: ink(0.1), foreground: neutral[0], control: neutral[850], thumbOn: neutral[0], glyph: neutral[0] },
    dark: { accent: 'oklch(90% .004 250)', strong: neutral[25], subtle: light(0.13), foreground: neutral[925], control: 'oklch(93% .002 285)', thumbOn: neutral[900], glyph: neutral[900] },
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
  '2xs': '.125rem', xs: '.25rem', sm: '.375rem', md: '.5rem', lg: '.75rem', xl: '1rem', '2xl': '1.25rem', '3xl': '1.5rem', '4xl': '1.75rem',
  control: '.5rem', panel: '.875rem', surface: '1rem', pill: '9999px',
} as const
export const controlHeight = { xs: '1.75rem', sm: '2rem', md: '2.25rem', lg: '2.75rem', xl: '3rem' } as const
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
  display: 'var(--font-geist, var(--font-inter, "Inter Variable")), system-ui, sans-serif',
  body: 'var(--font-inter, "Inter Variable"), system-ui, sans-serif',
  mono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
  emoji: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"',
} as const
/** `semibold` is for page titles and display type only. Everything else is regular or medium. */
export const fontWeight = { regular: '400', medium: '500', semibold: '600' } as const
export const fontSize = {
  '3xs': '.625rem', '2xs': '.6875rem', xs: '.75rem', sm: '.8125rem', base: '.875rem', lg: '.9375rem', xl: '1.125rem',
  '2xl': '1.25rem', '3xl': '1.5rem', '4xl': '2rem', '5xl': '2.5rem',
} as const
export const tracking = { display: '-.036em', tight: '-.024em', snug: '-.014em', body: '-.008em', wide: '.05em', wider: '.08em' } as const
export const leading = { none: '1', display: '1.1', tight: '1.25', snug: '1.35', body: '1.45', relaxed: '1.6', loose: '1.75' } as const
/** Preserve the line metrics of the public v2 type classes independently of density. */
export const typeMetrics = {
  display: '1.125', title: '1.3', heading: '1.333', body: '1.46', label: '1.38', caption: '1.333', numeric: '1.43',
} as const
/** Fixed line boxes, for rows that must align to a pixel height instead of scaling with their font size. */
export const lineBox = { xs: '1rem', sm: '1.25rem', md: '1.5rem', lg: '1.75rem', xl: '2rem' } as const
/** Pure black and white, identical in every theme: masks, QR codes and edges drawn over media. */
export const staticColor = { white: neutral[0], black: neutral[1000] } as const
/** Stable local sample portraits, independent of the page theme like uploaded photos. */
export const portrait = {
  light: '46% 86%', mid: '38% 66%', shade: '32% 46%', rim: '28% 34%',
  reflected: '38% 78%', reflectionOpacity: 0.18, highlightOpacity: 0.22,
} as const
export const opacity = { wash: '.08', faint: '.16', soft: '.32', disabled: '.48', muted: '.64', strong: '.84', near: '.92' } as const
export const zIndex = { base: '0', raised: '1', sticky: '10', header: '20', dropdown: '40', overlay: '50', modal: '60', toast: '70', tooltip: '80', 'portal-select': '1000' } as const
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
  'button-pad-x': 'var(--space-3-5)',
  'button-gap': 'var(--space-2)',
  'field-height': 'var(--control-height-md)',
  'field-pad-x': 'var(--space-3)',
  'field-gap': 'var(--space-2)',
  'field-bg': 'var(--surface)',
  /* A field is a shallow well: the inverse of the raised buttons beside it. */
  'field-shadow': 'inset 0 1px 2px var(--highlight), 0 1px 0 var(--edge-light)',
  'field-border': 'var(--control-border)',
  'field-border-hover': 'color-mix(in oklab, var(--text-muted) 55%, var(--control-border))',
  'menu-pad': 'var(--space-1)',
  'menu-item-height': 'var(--control-height-sm)',
  'menu-item-pad-x': 'var(--space-3)',
  /* Concentric with the menu: outer radius minus the padding around the item. */
  'menu-item-radius': 'max(var(--radius-xs), calc(var(--radius-panel) - var(--menu-pad)))',
  'track-shadow': 'inset 0 0 0 var(--border-width) var(--border-subtle), inset 0 1px 2px var(--highlight)',
  'selection-shadow': '0 0 0 var(--border-width) var(--border-subtle), var(--shadow-control)',
  /* A tab trigger is 	ab-height minus the track padding, so it equals a button (control-height-md) at every density. */
  'tab-height': 'calc(var(--control-height-md) + var(--space-0-5))',
  'tab-pad-x': 'var(--space-3)',
  'indicator-radius': 'max(var(--radius-xs), calc(var(--radius-control) - var(--space-0-5)))',
  'nav-item-height': 'var(--control-height-sm)',
  'row-height': 'var(--table-row-height)',
  'table-row-height': '2.5rem',
  'table-head-height': '2.125rem',
  'table-cell-pad-x': 'var(--space-3)',
  'card-edge': 'var(--border)',
  'card-shadow': 'var(--shadow-resting)',
  'card-pad': 'clamp(var(--space-4), 4vw, var(--space-8))',
  'card-gap': 'var(--space-4)',
  'dialog-pad': 'clamp(var(--space-4), 4vw, var(--space-8))',
  'toolbar-height': 'var(--control-height-lg)',
  /* Chips and tags are softened rectangles. Full pills are kept for things that are round by nature. */
  'chip-radius': 'var(--radius-sm)',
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
    'control-height-xs': '1.5rem', 'control-height-sm': '1.75rem', 'control-height-md': '2rem', 'control-height-lg': '2.25rem', 'control-height-xl': '2.5rem',
    'radius-control': '.375rem', 'radius-panel': '.75rem', 'radius-surface': '1rem',
    'space-3': '.75rem', 'space-3-5': '.75rem', 'space-4': '.75rem', 'space-5': '1rem', 'space-6': '1rem', 'space-7': '1rem', 'space-8': '1.25rem', 'space-9': '1.5rem', 'space-10': '1.5rem', 'space-11': '1.75rem', 'space-12': '2rem', 'space-14': '2.5rem', 'space-16': '2.5rem', 'space-20': '3rem', 'space-24': '3.5rem',
    'table-row-height': '2rem', 'table-head-height': '1.875rem', 'chip-height': '1.25rem', 'switch-width': '1.75rem', 'switch-height': '1rem', 'slider-thumb': '.875rem',
  },
  default: {},
  comfortable: {
    'text-sm': '.875rem', 'text-base': '.9375rem', 'text-lg': '1.0625rem', 'text-xl': '1.25rem', 'text-2xl': '1.5rem', 'text-3xl': '1.875rem', 'text-4xl': '2.5rem', 'text-5xl': '3.25rem',
    'control-height-xs': '2rem', 'control-height-sm': '2.25rem', 'control-height-md': '2.75rem', 'control-height-lg': '3rem', 'control-height-xl': '3.5rem',
    'radius-control': '.625rem', 'radius-panel': '1rem', 'radius-surface': '1.25rem',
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
  /* Bounded radii: half of the tallest control is 22px, so single-line controls still read as pills while multi-line
     boxes that share the control radius keep corners instead of turning into ovals and clipping their content. */
  soft: { 'radius-control': '1.375rem', 'radius-panel': '1.5rem', 'radius-surface': '2rem', 'chip-radius': '.875rem' },
  editorial: { 'font-display': 'Georgia, "Times New Roman", serif', 'radius-control': '.375rem', 'radius-panel': '.5rem', 'radius-surface': '.75rem', 'tracking-display': '-.012em' },
}

/* ────────────────────────────────  MOTION  ──────────────────────────────── */

/** Seconds for Motion, emitted as ms for CSS. */
export const duration = { instant: 0.08, press: 0.1, fast: 0.15, exit: 0.14, standard: 0.2, considered: 0.28, spring: 0.24, overlay: 0.26, slow: 0.36, deliberate: 0.48, ambient: 1.6 } as const
/** Waits before something starts: hover intent, tooltips, and the gap between a surface and its contents. */
export const delay = { none: 0, follow: 0.04, intent: 0.12, tooltip: 0.35 } as const
/** How far things travel when they enter, in pixels. */
export const distance = { nudge: 2, sm: 4, md: 8, lg: 16, xl: 24 } as const
/** Scale endpoints. Nothing ever enters from scale 0. */
export const scale = { press: 0.978, 'press-wide': 0.985, 'press-icon': 0.955, 'press-firm': 0.97, enter: 0.98, exit: 0.985, drag: 1.03 } as const
/** Periods for looping CSS animations. Kept out of `duration` because reduced motion zeroes those, and a loop needs its own branch. */
export const loop = { spin: 0.7, pulse: 1.4, shimmer: 1.8, breathe: 2.4, drift: 40 } as const
export const easing = {
  enter: [0.16, 1, 0.3, 1],
  standard: [0.22, 1, 0.36, 1],
  exit: [0.4, 0, 1, 1],
  inOut: [0.65, 0, 0.35, 1],
  /** A surface growing into another: slow away and slow to arrive. */
  morph: [0.4, 0.1, 0.4, 1],
  /** Fast out, long soft landing, never past the target. */
  landing: [0.12, 0.8, 0.16, 1],
  /** Material-style curves: emphasized for large moves, decelerate for entrances, ccelerate for exits. */
  emphasized: [0.2, 0, 0, 1],
  decelerate: [0, 0, 0.2, 1],
  accelerate: [0.3, 0, 1, 1],
  /** Quick start, no overshoot: small state changes such as a toggle or a tab. */
  snap: [0.25, 1, 0.5, 1],
} as const
/** Motion values for items built on the first motion scale (`motionTokens`): slightly longer than `duration`. */
export const durationV1 = { instant: 0.1, fast: 0.15, exit: 0.14, standard: 0.22, considered: 0.36 } as const

/** Press depth and hover travel. Zeroed under reduced motion. */
export const interaction = { 'press-scale': 'var(--scale-press)', 'press-scale-icon': 'var(--scale-press-icon)', 'hover-lift': 'calc(-1 * var(--distance-nudge))' } as const

/** Critically damped CSS spring (no overshoot). */
export const easeSpringCss = 'linear(0, 0.0213, 0.0739, 0.1443, 0.2235, 0.305, 0.3849, 0.4606, 0.5305, 0.594, 0.6508, 0.7011, 0.7452, 0.7836, 0.8168, 0.8454, 0.8699, 0.8907, 0.9084, 0.9234, 0.9361, 0.9467, 0.9557, 0.9632, 0.9694, 0.9747, 0.979, 0.9826, 0.9857, 0.9882, 0.9902, 0.992, 0.9934, 0.9946, 0.9955, 0.9963, 1)'
/** A CSS spring that passes its target by about 4% and settles, for confirmations and toggles. */
export const easeBounceCss = 'linear(0, 0.0232, 0.083, 0.1664, 0.2632, 0.3654, 0.467, 0.5636, 0.6524, 0.7317, 0.8007, 0.8591, 0.9074, 0.9463, 0.9767, 0.9996, 1.0161, 1.0273, 1.0341, 1.0376, 1.0384, 1.0373, 1.0349, 1.0316, 1.0278, 1.0239, 1.02, 1.0163, 1.0129, 1.0099, 1.0074, 1.0052, 1.0033, 1.0019, 1.0008, 0.9999, 1)'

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
  playful: { type: 'spring', visualDuration: 0.38, bounce: 0.16 },
  /** Small, exact movements: thumbs, ticks and carets. */
  precise: { type: 'spring', stiffness: 700, damping: 52 },
  /** A surface that drifts into place and settles without a bounce. */
  soft: { type: 'spring', visualDuration: 0.34, bounce: 0 },
  /** The front edge of an elastic indicator: it arrives first. */
  lead: { type: 'spring', stiffness: 700, damping: 50 },
  /** The back edge of an elastic indicator: it catches up, so the pill stretches and settles. */
  trail: { type: 'spring', stiffness: 360, damping: 37 },
  /** A highlight following the pointer or the arrow keys between rows. */
  glide: { type: 'spring', stiffness: 960, damping: 62 },
} as const
/** Compatibility timings for first-generation Motion consumers. */
export const legacySpring = {
  ...spring,
  snappy: { ...spring.snappy, visualDuration: duration.standard },
  smooth: { ...spring.smooth, visualDuration: duration.considered },
  morph: { ...spring.morph, visualDuration: duration.considered },
} as const
/**
 * A tuned spring set, by feel. Prefer these for new work.
 * snappy: press and small toggles. smooth: surfaces and layout. gentle: large or slow moves. minimal: a hint of bounce for confirmation.
 */
export const springSet = {
  snappy: { type: 'spring', stiffness: 700, damping: 46 },
  smooth: { type: 'spring', stiffness: 420, damping: 40 },
  gentle: { type: 'spring', stiffness: 240, damping: 30 },
  minimal: { type: 'spring', stiffness: 520, damping: 30 },
} as const

/** Drag-to-dismiss: how far (px), what share of the sheet, or how fast (px/s) it must travel before it closes. */
export const gestureThreshold = { dismissDistance: 96, dismissVelocity: 520, dismissRatio: 0.35 } as const
/** Tooltip groups: the first tooltip waits open; moving to a neighbour within skip opens it at once. */
export const tooltipGroup = { open: 0.35, skip: 0.3, close: 0.1 } as const

export const stagger = { char: 0.016, word: 0.04, line: 0.08, item: 0.026 } as const
/** `enter` and `exit` are the signature focus pull. `frosted` and `floating` are the two glass depths. */
export const blur = { subtle: 2, glyph: 3, soft: 4, lens: 5, image: 12, cast: 22, text: 8, backdrop: 8, enter: 6, exit: 4, frosted: 16, floating: 24 } as const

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
  light: series(0.55, [{ offset: ' - 0.06', c: 0.145, turn: 118 }, { offset: ' + 0.14', c: 0.15, turn: 242 }, { offset: '', c: 0.15, turn: 68 }], '.45, x, .76'),
  dark: series(0.76, [{ offset: ' - 0.14', c: 0.155, turn: 128 }, { offset: ' + 0.02', c: 0.135, turn: 232 }, { offset: ' - 0.08', c: 0.135, turn: 74 }], '.485, x, .78'),
}
