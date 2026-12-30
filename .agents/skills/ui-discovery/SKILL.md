---
name: ui-discovery
description: Find the right component, chart, block or template in the @ui-system registry before writing UI. Includes a choose-by-job guide that maps a need to item ids. Loaded by ui-system.
---

# Discovery

- Search: `npx github:d4rkNinja/arcui-alpha list <words>`, or read `<registry>/index.json` (name, kind, category, description). Inside this repository also `src/registry/inventory.json`.
- Read the item's source (installed file or `<registry>/<name>.json`) before using it. Use only the props it declares.
- Search by job, not by widget name: "confirm a destructive action" finds `inline-confirm`, `hold-to-confirm`, `confirm-morph`, `drag-confirm`.
- Choose blocks over hand composition when the flow matches (auth, billing, security, team, onboarding, AI).
- If two items fit, pick the one with fewer dependencies.
- Start with the guide below. Then search for anything it does not cover.
- Before installing, confirm the fit: search `ui-catalog-components` or `ui-catalog-blocks` for the item id. Each entry says when to use the item and what to pick instead. Trust it over the short registry description.
- Then read `references/<id>.md` in that catalogue folder: example, variants, props, composition, tokens, density, motion, accessibility and anti-patterns, generated from the source.
- Check reuse after writing: `ui-verify-reuse` lists hand-rolled parts and the item that replaces each one.

# Choose by job

Each line reads "need -> item ids". The first id is the default pick. Descriptions of simulated items (AI replies, payments, DNS checks, syncs) refer to sample data. Connect your own callbacks before shipping.

## Actions system

Use this when one list of actions has to appear in more than one place (a toolbar, a menu, keyboard shortcuts) and should share pending, done, error, confirm and undo state.

- `action-system`: the `Action` type and the `useActions` hook, plus `ActionStatusLine`, `ActionConfirm`, `ActionStateIcon`, `ShortcutKeys`. The item itself is also a demo surface with buttons.
- `action-toolbar`: a row of actions that moves what does not fit into a More menu and moves focus with arrow keys.
- `action-menu`: a dropdown built from the same list, with groups, shortcut keys and inline confirm.
- `shortcut-sheet`: a searchable dialog of every action that has a shortcut. The `?` key opens it.
- `undo-history`: a labelled undo and redo stack (`useHistory`) with a timeline (`UndoHistory`). For document state, not for single actions.
- `unsaved-bar`: a bar with Discard and Save that rises while a form is dirty. Mod+S saves while it is open.

An `Action` has `id`, `label`, optional `description`, `icon`, `shortcut` (such as `'mod+s'`), `group`, `tone` (`'default' | 'danger'`), `disabled`, `confirm` (a question asked inline before it runs), `run` (may be async; a rejection shows the error state) and `undo` (puts an Undo button in the status line).

```tsx
import { useActions, type Action } from './components/ui-system/components/actions/action-system/action-system'
import { ActionToolbar } from './components/ui-system/components/actions/action-toolbar/action-toolbar'
import { ActionMenu } from './components/ui-system/components/actions/action-menu/action-menu'
import { ShortcutSheet } from './components/ui-system/components/actions/shortcut-sheet/shortcut-sheet'
import { UnsavedBar } from './components/ui-system/components/feedback/unsaved-bar/unsaved-bar'

const actions: Action[] = [
  { id: 'save', label: 'Save', shortcut: 'mod+s', group: 'File', run: save },
  { id: 'archive', label: 'Archive', shortcut: 'e', group: 'Manage', run: archive, undo: restore },
  { id: 'delete', label: 'Delete', shortcut: 'mod+backspace', group: 'Danger zone', tone: 'danger', confirm: 'Delete this document?', run: remove },
]

function DocumentActions({ dirty }: { dirty: boolean }) {
  const ctl = useActions(actions) // owns the window shortcuts and the shared state
  return (
    <>
      <ActionToolbar actions={actions} controller={ctl} />
      <ActionMenu actions={actions} controller={ctl} label="Actions" />
      <ShortcutSheet actions={actions} />
      <UnsavedBar dirty={dirty} onSave={save} onDiscard={reset} />
    </>
  )
}
```

Rules for the system:
- `ActionToolbar` already renders the inline confirm and the status line. Add `ActionStatusLine` yourself only when you use `ActionMenu` or your own buttons without a toolbar.
- Pass the same `controller` to every surface. Without it each toolbar or menu keeps its own state and registers its own shortcuts.
- `ShortcutSheet` takes only `actions`. It lists, it does not run.
- A shortcut without `mod` is ignored while focus is in a text field, menu or dialog.
- Do not use `action-system` for one standalone button. Use `button`, or `inline-confirm` for a single destructive one.
- `undo-history` and `Action.undo` are different. `Action.undo` reverts the last run once. `undo-history` keeps a list you can step through and jump in. `undoable-list` is for deleting or archiving rows with a timed Undo.

## Actions and command systems

- One button: `button` (variants `primary`, `secondary`, `soft`, `ghost`, `danger`; `status` reports loading, success and error on the button itself; `shortcut` shows a key hint). Frequent compact toolbar button: `action-button`. Related buttons in one surface: `button-group`; as a soft tray with a moving highlight: `floating-button-group`.
- Primary action with nearby alternatives: `split-button`. A menu of actions: `dropdown-menu` (generic), `action-menu` (from an action list).
- Copy a value: `copy-button`. Swap a label in place after a click: `action-swap`. Icon that changes state (menu to close, play to pause): `icon-morph`.
- Light and dark appearance switch: `theme-switch`.
- Reactions on a post: `reactions`. Celebrate a rare success with confetti: `success-burst`. Do not use it on routine saves.
- Floating create button: `quick-create` (opens a menu, then an inline composer), `speed-dial` (actions bud off a floating button), `radial-menu` (arc of actions, press, drag and release).
- Row actions on touch: `swipe-actions`. They also show the same actions in a menu, so keyboard users are covered.
- Confirm a risky action: `inline-confirm` (card grows from the button, can require a typed phrase), `confirm-morph` (button morphs into a question, spinner and result with undo), `hold-to-confirm` (hold, no tap), `drag-confirm` (drag a thumb to the end). Pick `confirm-morph` when undo is possible, `hold-to-confirm` or `drag-confirm` when it is not.
- Add to cart with a flying copy: `add-to-cart`.
- Command search: `command-palette` (block, keyboard driven, grouped results), `ask-palette` (fixed size palette with an AI mode).
- Show or record shortcuts: `kbd` (key caps), `shortcut-recorder` (capture a combination, warn on conflicts), `shortcut-sheet`.

## Forms and inputs

- Wrap any control with label, hint, error and count: `form-field`. Always use it for validated fields.
- Text: `input` (one line, with `leading`, `trailing`, `clearable`, `showCount` and `success`), `textarea` (multiline), `input-group` (input with prefixes, suffixes, copy and clear buttons), `inline-edit` (rename in place).
- Search: `search-field` (always visible), `expanding-search` (icon that grows into a field).
- Numbers: `number-field` (bounded, with steppers), `money-input` (currency, minor-unit output), `scrub-input` (drag the label to change), `quantity-stepper` (Add button that becomes a stepper).
- Contact and identity: `phone-input` (country picker, E.164 output), `password-field` (reveal control), `password-strength` (meter for new passwords), `promo-code` (code becomes a removable chip).
- Choose one: `radio-group` (plain list), `radio-cards` (option cards with price and description), `segmented-control` (switch between a few views), `billing-toggle` (monthly and yearly with a savings badge).
- Choose many or on and off: `checkbox`, `switch` (takes effect at once), `toggle-group` (formatting toggles), `chip-group` (filter facets).
- Tags and mentions: `tag-input` (short values as tags), `mention-input` (@people and #channel tokens), `link-preview` (composer that unfurls a pasted link).
- Rich content: `rich-text-editor` (markdown shortcuts, slash menu), `code-editor` (small editor with line numbers), `signature-pad`, `emoji-grid` (emoji picker), `rating`.
- Voice and keys: `voice-input` (scripted, never uses the microphone), `virtual-keyboard` (keycap board that mirrors typing).
- Files: `file-dropzone` (drop target), `upload-queue` (per file progress, pause, retry), `avatar-uploader` (crop and upload a profile photo).
- For filters above a list or table, use [Filter Toolbar](../ui-catalog-components/references/filter-toolbar.md). Its Add filter menu handles text search, searchable single choices, multiple choices with Apply and a calendar. Keep one chip per field and let people edit the chip in place.
- For rules with comparisons, AND/OR joins or a copyable query, use [Filter Builder](../ui-catalog-components/references/filter-builder.md). Pass matching `defaultRows` or an empty array when providing custom fields. The caller applies the rows to data.
- Blocks: `multi-step-form` (one fieldset at a time), `import-wizard` (CSV import).

## Selecting values and dates

- Pick one from a list: `select` (compact), `morph-select` (trigger grows into the list), `combobox` (searchable), `multi-select` (several values).
- Slider: `slider` (value or range), `elastic-slider` (rubber stretch and detents), `precision-range` (two thumbs on a fine scale), `range-histogram-slider` (range over a histogram), `ruler-slider` (tape of ticks), `time-window` (movable window over an area chart).
- Dates: `calendar` (month view), `date-picker`, `date-range-picker` (two months with presets), `wheel-picker` (3D reels for date and time).
- Time: `time-picker` (keyboard friendly), `timezone-planner` (24 hour dial across cities).
- Color: `color-picker`.
- Booking and scheduling: `booking-flow` (floating pill, party size to confirmation). Block `smart-scheduler` (a sentence becomes ranked times).
- `calendar` shows dates. `date-picker` is the field that opens it. Do not build a field from `calendar` alone.

## Feedback, status and saving

- Messages: `alert` (persistent, helps recovery), `toast` (brief confirmation), `toast-stack` (results stacked at the edge), `announcement-bar` (top banner), `connection-banner` (offline and retry), `cookie-consent`.
- Social proof and requests for feedback: `activity-popups` (label the feed honestly), `feedback-widget` (send feedback pill), `answer-rating` (thumbs for AI answers).
- Loading: `skeleton` (reserve space), `content-loader` (skeletons that become the content), `dot-loader` and `shape-loader` (small loaders that resolve to a check or cross), `pull-to-refresh`, `progress` (known amount), `stepper` (where you are in a flow).
- Empty: `empty-state` (one next step). Block `empty-states` (four illustrated scenes).
- Saving: `save-status` (saving, saved, offline, failed), `unsaved-bar` (dirty form), `undoable-list` (archive or delete with undo).
- Usage and plans: `usage-meter` (allowance against limit), `limit-upsell` (upgrade nudge at the limit), `trial-countdown` (trial banner, card or pill), `countdown` (launch timer).
- Status marks: `status-dot` (online, busy, away, degraded, offline), `service-status` (health, latency and uptime for AI providers).
- Getting started: `onboarding-checklist` (setup steps). Blocks `onboarding-card`, `onboarding-tour`, `onboarding-survey`, `feature-launch` (launch card shown inside the product).
- Updates and inbox: blocks `notification-center`, `notification-preferences`, `activity-feed`.
- `alert` stays until the problem is handled. `toast` goes away on its own. Do not put the only error message in a toast.

## Overlays and disclosure

- Decision that needs attention: `dialog` (`icon`, `tone`, `footer`, `size`; a bottom sheet on phones). Side work: `drawer`. Mobile resting sheet: `bottom-sheet`. Stack of sheets: `nested-sheets`.
- Anchored: `popover` (contextual info or controls), `tooltip` (short text for a control), `hover-card` (preview a person or link), `dropdown-menu` (actions), `context-menu` (right click and long press).
- Account menu: `user-menu` (opens as a bottom sheet on phones).
- Sharing: `share-panel` (button that opens copy link, access and channels), `access-panel` (invite people as chips and set roles).
- Reveal a summary in place with [Expandable Card](../ui-catalog-components/references/expandable-card.md). Use `accordion` for multiple sections, `expandable-text` for clamped text and `tabs` for peer views.
- For a button that expands into a waitlist, form or workspace in the page, use [Expandable Screen](../ui-catalog-components/references/expandable-screen.md). Pass children for a real workflow. Its default waitlist validates locally.
- For a meeting with participants, calendar export and room or chat callbacks, see [Design Sync Card](../ui-catalog-components/references/design-sync-card.md). The sample schedule is fixed.
- For headphone details and a quantity stepper, see [Product Showcase Card](../ui-catalog-components/references/product-showcase-card.md). Use `add-to-cart` for a product grid.
- For a five-day sample forecast with Celsius and Fahrenheit, see [Weather Forecast Card](../ui-catalog-components/references/weather-forecast-card.md). For live data compose `expandable-card` with your own readings.
- Layout: `resizable-panels` (drag a divider), `scroll-area` (thin overlay scrollbars with edge fades).
- `dialog` blocks the page. `popover` does not. `tooltip` is only text, so do not put controls in it.

## Navigation

- Where you are: `breadcrumb`, `step-rail` (vertical multi step with details), `reading-outline` (table of contents that follows the scroll).
- Moving: `pagination`, `mobile-tab-bar` (bottom tabs on phones), `site-menu` (website header menus).
- Trees: `file-explorer` (tree plus preview pane), `tree-view` (nested folders and structured content). Pick `file-explorer` when files need a preview.
- Switching context: `workspace-switcher`.
- For an existing frame use `sidebar` with custom destinations. For a complete workspace use `sidebar-shell` with docked, inset, floating or rail layout. Read [ui-navigation](../ui-navigation/SKILL.md) for routing, icon types and phone behaviour.
- Blocks, app frames: `app-shell` (sidebar on wide screens, sheet on phones), `sidebar-rail` (folds to an icon rail), `workspace-sidebar` (switcher, search, favourites, projects), `docs-sidebar` (docs layout with outline), `mail-sidebar` (mail folders and labels).
- Blocks, other: `page-header` (folds into a compact bar on scroll), `selection-toolbar` (floating batch bar), `command-palette`, `settings-search`.

## Data tables and lists

- Table: `sortable-data-table` (sortable columns), `record-table` (search, sort, select, bulk remove with undo), `tree-table` (nested rows, tri-state selection), `virtual-list` (fixed row height, very long lists).
- Order and boards: `reorderable-list` (drag to reorder), `kanban` (drag between columns, arrow buttons for keyboard), `card-stack` (review one card at a time).
- Collections: `card`, `carousel`, `avatar`, `avatar-group`, `badge`, `timeline` (newest first, grouped by day), `tree-view`.
- People now: `live-presence` (stacked avatars of people here), `live-count` (realtime visitors card, simulated).
- Numbers: `metric-card` (one number with context), `animated-counter` (changing totals), `invite-rewards` (referral card).
- Code and data: `code-block` (copy access), `json-viewer` (collapsible tree with search), `diff-review` (accept or reject hunks), `image-compare` (drag divider).
- Plans and flows: `plan-matrix` (interactive plan table), `pipeline-diagram` (sources to destinations), `workflow-steps` (automation on one rail), `request-path` (simulated DNS lookup), `redaction-preview` (find and mask personal data), `chat-thread` (messages, reactions, composer).
- Blocks: `file-manager` (folders, list or grid, upload), `lead-scoring`, `account-health`, `release-readiness` (launch checklist), `goal-tracker`, `stat-row` (headline numbers), `pivot-builder` (drag and drop pivot table).
- Templates: `crm-app` (contacts, deals, accounts), `productivity-workspace` (tasks, schedule, files, goals).
- `sortable-data-table` for a few columns. `record-table` when users need select and remove. `virtual-list` when the row count is large. `tree-table` only for hierarchy.

## Charts

- Trend over time: `line-chart` (multi series), `area-chart` (filled, drag zoom), `brush-chart` (dense series with overview strip), `streaming-chart` (live line with anomaly markers), `comparison-chart` (current against previous), `sparkline` (compact trend beside a value), `time-window`, `horizon-chart` (many series in folded rows), `streamgraph` (layers on a wiggle baseline), `small-multiples-chart` (trellis).
- Compare categories: `bar-chart`, `stacked-bar-chart` (stacked or grouped), `slope-chart` (before and after), `ranking-race` (rank changes over time), `radar-chart` (profiles on axes).
- Share of a whole: `donut-chart`, `proportion-bar` (one 100% bar), `waffle-chart` (ten by ten unit chart), `treemap` (drill into tiles), `radial-hierarchy` (rings), `radial-chart` (concentric bars, each against its own maximum), `gauge` (value in a known range), `goal-rings` (daily goals).
- Flow and change: `funnel-chart` (conversion drop-off), `sankey-chart` (flows between stages), `chord-chart` (flows between groups), `waterfall-chart` (bridge from start to end).
- Distribution and relation: `scatter-chart`, `swarm-plot` (dots packed on a line), `ridgeline` (overlapping distributions), `heatmap-chart` (matrix), `activity-heatmap` (a year, one square per day), `network-graph` (node-link).
- Finance: `candlestick-chart` (candles with volume).
- Time and execution: `timeline-chart` (tasks on a time axis), `trace-waterfall` (distributed trace), `run-timeline` (agent run on a shared axis), `commit-graph` (pull request merge, rebase or squash), `job-monitor` (fine tuning job card), `model-benchmark` (one prompt across models), `query-chart` (plain language question to SQL to chart).
- Analytics blocks: `metric-explorer`, `kpi-drilldown`, `revenue-explorer`, `mrr-waterfall`, `cohort-retention`, `connected-scatter`, `horizon-overview`, `regional-multiples`, `journey-flow`, `traffic-replay`, `region-map`, `payments-globe`, `account-clusters`, `activity-surface`, `org-zoom`, `ai-insight-card`.
- Templates: `analytics-platform`, `saas-app`.
- Also read `ui-charts`. A `sparkline` goes beside a number. A `line-chart` is for reading values. Use `donut-chart` only for a few parts, and `treemap` or `proportion-bar` for many.

## AI and agent interfaces

- Streaming and text: `streaming-text` (caret, screen readers hear the finished reply once), `text-shimmer` (work in progress), `stream-metrics` (first token, speed, cost), `token-budget` (context window grid), `cache-visualizer` (prompt caching explainer), `citation-list` (cited sources and inline [n] chips).
- Agent activity: `agent-log` (live console), `agent-pill` (status pill that opens into steps), `tool-step` (one tool call with approval and retry), `task-plan` (editable plan, then a live checklist), `assistant-character` (small character showing what the AI is doing), `workflow-steps`.
- Reviewing output: `diff-review` (accept or reject hunks), `code-diff-stepper` (step through versions of a snippet), `answer-rating` (thumbs and reasons), `inline-translate` (translation streamed over the original).
- Batch and routing: `batch-column` (a prompt run down every row), `triage-lanes` (AI classifies tickets into team lanes).
- Models and keys: `model-spec` (model details and cost estimate), `secret-manager` (bring your own key settings), `service-status` (provider health), `integration-connect` (connect tools card), `usage-estimator`.
- Voice, media and canvas: `voice-session` (fluid sphere states), `voice-input`, `audio-recorder` (voice note), `generation-canvas` (image generation surface), `collab-cursors` (agent cursor editing beside a person), `ask-palette`, `mention-input`, `chat-thread`.
- Charts for AI: `model-benchmark`, `job-monitor`, `run-timeline`, `query-chart`, `trace-waterfall`.
- AI components include `prompt-variables` for editing template inputs, `response-versions` for comparing answer revisions and `memory-review` for reviewing saved context.
- Blocks, chat and answers: `chat-workspace` (several conversations, model menu, versions), `prompt-composer` (prompt box with tools, mentions, attachments), `answer-card` (answer with reasoning, sources and related questions), `smart-search` (instant results and a streamed answer), `assistant-panel` (docked, proposes edits), `inline-ai-edit` (select text, Ctrl or Cmd K).
- Blocks, agents: `agent-session` (follow a coding agent, approve a diff), `agent-approvals` (approve, deny or always allow a tool call), `orchestration` (subtasks with tool calls), `scheduled-agents` (recurring routines), `task-queue` (agent tasks), `mcp-servers` (server connections).
- Blocks, evaluation and data: `eval-suite` (candidate against baseline), `model-compare` (blind side by side), `model-picker`, `prompt-lab` (prompt templates, cases, versions), `knowledge-base` (sources and indexing), `document-extract` (structured extraction from a document), `call-insights`, `smart-scheduler`.
- Template: `ai-app`.
- `answer-card` is one answer. `chat-workspace` is the whole conversation app. `prompt-composer` is the input alone. `agent-approvals` is one decision. `agent-session` follows a whole run.
- `agent-log` is a console of a run. `tool-step` is one call inside a transcript. `run-timeline` is the same run on a time axis.

## Commerce and billing

- Cart and checkout parts: `add-to-cart`, `quantity-stepper`, `promo-code`, `payment-cards` (stack of cards, balance and activity), `product-viewer` (media, color and size pickers).
- Plans and prices: `billing-toggle`, `plan-matrix` (compare plans in a table), `usage-estimator`, `usage-meter`, `limit-upsell`, `trial-countdown`.
- Blocks, buying: `subscription-checkout` (summary becomes a receipt), `order-summary` (promo chip, tax lines, pay button), `pricing-calculator` (seat slider drives plan prices), `plan-comparison` (ecommerce plan comparison), `seat-map` (venue seating), `delivery-tracker` (order tracker).
- Blocks, managing: `billing-overview` (plan card morphs into a picker), `usage-billing` (meters, spend, invoices), `usage-forecast` (forecast and budget), `spend-alert` (threshold and channels), `budget-variance` (budget against actual), `seat-manager` (seat changes with proration), `cancel-flow` (reason, offer, hold), `wallet-overview` (balance and activity).
- Template: `commerce-platform`.
- `plan-matrix` is a component for a table you place. `plan-comparison` is the block with billing periods. `pricing-calculator` is for seat based pricing.
- `usage-billing` is the full dashboard. `usage-forecast` adds a forecast. `spend-alert` only sets alerts. Do not stack all three on one page.

## Authentication and security

- Fields: `password-field`, `password-strength`, `phone-input`.
- Blocks, sign in: `login-centered` (passkey first, ring backdrop), `login-split` (email first, single sign-on), `split-signup` (artwork and form), `magic-link` (passwordless), `otp-input` (six digit code), `signup-form` (validation and completion).
- Blocks, protect the account: `two-factor-setup` (QR code and backup codes), `security-settings` (two-factor, password, sessions).
- Blocks, control access: `roles-permissions` (matrix), `api-keys` (create, see once, revoke), `env-variables` (per environment values), `domain-verify` (DNS records and certificate).
- Components for secrets: `secret-manager` (provider keys, masked).
- Developer tools blocks: `webhook-console` (endpoints and deliveries), `webhook-tester` (send a signed test event), `status-page` (uptime and incidents), `code-review` (pull request review).
- Templates: `security-dashboard`, `developer-platform`, `admin-dashboard`.
- The demo code `123456` in `two-factor-setup` and all key or domain checks are simulated. Verify on your server.
- Use `magic-link` or `login-centered` for passwordless. Use `login-split` or `split-signup` when a password is part of the flow. `otp-input` is a step inside a flow, not a full page.

## Team and collaboration

- Presence and people: `avatar-group`, `live-presence`, `collab-cursors` (labelled cursors in a live document), `user-menu`, `workspace-switcher`.
- Sharing: `share-panel`, `access-panel`, `invite-rewards`.
- Talking: `chat-thread`, `reactions`, `mention-input`.
- Blocks: `invite-people` (names or emails with roles and a seat meter), `team-members` (emails become chips, then pending invites), `team-grid` (image-led team section), `member-profile` (profile page with edit sheet), `support-widget` (help launcher with articles and chat).
- Templates: `productivity-workspace`, `crm-app`.
- `invite-people` and `team-members` both invite. Pick `invite-people` for a roles table and seat meter, `team-members` for typed or pasted emails. `team-grid` is a marketing section and not a member manager.

## Marketing sections

- Announce and convert: `announcement-bar`, `countdown`, `cookie-consent`.
- Blocks, hero and proof: `stats-band` (counting numbers), `customer-logos` (logo wall), `logo-marquee` (moving brand row), `testimonial-stories`, `comparison-table` (us against them), `offices-map`.
- Blocks, selling: `cta-section`, `faq-section`, `contact-section`, `site-footer`, `request-board` and `voting-board` (feature requests).
- Blocks, showcase: `gallery-layouts` (grid, masonry, list, fan, carousel, helix), `layered-showcase` (3D layers on scroll), `product-turntable` (drag to turn a product), `scroll-statement` (large type that lights up as you scroll).
- Components for showcases: `carousel`, `depth-gallery`, `pointer-gallery`, `pan-board`, `story-expander`, `site-menu`, `quickstart` (SDK onboarding card), `integration-ring` (integrations orbiting a product mark), `file-folder`.
- Templates: `marketing-site`, `portfolio-site`, `docs-starter`.
- `request-board` is for posting and voting on ideas. `voting-board` is for ordering requests by Top, New or Trending.

## Starter templates

Prefer these first. They compose the blocks above.

- Templates (starter apps): `saas-app`, `admin-dashboard`, `analytics-platform`, `commerce-platform`, `crm-app`, `ai-app`, `developer-platform`, `security-dashboard`, `productivity-workspace`, `docs-starter`, `marketing-site`, `portfolio-site`.

## Motion and typography

- Text effects: `text-morph` (label to next state), `text-reveal` (short content), `text-shimmer` (work in progress), `wave-text` (letters on a wave), `slot-text` (reels that spin to a new value), `in-view-title` (section title on scroll), `streaming-text`, `inline-translate`.
- Numbers: `animated-counter` (changing totals), `slot-text`.
- Loaders: `dot-loader` (5 by 5 dots), `shape-loader` (four strokes), `text-shimmer`.
- Icons: `icon-morph`.
- Hiding: `spoiler` (dust that parts around the pointer).
- Gate every effect with `ui-animation`: name its purpose, and do not add it to frequent actions.
- `text-shimmer` and `shape-loader` signal that work is under way. `text-reveal` and `in-view-title` only introduce content.

## Special interactive pieces

These fit a single moment, not a whole page. Check `ui-animation` and `ui-accessibility` before using one.

- Cards and objects: `tilt-card` (leans to the pointer), `ticket-stub` (tear off a stub), `file-folder` (fans photos), `payment-cards`, `spin-wheel` (prize wheel), `zoom-lens` (round lens over content).
- Galleries and boards: `depth-gallery`, `pan-board`, `pointer-gallery`, `story-expander`.
- Menus and controls: `radial-menu`, `quick-settings` (workspace quick settings), `pull-to-refresh`, `virtual-keyboard`.
- Media: `media-player` (demo transport, no audio bundled), `audio-recorder`, `voice-session`.
- Tools and demos: `terminal` (scripted CLI session), `sketch-board` (whiteboard with shape snapping), `booking-flow`, `timezone-planner`, `product-viewer`, `quickstart`, `integration-connect`, `integration-ring`, `code-diff-stepper`, `generation-canvas`, `collab-cursors`, `agent-pill`, `assistant-character`.
