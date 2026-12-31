// Turns tokens.ts into CSS. Written to tokens.css by scripts/build-tokens.mjs (npm run tokens).
import type * as Tokens from './tokens'

const vars = (record: Record<string, string | number>, prefix = '', indent = '  ') =>
  Object.entries(record).map(([k, v]) => `${indent}--${prefix}${k}: ${v};`).join('\n')

/** `t` is tokens.ts, `type` is the text styles string from design-system/typography. */
export function buildCss(t: typeof Tokens, type: string): string {
  const accentVars = (s: (typeof Tokens.accent)['blue']['light']) =>
    vars({
      accent: s.accent, 'accent-strong': s.strong, 'accent-subtle': s.subtle, 'accent-foreground': s.foreground,
      'control-on': s.control, 'control-fill': s.control, 'control-thumb-on': s.thumbOn, 'control-glyph': s.glyph,
      'link-accent': s.link ?? s.accent,
    })

  const seriesVars = (colors: string[]) => vars(Object.fromEntries(colors.map((c, i) => [`series-${i + 1}`, c])))
  const ms = (record: Record<string, number>) => Object.fromEntries(Object.entries(record).map(([k, v]) => [k, `${Math.round(v * 1000)}ms`]))
  const durations = ms(t.duration)
  const delays = ms(t.delay)
  const curve = (c: readonly number[]) => `cubic-bezier(${c.join(', ')})`
  const zero = (record: Record<string, string>) => Object.fromEntries(Object.keys(record).map((k) => [k, '0ms']))
  const motionOff = [
    '  --scale-press: 1;', '  --scale-press-wide: 1;', '  --scale-press-icon: 1;', '  --scale-press-firm: 1;', '  --hover-lift: 0px;',
    vars(zero(durations), 'duration-'), vars(zero(delays), 'delay-'),
    '  --blur-enter: 0px;', '  --blur-exit: 0px;',
  ].join('\n')

  /* Density: every block declares every key any density overrides, so a nested scope can return to `default`. */
  const base: Record<string, string> = {
    ...Object.fromEntries(Object.entries(t.space).map(([k, v]) => [`space-${k}`, v])),
    ...Object.fromEntries(Object.entries(t.radius).map(([k, v]) => [`radius-${k}`, v])),
    ...Object.fromEntries(Object.entries(t.controlHeight).map(([k, v]) => [`control-height-${k}`, v])),
    ...Object.fromEntries(Object.entries(t.fontSize).map(([k, v]) => [`text-${k}`, v])),
    ...t.component,
  }
  const densityKeys = [...new Set(Object.values(t.density).flatMap((o) => Object.keys(o)))]
  const densityBlocks = Object.entries(t.density).map(([name, over]) =>
    `:root[data-density="${name}"], [data-density="${name}"] {\n${vars(Object.fromEntries(densityKeys.map((k) => [k, over[k] ?? base[k]])))}\n}`)
  // Match the specificity of the density blocks on <html> as well as on nested panels.
  const touchBlocks = Object.entries(t.density).map(([name, over]) => {
    const selector = `[data-density="${name}"]`
    const root = name === t.defaultDensity ? ':root, ' : ''
    return `  ${root}:root${selector}, ${selector} {
    --control-height-md: max(var(--touch-target), ${over['control-height-md'] ?? t.controlHeight.md});
    --control-height-lg: max(var(--touch-target), ${over['control-height-lg'] ?? t.controlHeight.lg});
    --control-height-xl: max(var(--touch-target), ${over['control-height-xl'] ?? t.controlHeight.xl});
  }`
  })
  /* Component tokens that are pure references re-resolve at every scope; the ones density sets live in the density blocks. */
  const scoped = Object.fromEntries(Object.entries(t.component).filter(([k]) => !densityKeys.includes(k)))
  const sized = Object.fromEntries(Object.entries(t.component).filter(([k]) => densityKeys.includes(k)))

  const transitions = {
    'transition-popover': 'opacity var(--duration-instant) linear, transform var(--duration-overlay) var(--ease-enter), filter var(--duration-standard) var(--ease-enter)',
    'transition-popover-exit': ['opacity', 'transform', 'filter'].map((p) => `${p} var(--duration-exit) var(--ease-standard)`).join(', '),
    'transition-field': 'border-color var(--duration-fast) var(--ease-standard), background-size var(--duration-considered) var(--ease-enter), background-color var(--duration-fast) var(--ease-standard)',
    'transition-colors': ['color', 'background-color', 'border-color', 'opacity', 'fill', 'stroke'].map((p) => `${p} var(--duration-fast) var(--ease-standard)`).join(', '),
    'transition-control': [...['color', 'background-color', 'border-color', 'opacity'].map((p) => `${p} var(--duration-fast) var(--ease-standard)`), 'box-shadow var(--duration-standard) var(--ease-standard)'].join(', '),
    'transition-surface': ['border-color', 'background-color', 'box-shadow', 'translate'].map((p) => `${p} var(--duration-standard) var(--ease-enter)`).join(', '),
    'transition-transform': 'transform var(--duration-standard) var(--ease-enter), scale var(--duration-fast) var(--ease-standard), translate var(--duration-standard) var(--ease-enter), rotate var(--duration-standard) var(--ease-enter)',
  }

  const textFields = 'input:not([type="button"], [type="checkbox"], [type="color"], [type="file"], [type="image"], [type="radio"], [type="range"], [type="reset"], [type="submit"]), textarea, [contenteditable]:not([contenteditable="false"]), [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], [tabindex="-1"]'
  const scopes = ':where(:root, [data-theme], [data-accent], [data-density], [data-brand])'

  const accentBlocks = Object.entries(t.accent).map(([name, set]) => {
    const isDefault = name === t.defaultAccent
    // A section with its own theme takes the accent of its nearest accent scope, shaded for that theme.
    const themed = (theme: string) =>
      `[data-accent="${name}"] [data-theme="${theme}"]:not([data-accent])${isDefault ? `, [data-theme="${theme}"]:not([data-accent], [data-accent] *)` : ''}`
    const light = `${isDefault ? `:root:where(:not([data-accent]), [data-accent="${name}"]), [data-accent="${name}"]` : `:root[data-accent="${name}"], [data-accent="${name}"]`}, ${themed('light')}`
    const nested = `[data-theme="dark"][data-accent="${name}"], [data-theme="dark"] [data-accent="${name}"], ${themed('dark')}`
    const dark = isDefault ? `:root[data-theme="dark"]:where(:not([data-accent]), [data-accent="${name}"]), ${nested}` : `:root[data-theme="dark"][data-accent="${name}"], ${nested}`
    return `${light} {\n${accentVars(set.light)}\n}\n${dark} {\n${accentVars(set.dark)}\n}`
  })
  const brandBlocks = Object.entries(t.brands)
    .filter(([, v]) => Object.keys(v).length)
    .map(([name, v]) => `:root[data-brand="${name}"], [data-brand="${name}"] {\n${vars(v)}\n}`)

  /* Glass is an enhancement: without backdrop filtering, or when transparency is turned down, the surface is solid. */
  const solid = vars({ 'material-scrim-filter': 'none', 'material-frosted': 'var(--surface-raised)', 'material-floating': 'var(--surface-raised)', 'material-frosted-filter': 'none', 'material-floating-filter': 'none' })

  return `/* GENERATED by build-css.ts from tokens.ts. Do not edit. */
:root {
  color-scheme: light;
/* primitives */
${vars(t.neutral, 'neutral-')}
${vars(t.staticColor, 'static-')}
/* scales */
  --unit: ${t.unit};
${vars(t.space, 'space-')}
${vars(t.radius, 'radius-')}
${vars(t.controlHeight, 'control-height-')}
${vars(t.size)}
${vars(t.borderWidth)}
${vars(t.fontFamily, 'font-')}
${vars(t.fontWeight, 'weight-')}
${vars(t.fontSize, 'text-')}
  --text-field-floor: 0px;
${vars(t.typeMetrics, 'v2-leading-')}
${vars(t.tracking, 'tracking-')}
${vars(t.leading, 'leading-')}
${vars(t.lineBox, 'line-')}
${vars(ms(t.loop), 'loop-')}
${vars(t.opacity, 'opacity-')}
${vars(t.zIndex, 'z-')}
${vars(t.interaction)}
${vars(t.accessibility)}
/* motion */
${vars(Object.fromEntries(Object.entries(t.easing).map(([k, v]) => [k === 'inOut' ? 'in-out' : k, curve(v)])), 'ease-')}
  --ease-spring: ${t.easeSpringCss};
  --ease-bounce: ${t.easeBounceCss};
${vars(durations, 'duration-')}
${vars(delays, 'delay-')}
${vars(Object.fromEntries(Object.entries(t.distance).map(([k, v]) => [k, `${v}px`])), 'distance-')}
${vars(Object.fromEntries(Object.entries(t.blur).map(([k, v]) => [k, `${v}px`])), 'blur-')}
${vars(t.scale, 'scale-')}
/* component sizes that density changes */
${vars(sized)}
}
/* semantic: light */
:root, [data-theme="light"] {
  color-scheme: light;
${vars(t.color.light)}
}
/* semantic: dark */
:root[data-theme="dark"], [data-theme="dark"] {
  color-scheme: dark;
${vars(t.color.dark)}
}
${accentBlocks.join('\n')}
/* semantic aliases, component tokens and motion shorthands, resolved at every scope */
${scopes} {
${vars(t.aliases)}
${vars(t.accentDerived)}
${vars(t.frame)}
${vars(scoped)}
${vars(transitions)}
}
@supports (color: oklch(from red l c h)) {
  :root, [data-theme="light"], [data-accent] {
${seriesVars(t.seriesFromAccent.light)}
  }
  :root[data-theme="dark"], [data-theme="dark"], [data-theme="dark"] [data-accent] {
${seriesVars(t.seriesFromAccent.dark)}
  }
}
@supports not ((color: color-mix(in oklab, white, transparent)) and ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))) {
  ${scopes} {
${solid}
  }
}
@media (prefers-reduced-transparency: reduce) {
  ${scopes} {
${solid}
  }
}
${densityBlocks.join('\n')}
${brandBlocks.join('\n')}
@media (max-width: 640px) {
  :root { --text-field-floor: var(--touch-field-size); }
}
/* Keep comfortable controls roomy and enforce a minimum on touch screens. */
@media (pointer: coarse) {
${touchBlocks.join('\n')}
  ${scopes} {
    --menu-item-height: var(--touch-target);
    --tab-height: var(--touch-target);
    --nav-item-height: var(--touch-target);
  }
}
/* The provider marks the root while a change of appearance or accent crossfades. */
:root[data-theme-fade]::view-transition-old(root), :root[data-theme-fade]::view-transition-new(root) { animation-duration: var(--duration-slow); animation-timing-function: var(--ease-in-out); }
:where(::selection) { background: color-mix(in oklab, var(--accent) 24%, transparent); }
:focus:not(:focus-visible),
:is(${textFields}):focus { outline: none !important; }
:focus-visible:not(${textFields}) {
  outline: var(--focus-outline-width) solid var(--focus-outline, color-mix(in oklab, var(--accent-strong) 72%, transparent)) !important;
  outline-offset: var(--focus-outline-offset) !important;
}
/* Low specificity keeps overlay scroll areas and hidden snap rails in control. */
@media (forced-colors: none) {
  :where(*) {
    scrollbar-width: thin;
    transition: scrollbar-color var(--duration-fast) var(--ease-standard);
    scrollbar-color: var(--border-strong) transparent;
  }
  :where(*:hover, *:focus-within) { scrollbar-color: var(--text-muted) transparent; }
}
@media (prefers-reduced-motion: reduce) {
  :root {
${motionOff}
  }
}
:root[data-motion="reduced"] {
${motionOff}
}
:root[data-motion="reduced"] *, :root[data-motion="reduced"] *::before, :root[data-motion="reduced"] *::after {
  animation-duration: 0ms !important;
  animation-iteration-count: 1 !important;
  transition-duration: 0ms !important;
  scroll-behavior: auto !important;
}
${type}
`
}
