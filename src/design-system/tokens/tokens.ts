/**
 * THE source of truth for every design value in the ecosystem.
 * `npm run tokens` turns this file into tokens.css; motion presets import it directly.
 * Never edit tokens.css by hand and never repeat these values elsewhere.
 * Semantic naming follows Arc (MIT, https://uiarc.dev) so vendored and original items share one system.
 */

export const neutral = {
  0: 'oklch(100% 0 0)', 1: 'oklch(99% 0 0)', 2: 'oklch(97.8% 0 0)', 3: 'oklch(95.8% 0 0)', 4: 'oklch(91.5% 0 0)',
  5: 'oklch(84% 0 0)', 6: 'oklch(72% 0 0)', 7: 'oklch(59% 0 0)', 8: 'oklch(46% 0 0)', 9: 'oklch(34% 0 0)',
  10: 'oklch(23% 0 0)', 11: 'oklch(15% 0 0)',
} as const

export const color = {
  light: {
    background: 'oklch(99.2% 0 0)',
    surface: 'oklch(100% 0 0)',
    'surface-raised': 'oklch(100% 0 0)',
    'surface-muted': 'oklch(97.2% 0 0)',
    foreground: 'oklch(20.5% 0 0)',
    'text-secondary': 'oklch(44% 0 0)',
    'text-muted': 'oklch(52% 0 0)',
    border: 'oklch(94.4% 0 0)',
    'border-subtle': 'oklch(96.8% 0 0)',
    'border-strong': 'oklch(88.5% 0 0)',
    'control-track': 'oklch(91% 0 0)',
    'control-track-hover': 'oklch(88% 0 0)',
    'control-thumb': 'oklch(100% 0 0)',
    'control-thumb-shadow': '0 0 0 .5px oklch(0% 0 0 / .07), 0 1px 2px oklch(0% 0 0 / .14), 0 2px 6px oklch(0% 0 0 / .06)',
    'link-accent': 'oklch(54% .2 259)',
    'accent-soft': 'color-mix(in oklab, var(--link-accent) 8%, var(--surface))',
    'accent-soft-hover': 'color-mix(in oklab, var(--link-accent) 13%, var(--surface))',
    'accent-soft-lit': 'linear-gradient(180deg, color-mix(in oklab, var(--link-accent) 5%, var(--surface)), color-mix(in oklab, var(--link-accent) 10%, var(--surface)))',
    'accent-soft-ring': 'inset 0 1px 0 rgb(255 255 255 / .7), inset 0 0 0 1px color-mix(in oklab, var(--link-accent) 14%, transparent), 0 1px 1px color-mix(in oklab, var(--link-accent) 10%, transparent)',
    'tone-teal': 'oklch(50% .095 182)',
    'tone-sky': 'oklch(51% .11 240)',
    'tone-orchid': 'oklch(52% .17 322)',
    'tone-violet': 'oklch(51% .16 290)',
    'tone-rose': 'oklch(53% .18 10)',
    'tone-amber': 'oklch(55% .12 68)',
    'v2-green': 'oklch(52% .165 150)',
    'v2-amber': 'oklch(51% .13 65)',
    'v2-red': 'oklch(54% .21 25)',
    'v2-tint': '7%',
    'v2-edge': '18%',
    scrim: 'oklch(12% 0 0 / .22)',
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
    'series-1': '#1a6cb3',
    'series-2': '#7128a5',
    'series-3': '#925900',
    'series-4': '#007f6b',
    'shadow-resting': '0 1px 2px oklch(0% 0 0 / .04)',
    'shadow-raised': '0 8px 24px -8px oklch(0% 0 0 / .1), 0 1px 3px oklch(0% 0 0 / .035)',
    'shadow-floating': '0 16px 36px -10px oklch(0% 0 0 / .16), 0 2px 6px -2px oklch(0% 0 0 / .05)',
  },
  dark: {
    background: 'oklch(16.5% .002 286)',
    surface: 'oklch(19.5% .002 286)',
    'surface-raised': 'oklch(21.5% .002 286)',
    'surface-muted': 'oklch(23.5% .002 286)',
    foreground: 'oklch(94% 0 0)',
    'text-secondary': 'oklch(77% 0 0)',
    'text-muted': 'oklch(67% 0 0)',
    border: 'oklch(26.5% .002 286)',
    'border-subtle': 'oklch(23% .002 286)',
    'border-strong': 'oklch(33% .002 286)',
    'control-track': 'oklch(31% 0 0)',
    'control-track-hover': 'oklch(35% 0 0)',
    'control-thumb': 'oklch(97% 0 0)',
    'control-thumb-shadow': '0 0 0 .5px oklch(0% 0 0 / .3), 0 1px 2px oklch(0% 0 0 / .35), 0 2px 6px oklch(0% 0 0 / .2)',
    'link-accent': 'oklch(72% .17 257)',
    'accent-soft': 'color-mix(in oklab, var(--link-accent) 14%, var(--surface))',
    'accent-soft-hover': 'color-mix(in oklab, var(--link-accent) 20%, var(--surface))',
    'accent-soft-lit': 'linear-gradient(180deg, color-mix(in oklab, var(--link-accent) 16%, var(--surface)), color-mix(in oklab, var(--link-accent) 11%, var(--surface)))',
    'accent-soft-ring': 'inset 0 1px 0 rgb(255 255 255 / .06), inset 0 0 0 1px color-mix(in oklab, var(--link-accent) 18%, transparent), 0 1px 1px rgb(0 0 0 / .4)',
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
    scrim: 'oklch(0% 0 0 / .5)',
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
    'series-1': '#55adff',
    'series-2': '#c46be0',
    'series-3': '#f08020',
    'series-4': '#00b86c',
    'shadow-resting': '0 1px 2px oklch(0% 0 0 / .24)',
    'shadow-raised': '0 10px 28px -8px oklch(0% 0 0 / .45)',
    'shadow-floating': '0 18px 44px -10px oklch(0% 0 0 / .6), 0 0 0 1px oklch(100% 0 0 / .04)',
  },
} as const

/** Aliases resolved per theme, emitted once. */
export const aliases = {
  'tone-green': 'var(--v2-green)',
  success: 'var(--v2-green)',
  warning: 'var(--v2-amber)',
  danger: 'var(--v2-red)',
  info: 'var(--v2-blue)',
  'v2-blue': 'var(--link-accent)',
  'v2-neutral': 'var(--text-secondary)',
  'focus-ring': 'transparent',
  'copy-done': 'var(--foreground)',
  'arc-gradient': 'linear-gradient(100deg, var(--arc-gradient-from), var(--arc-gradient-to))',
  'control-on-subtle': 'color-mix(in oklab, var(--control-on) 10%, transparent)',
} as const

type AccentSet = {
  accent: string; strong: string; subtle: string; foreground: string
  control: string; thumbOn: string; glyph: string
}
export type AccentName = 'blue' | 'neutral' | 'violet' | 'green' | 'amber' | 'orange' | 'coral' | 'rose'

export const accent: Record<AccentName, { light: AccentSet; dark: AccentSet }> = {
  blue: {
    light: { accent: 'var(--link-accent)', strong: 'color-mix(in oklab, var(--link-accent) 86%, black)', subtle: 'color-mix(in oklab, var(--link-accent) 12%, transparent)', foreground: 'oklch(100% 0 0)', control: 'var(--link-accent)', thumbOn: 'oklch(100% 0 0)', glyph: 'oklch(100% 0 0)' },
    dark: { accent: 'oklch(54% .19 258)', strong: 'oklch(78% .12 258)', subtle: 'color-mix(in oklab, oklch(54% .19 258) 22%, transparent)', foreground: 'oklch(100% 0 0)', control: 'oklch(54% .19 258)', thumbOn: 'oklch(100% 0 0)', glyph: 'oklch(100% 0 0)' },
  },
  neutral: {
    light: { accent: 'oklch(33% 0 0)', strong: 'oklch(24% 0 0)', subtle: 'oklch(33% 0 0 / .1)', foreground: 'oklch(100% 0 0)', control: 'oklch(23% 0 0)', thumbOn: 'oklch(100% 0 0)', glyph: 'oklch(100% 0 0)' },
    dark: { accent: 'oklch(80% 0 0)', strong: 'oklch(91% 0 0)', subtle: 'oklch(80% 0 0 / .13)', foreground: 'oklch(16.5% 0 0)', control: 'oklch(93% 0 0)', thumbOn: 'oklch(19% 0 0)', glyph: 'oklch(19% 0 0)' },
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

export const space = {
  px: '1px', '0-5': '.125rem', 1: '.25rem', '1-5': '.375rem', 2: '.5rem', '2-5': '.625rem', 3: '.75rem', '3-5': '.875rem',
  4: '1rem', 5: '1.125rem', 6: '1.25rem', 7: '1.375rem', 8: '1.5rem', 9: '1.75rem', 10: '2rem', 11: '2.25rem',
  12: '2.5rem', 14: '2.75rem', 16: '3rem', 20: '3.5rem', 24: '4rem',
} as const
/**
 * `control`, `panel`, `surface` and `pill` are the semantic radii that brand themes override. The t-shirt steps are fixed
 * radii for details nested inside them, so a rounded brand does not turn every chip and swatch into a circle.
 */
export const radius = {
  '2xs': '.125rem', xs: '.25rem', sm: '.375rem', md: '.5rem', lg: '.625rem', xl: '.75rem', '2xl': '.875rem', '3xl': '1rem', '4xl': '1.25rem',
  control: '.875rem', panel: '1.25rem', surface: '1.5rem', pill: '9999px',
} as const
export const controlHeight = { xs: '1.75rem', sm: '2rem', md: '2.375rem', lg: '2.625rem' } as const
export const size = {
  'icon-sm': '.875rem', 'icon-md': '1rem', 'icon-lg': '1.25rem', 'icon-xl': '1.5rem',
  'touch-target': '2.75rem',
  'width-popover': '18rem', 'width-panel': '24rem', 'width-dialog': '32rem', 'width-prose': '42rem',
  'width-page': '76rem', 'width-sidebar': '15rem', 'width-rail': '3.5rem',
  'height-chart': '15rem', 'height-screen': '40rem',
} as const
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
export const tracking = { display: '-.03em', tight: '-.02em', snug: '-.01em', body: '-.005em', wide: '.05em', wider: '.08em' } as const
export const leading = { none: '1', display: '1.1', tight: '1.25', snug: '1.35', body: '1.45', relaxed: '1.6', loose: '1.75' } as const
/** Fixed line boxes, for rows that must align to a pixel height instead of scaling with their font size. */
export const lineBox = { xs: '1rem', sm: '1.25rem', md: '1.5rem', lg: '1.75rem', xl: '2rem' } as const
/** Pure black and white, identical in every theme: masks, QR codes and edges drawn over media. */
export const staticColor = { white: 'oklch(100% 0 0)', black: 'oklch(0% 0 0)' } as const
export const opacity = { disabled: '.5', muted: '.64', faint: '.16', wash: '.08' } as const
export const zIndex = { base: '0', raised: '1', sticky: '10', header: '20', dropdown: '40', overlay: '50', modal: '60', toast: '70', tooltip: '80' } as const
export const breakpoint = { xs: 320, sm: 375, md: 768, lg: 1024, xl: 1440 } as const
export const interaction = { 'press-scale': '.97', 'press-scale-icon': '.97', 'hover-lift': '-2px', 'border-width': '1px' } as const
export const accessibility = { 'focus-outline-width': '2px', 'focus-outline-offset': '2px', 'min-target': '2.75rem', 'min-contrast-text': '4.5' } as const

/** Seconds for Motion, emitted as ms for CSS. */
export const duration = { instant: 0.08, fast: 0.14, exit: 0.12, standard: 0.18, considered: 0.28, spring: 0.24, slow: 0.36, deliberate: 0.48, ambient: 1.6 } as const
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
/**
 * Motion values for items built on the first motion scale (`motionTokens`): slightly longer than the `duration`
 * scale above, which drives CSS and `motionTokensV2`. Both mirror the two scales Arc components are tuned against.
 */
export const durationV1 = { instant: 0.1, fast: 0.15, exit: 0.14, standard: 0.2, considered: 0.36 } as const

/**
 * Chart series palette. Series 1 is the accent; series 2 to 4 rotate its hue at lightness steps around it, so charts follow
 * every accent. A neutral accent falls back to blue. The hex values in `color` serve browsers without relative colour.
 */
const chroma = 'sign(max(c - .02, 0))'
const hue = (turn: number) => `calc(h * ${chroma} + 250 * (1 - ${chroma}) + ${turn})`
const series = (base: number, steps: { offset: string; c: number; turn: number }[], range: string) => [
  `oklch(from var(--accent) calc(l * ${chroma} + ${base} * (1 - ${chroma})) calc(c * ${chroma} + .15 * (1 - ${chroma})) calc(h * ${chroma} + 250 * (1 - ${chroma})))`,
  ...steps.map((s) => `oklch(from var(--accent) clamp(${range.replace('x', `l * ${chroma} + ${base} * (1 - ${chroma})${s.offset}`)}) ${s.c} ${hue(s.turn)})`),
]
export const seriesFromAccent = {
  light: series(0.58, [{ offset: ' - 0.25', c: 0.19, turn: 57 }, { offset: ' + 0.14', c: 0.18, turn: 184 }, { offset: '', c: 0.21, turn: 292 }], '.45, x, .76'),
  dark: series(0.73, [{ offset: ' - 0.19', c: 0.21, turn: 66 }, { offset: ' + 0.02', c: 0.21, turn: 175 }, { offset: ' - 0.1', c: 0.18, turn: 270 }], '.485, x, .665'),
}

/** Critically damped CSS spring (no overshoot). */
export const easeSpringCss = 'linear(0, 0.0213, 0.0739, 0.1443, 0.2235, 0.305, 0.3849, 0.4606, 0.5305, 0.594, 0.6508, 0.7011, 0.7452, 0.7836, 0.8168, 0.8454, 0.8699, 0.8907, 0.9084, 0.9234, 0.9361, 0.9467, 0.9557, 0.9632, 0.9694, 0.9747, 0.979, 0.9826, 0.9857, 0.9882, 0.9902, 0.992, 0.9934, 0.9946, 0.9955, 0.9963, 1)'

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
} as const
export const stagger = { char: 0.016, word: 0.04, line: 0.08, item: 0.035 } as const
export const blur = { subtle: 2, soft: 4, text: 8 } as const

export type Density = 'compact' | 'comfortable' | 'spacious'
/** `compact` is the base scale above. Other densities override only what changes. */
export const density: Record<Density, Record<string, string>> = {
  compact: {},
  comfortable: {
    'text-sm': '.875rem', 'text-base': '1rem', 'text-lg': '1.0625rem', 'text-xl': '1.25rem', 'text-2xl': '1.5rem', 'text-3xl': '1.875rem', 'text-4xl': '2.5rem', 'text-5xl': '3.25rem',
    'control-height-xs': '2rem', 'control-height-sm': '2.25rem', 'control-height-md': '2.625rem', 'control-height-lg': '3rem',
    'radius-control': '1rem', 'radius-panel': '1.375rem', 'radius-surface': '1.75rem',
    'space-3-5': '1rem', 'space-4': '1.125rem', 'space-5': '1.25rem', 'space-6': '1.5rem', 'space-7': '1.625rem', 'space-8': '1.75rem', 'space-9': '2rem', 'space-10': '2.25rem', 'space-11': '2.5rem', 'space-12': '2.75rem', 'space-14': '2.875rem',
  },
  spacious: {
    'text-sm': '.875rem', 'text-base': '1rem', 'text-lg': '1.125rem', 'text-xl': '1.375rem', 'text-2xl': '1.75rem', 'text-3xl': '2.25rem', 'text-4xl': '3.25rem', 'text-5xl': '4.5rem',
    'control-height-xs': '2.25rem', 'control-height-sm': '2.5rem', 'control-height-md': '3rem', 'control-height-lg': '3.375rem',
    'radius-control': '1.125rem', 'radius-panel': '1.625rem', 'radius-surface': '2.125rem',
    'space-3': '1rem', 'space-3-5': '1.125rem', 'space-4': '1.25rem', 'space-5': '1.5rem', 'space-6': '1.75rem', 'space-7': '1.875rem', 'space-8': '2rem', 'space-9': '2.25rem', 'space-10': '2.5rem', 'space-11': '2.75rem', 'space-12': '3rem', 'space-14': '3.5rem', 'space-16': '4rem', 'space-20': '4.5rem', 'space-24': '5rem',
  },
}

/**
 * The house style of the original items (blocks and the components that are not vendored from Arc).
 * Their roots carry `data-house`: a squared, hairline framed look with its own pine accent. The accent applies only while
 * the app keeps the default one, so choosing any other accent still recolours everything.
 */
export const house = {
  frame: { 'frame-radius': 'var(--radius-control)', 'frame-border': 'var(--border-width) solid var(--border-strong)', 'frame-head': 'var(--surface-muted)' },
  accent: {
    light: { accent: 'oklch(46% .09 185)', strong: 'oklch(38% .08 185)', subtle: 'color-mix(in oklab, oklch(46% .09 185) 12%, transparent)', foreground: 'oklch(100% 0 0)', control: 'oklch(46% .09 185)', thumbOn: 'oklch(100% 0 0)', glyph: 'oklch(100% 0 0)' },
    dark: { accent: 'oklch(76% .11 180)', strong: 'oklch(85% .09 180)', subtle: 'color-mix(in oklab, oklch(76% .11 180) 20%, transparent)', foreground: 'oklch(17% .03 185)', control: 'oklch(76% .11 180)', thumbOn: 'oklch(17% .03 185)', glyph: 'oklch(17% .03 185)' },
  },
} as const

/** Brand themes: override any token by name. Add a brand here and every component follows. */
export const brands: Record<string, Record<string, string>> = {
  default: {},
  sharp: { 'radius-control': '.25rem', 'radius-panel': '.375rem', 'radius-surface': '.5rem' },
  soft: { 'radius-control': '9999px', 'radius-panel': '1.75rem', 'radius-surface': '2.25rem' },
  editorial: { 'font-display': 'Georgia, "Times New Roman", serif', 'radius-control': '.5rem', 'radius-panel': '.75rem', 'radius-surface': '1rem', 'tracking-display': '-.01em' },
}
