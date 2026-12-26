// Where each vendored (free) item lives. Original items are authored directly in their folders.
const components = {
  actions: 'button action-swap action-button split-button button-group floating-button-group copy-button hold-to-confirm swipe-actions reactions icon-morph confirm-morph theme-switch theme-switch-split theme-switch-rise',
  inputs: 'input textarea select combobox checkbox switch multi-select number-field password-field search-field tag-input file-dropzone radio-group segmented-control calendar date-picker time-picker rating slider elastic-slider range-histogram-slider ruler-slider inline-edit expanding-search chip-group password-strength signature-pad date-range-picker color-picker morph-select scrub-input phone-input money-input shortcut-recorder mention-input rich-text-editor billing-toggle radio-cards toggle-group form-field input-group',
  disclosure: 'accordion tabs expandable-card resizable-panels scroll-area expandable-text',
  navigation: 'breadcrumb pagination',
  overlays: 'dropdown-menu context-menu user-menu drawer dialog popover tooltip bottom-sheet hover-card',
  feedback: 'alert toast progress skeleton toast-stack usage-meter onboarding-checklist stepper countdown cookie-consent announcement-bar empty-state',
  'data-display': 'avatar avatar-group badge card metric-card tree-view filter-toolbar sortable-data-table animated-counter code-block reorderable-list image-compare carousel card-stack timeline json-viewer tree-table chat-thread plan-matrix kbd status-dot',
  charts: 'sparkline gauge bar-chart activity-heatmap line-chart donut-chart streamgraph brush-chart ridgeline treemap waffle-chart slope-chart',
  typography: 'text-reveal in-view-title text-morph text-shimmer wave-text',
  special: 'slot-text',
}

const blocks = {
  authentication: 'signup-form otp-input login-centered',
  ecommerce: 'plan-comparison',
  navigation: 'command-palette page-header',
  settings: 'notification-center',
  onboarding: 'empty-states',
  marketing: 'logo-marquee site-footer faq-section contact-section comparison-table stats-band cta-section',
}

const invert = (groups) =>
  Object.fromEntries(Object.entries(groups).flatMap(([dir, names]) => names.split(' ').map((n) => [n, dir])))

const componentMap = invert(components)
const blockMap = invert(blocks)

const lookup = (map, kind) => (name) => {
  if (!map[name]) throw new Error(`No ${kind} folder for "${name}". Add it to scripts/categories.mjs.`)
  return map[name]
}

export const componentCategory = lookup(componentMap, 'component')
export const blockDomain = lookup(blockMap, 'block')
