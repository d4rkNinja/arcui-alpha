# Visual refinement coverage

One row per installable item (403). "Light/dark" is a rendered screenshot at 1024px in both themes. "375" is the same at phone width.

147 items come from groups whose review agent was stopped by rate limiting. They were reviewed in a final pass instead: screenshots in
both themes at 1024px, light only at 375px, open states for overlays, and the automated rapid-input run.

## blocks/ai

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| agent-approvals | yes | yes | Always allow menu, approve, Rules popover | None. |
| agent-session | yes | yes | ran to review, expanded earlier steps | None. |
| answer-card | yes | yes | sources, citation hover | None. Citation numbers stay round, as numbered dots. |
| assistant-panel | yes | yes | suggested prompt to proposed edit | Context chip uses `--chip-radius`; prompt buttons use the Button radius; the narrow bottom sheet uses `--material-frosted`. |
| call-insights | yes | yes | select moment, play clip | Risk badge uses `--chip-radius`. |
| chat-workspace | yes | yes | model menu, send, new chat, attach a file | Suggestion and runbook buttons use the Button radius; file chip uses `--radius-control`. |
| document-extract | yes | yes | extract to completion | None. |
| eval-suite | yes | yes | run suite | Model chips and result tags use `--chip-radius`. |
| feature-launch | yes | yes | next step, enable switch | Action and source chips use `--chip-radius`; the preview stage radius is now concentric (surface minus 8px). |
| inline-ai-edit | yes | yes | select text, Ctrl+K menu, rewrite | None. |
| knowledge-base | yes | yes | Add source menu, test retrieval | Suggested-question buttons use the Button radius. |
| model-compare | yes | yes | leaderboard, vote | None. |
| model-picker | yes | yes | open menu | None. The standalone trigger is a button, not a chip, so it stays round. |
| orchestration | yes | yes | run to completion, expand an agent | None. |
| prompt-composer | yes | yes | add menu, model menu, slash list, send, attach a file | Suggestion buttons use the Button radius; file chip uses `--radius-control` and enters from 0.95 instead of 0.9. |
| prompt-lab | yes | yes | run test, show changes | None. |
| scheduled-agents | yes | yes | expand routine, new routine | None. |
| smart-scheduler | yes | yes | find times (frame sequence), draft invite | Parsed-attribute chips use `--chip-radius`. |
| smart-search | yes | yes | citation hover, clear to empty state | None. |
| task-queue | yes | yes | repository menu, start a task | Status chip uses `--chip-radius`. |

## blocks/analytics

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| account-clusters | yes | yes | rapid group-by, hover bubble | Zoom toolbar is now glass (`--material-floating`). |
| activity-surface | yes | yes | rapid metric switch, peak-hour focus, reset, hover column | Columns and legend mixed translucent `--border` into the fill, so columns were see-through. Now an opaque mix of `--foreground` and `--surface-muted`. |
| ai-insight-card | yes | yes | chart hover, follow-up question | Delta chip uses `--chip-radius`. |
| cohort-retention | yes | yes | cell hover, rapid Heatmap/Curves | None: tooltip already glass, cells and segments right. |
| connected-scatter | yes | yes | rapid channel switch, point hover | None. |
| horizon-overview | yes | yes | rapid sort and bands, row hover | Date tag on the axis uses `--chip-radius`. |
| journey-flow | yes | yes | node hover, select, table | Selected step had a 2px near-black box. Now a 1px accent line with a faint accent wash. |
| kpi-drilldown | yes | yes | open metric, chart hover, compare | Delta badge uses `--chip-radius`. |
| metric-explorer | yes | yes | card hover, open panel | None. |
| mrr-waterfall | yes | yes | rapid month switch, bar hover | None. |
| org-zoom | yes | yes | zoom to team, then project | None. The open project tile covers its neighbours by design. |
| payments-globe | yes | yes | city hover, replay | HQ tag uses `--chip-radius`. |
| pivot-builder | yes | yes | field menu, add-field menu | Field palette radius now matches the field chips in the wells (`--radius-control`). Menu entrance pulls into focus like the other menus. |
| region-map | yes | yes | tile hover, rapid metric switch, state detail | None. |
| regional-multiples | yes | yes | rapid sort, chart hover | None. |
| revenue-explorer | yes | yes | rapid range, chart hover, compare switch | Series filter chips use `--chip-radius`. |
| traffic-replay | yes | yes | replay, rapid moment jumps | None. |

## blocks/authentication

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| login-centered | yes | light only | rapid input only | Edited: login-centered.module.css |
| login-split | yes | light only | rapid input only | Edited: login-split.module.css |
| magic-link | yes | light only | rapid input only | Edited: magic-link.module.css |
| otp-input | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| signup-form | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| split-signup | yes | light only | rapid input only | Edited: split-signup.module.css |
| two-factor-setup | yes | light only | rapid input only | Edited: two-factor-setup.module.css |

## blocks/billing

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| billing-overview | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| budget-variance | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| cancel-flow | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| order-summary | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| pricing-calculator | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| seat-manager | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| spend-alert | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| subscription-checkout | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| usage-billing | yes | light only | rapid input only | Edited: usage-billing.module.css |
| usage-forecast | yes | light only | rapid input only | Edited: usage-forecast.module.css |
| wallet-overview | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |

## blocks/crm

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| account-health | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| lead-scoring | yes | light only | rapid input only | Edited: lead-scoring.module.css |

## blocks/dashboards

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| stat-row | yes | yes | hover scrub | None. |

## blocks/developer

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| code-review | yes | light only | rapid input only | Edited: code-review.module.css |
| mcp-servers | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| status-page | yes | light only | rapid input only | Edited: status-page.module.css |
| webhook-console | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| webhook-tester | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |

## blocks/ecommerce

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| delivery-tracker | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| plan-comparison | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| seat-map | yes | light only | rapid input only | Edited: seat-map.module.css |

## blocks/files

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| file-manager | yes | light only | rapid input only | Edited: file-manager.module.css |

## blocks/marketing

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| comparison-table | yes | light only | rapid input only | Edited: comparison-table.module.css |
| contact-section | yes | light only | rapid input only | Edited: contact-section.module.css |
| cta-section | yes | light only | rapid input only | Edited: cta-section.module.css |
| customer-logos | yes | light only | rapid input only | Edited: customer-logos.module.css |
| faq-section | yes | light only | rapid input only | Edited: faq-section.module.css |
| gallery-layouts | yes | light only | rapid input only | Edited: gallery-layouts.module.css |
| layered-showcase | yes | light only | rapid input only | Edited: layered-showcase-art.module.css |
| logo-marquee | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| offices-map | yes | light only | rapid input only | Edited: offices-map.module.css |
| product-turntable | yes | light only | rapid input only | Edited: product-turntable.module.css |
| request-board | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| scroll-statement | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| site-footer | yes | light only | rapid input only | Edited: site-footer.module.css |
| stats-band | yes | light only | rapid input only | Edited: stats-band.module.css |
| testimonial-stories | yes | light only | rapid input only | Edited: testimonial-stories.tsx |
| voting-board | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |

## blocks/monitoring

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| alert-rules | yes | light only | rapid input only | Edited: alert-rules.module.css |

## blocks/navigation

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| app-shell | yes | yes (+ drawer and search) | search dialog, 5x rapid Ctrl K, rail, workspace menu | Search dialog now exits (fade, slight blur, faster than entry) and its scrim fades; it used to vanish. Sticky header is frosted when the page scrolls under it. Detail panel is frosted. |
| command-palette | yes | yes (+ filtered, empty) | 20 rapid arrows, rapid filtering, empty state, clear | Highlight slides on a single arrow step (`spring.precise`); wrap, Home, End and typing still land at once. Rows that filtering brings back fade in. Empty state and palette entrance pull into focus. |
| docs-sidebar | yes | yes | fold a group, open a page, version menu | None. |
| mail-sidebar | yes | yes | row hover actions, compose, open a message | None. Hover actions stay solid on purpose: they cover the row's time. |
| page-header | yes | yes | overflow menu, Follow, scroll to condense | Removed an override that gave the overflow menu `--shadow-raised` in place of `--shadow-floating`. |
| selection-toolbar | yes | yes | select, 9x rapid select all, archive | Focus pull on enter and exit (settles to `filter: none`). Row radius concentric (12px). Stacks inside a narrow host that names itself `selection`. |
| sidebar-rail | yes | yes | collapse to rail | None. |
| sidebar-shell | yes | yes | Floating, Docked, open a record | None: the accent wash behind Floating is how that variant reads. |
| workspace-sidebar | yes | yes | workspace switcher, collapse | None. |

## blocks/notifications

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| activity-feed | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |

## blocks/onboarding

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| empty-states | yes | light only | rapid input only | Edited: empty-states.module.css |
| import-wizard | yes | light only | rapid input only | Edited: import-wizard.tsx |
| multi-step-form | yes | light only | rapid input only | Edited: multi-step-form.tsx |
| onboarding-card | yes | light only | rapid input only | Edited: onboarding-card.module.css |
| onboarding-survey | yes | light only | rapid input only | Edited: onboarding-survey.tsx |
| onboarding-tour | yes | light only | rapid input only | Edited: onboarding-tour.module.css, onboarding-tour.tsx |

## blocks/projects

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| goal-tracker | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| release-readiness | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |

## blocks/screens

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| crm-contacts | yes | yes | record panel, filter menu, select rows | Record panel is now frosted (shared app-shell change). Nothing else: status chips and table already follow the tokens. |
| docs-site | yes | yes | version menu, On this page menu, open Python page | None: menus are already glass and the radii are correct. |
| gantt-timeline | yes | yes | task panel, filter popover, bar hover | Panel frosted (shared). Bars, dots and progress tracks correct as they were. |
| help-center | yes | yes | open article, Feedback view | None: calm rows, chips come from components. |
| inbox-triage | yes | yes (+ bulk bar) | select rows, snooze | The bulk bar wrapped into a jumbled block in the narrow queue. It now stacks as a count row and an action row. |
| invoice-studio | yes | yes | details panel, client select, row hover | List rows, hover and selection marks back to 12px (`--radius-lg`); `--radius-panel` had grown to 16px on a two-line row. |
| kanban-board | yes | yes | issue panel, priority select inside panel, filter, drag, swimlanes | Cards, drop slot and composer are concentric inside the 20px column (12px, was 16px). Label chips use `--chip-radius`. |
| market-terminal | yes | yes | chart tooltip, scroll to order ticket | None. |
| metrics-dashboard | yes | yes | chart tooltip, filter, scroll | Filter count badge uses `--chip-radius`. |
| month-calendar | yes | yes | event panel, filter popover | Panel frosted (shared). Nothing else. |
| product-listing | yes | yes (+ bulk bar) | select, rapid toggle, detail panel, sort menu | Stock flag uses `--chip-radius`. Its floating bar picks up the selection-toolbar changes. |
| project-board | yes | yes | complete a task, Tasks tab, New task dialog | None: milestone track radii are already concentric (20 = 16 + 4). |
| support-conversation | yes | yes | snooze, `/` saved replies | None. |
| team-directory | yes | yes | profile panel, invite dialog, office filter | Panel frosted (shared). Office strip radii already concentric. |
| week-calendar | yes | yes | event panel, new event | Panel frosted (shared). Nothing else. |

## blocks/security

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| api-keys | yes | light only | rapid input only | Edited: api-keys.module.css, api-keys.tsx |
| domain-verify | yes | light only | rapid input only | Edited: domain-verify.module.css |
| env-variables | yes | light only | rapid input only | Edited: env-variables.module.css |
| roles-permissions | yes | light only | rapid input only | Edited: roles-permissions.module.css |
| security-settings | yes | light only | rapid input only | Edited: security-settings.module.css, security-settings.tsx |

## blocks/settings

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| notification-center | yes | light only | rapid input only | Edited: notification-center.module.css |
| notification-preferences | yes | light only | rapid input only | Edited: notification-preferences.module.css, notification-preferences.tsx |
| settings-search | yes | light only | rapid input only | Edited: settings-search.module.css |

## blocks/support

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| support-widget | yes | light only | rapid input only | Edited: support-widget.module.css |

## blocks/team

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| invite-people | yes | light only | rapid input only | Edited: invite-people.module.css |
| member-profile | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| team-grid | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| team-members | yes | light only | rapid input only | Edited: team-members.module.css |

## components/actions

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| action-button | yes | yes | save, 6 rapid clicks, outcome | Inherits the Button label focus pull. No own change. |
| action-menu | yes | yes | open, escape mid-open, delete confirm | Demo file rows and selection mark use `--radius-control` (panel radius grew to 16, rows read too round). |
| action-swap | yes | yes | follow, rapid save | Inherits the Button label focus pull. No own change. |
| action-system | yes | yes | archive, delete confirm | None: rows, well and confirm read correctly. |
| action-toolbar | yes | yes | More menu, tooltip, narrow width | Keys and highlight concentric with the bar (16 - 4 = 12); count uses `--chip-radius`; tooltip entrance blurs into focus. |
| add-to-cart | yes | yes | add, rapid add, open bag | None: already blurs its button faces; badge is a count dot and stays round. |
| button | yes | yes | loading, outcome, hover | Label and icon swaps pull focus (2px, filter removed at rest). Surfaces, edge highlight and press already correct. |
| button-group | yes | yes | menu, save, rapid zoom | None. |
| confirm-morph | yes | yes | arm, cancel, confirm, done | None: nested radii already derive from tokens. |
| copy-button | yes | yes | 5 rapid copies, reset (both motion settings) | Words crossfade with a soft blur. |
| drag-confirm | yes | yes | drag, release, pending | None: slider track and key are meant to be round. |
| floating-button-group | yes | yes | exclusive select, hover, vertical | Side tooltip blurs in like the library Tooltip. |
| hold-to-confirm | yes | yes | hold, complete | None. |
| icon-morph | yes | yes | toggle all 8, rapid menu | None. |
| quick-create | yes | yes | menu, compose | Menu rows and highlight concentric with the surface (20 - 8 = 12, was 16). |
| reactions | yes | yes | toggle, hover tip, picker | Pills and add key use `--radius-control` instead of full round (see note). |
| shortcut-sheet | yes | yes | open, search | Dialog uses the frosted material, not the floating one. |
| speed-dial | yes | yes | rapid toggle, open, hover | Action names are floating glass with `--shadow-floating`. |
| split-button | yes | yes | menu, publish | None. |
| success-burst | yes | yes | publish, particles | None. |
| swipe-actions | yes | yes (menu; swipe not reproduced in the touch context) | menu, swipe at 1024 | Menu keyframes blur in and out like the other menus. |
| theme-switch | yes | yes | 3 rapid switches | None. |
| undo-history | yes | yes | undo, hover, rapid redo | None. |

## components/ai

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| memory-review | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| prompt-variables | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| response-versions | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |

## components/charts

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| activity-heatmap | yes | yes | rapid, cell hover, L/E | Tooltip bubble now pulls into focus and blurs out |
| area-chart | yes | yes | rapid, hover, legend hover, drag zoom, L/E | Legend keys use `--chip-radius` (chart core) |
| bar-chart | yes | yes | rapid, hover, L/E | None: already consistent |
| brush-chart | yes | yes | rapid, hover, brush drag, L/E | Tooltip focus pull |
| candlestick-chart | yes | yes | rapid, hover, L/E | None |
| chord-chart | yes | yes | rapid, ribbon hover, L/E | Tooltip appeared abruptly; now fades and sharpens in |
| commit-graph | yes | yes | rapid strategies, row hover, L/E | Branch tags use `--chip-radius` |
| comparison-chart | yes | yes | rapid, hover, L/E | Legend radius from core |
| donut-chart | yes | yes | rapid, hover, L/E | None |
| funnel-chart | yes | yes | rapid, loss hover, L/E | Loss chips use `--chip-radius` |
| gauge | yes | yes | repeated stepper presses, Loading (no Empty) | None |
| goal-rings | yes | yes | rapid, repeated increments, hover, L/E | None |
| heatmap-chart | yes | yes | rapid, cell hover, L/E | None. Legend steps are large at 375 (touch targets) |
| horizon-chart | yes | yes | rapid, scrub, L/E | None |
| job-monitor | yes | yes | rapid, hover, Loading | None; legend radius from core |
| line-chart | yes | yes | rapid, scrub, L/E | Tooltip focus pull |
| model-benchmark | yes | yes | rapid, ruler hover, L/E | None |
| network-graph | yes | yes | rapid, select node, drag node, L/E | Neighbour chips use `--chip-radius`. SVG node pills left round |
| proportion-bar | yes | yes | rapid, row hover, L/E | None |
| query-chart | yes | yes | rapid views, hover, L/E | None |
| radar-chart | yes | yes | rapid, hover, L/E | Legend radius from core |
| radial-chart | yes | yes | rapid, hover, L/E | None |
| radial-hierarchy | yes | yes | rapid, hover, L/E | None |
| ranking-race | yes | yes | rapid, slider drag, L/E | Legend radius from core |
| ridgeline | yes | yes | rapid, hover, L/E | Tooltip focus pull |
| run-timeline | yes | yes | rapid, repeated play/pause, L/E | None |
| sankey-chart | yes | yes | rapid, link hover, L/E | Legend radius from core |
| scatter-chart | yes | yes | rapid, hover, L/E | Legend radius from core |
| slope-chart | yes | yes | rapid, hover, L/E | Tooltip focus pull |
| small-multiples-chart | yes | yes | rapid, scrub, L/E | None |
| sparkline | yes | yes | rapid, scrub, L/E | Large delta badge uses `--chip-radius` |
| stacked-bar-chart | yes | yes | rapid, hover, keyboard pin, L/E | Legend radius from core |
| streamgraph | yes | yes | rapid, hover, L/E | Tooltip focus pull |
| streaming-chart | yes | yes | rapid, L/E (light and dark) | **Fixed a crash:** Empty state threw `reading 't'` (`domainFor` read an empty array). Live button uses `--radius-control` |
| swarm-plot | yes | yes | rapid, dot hover, brush select, L/E | Tooltip focus pull; legend and Clear buttons use `--chip-radius` |
| timeline-chart | yes | yes | rapid, row hover, L/E | Legend radius from core |
| trace-waterfall | yes | yes | rapid, row hover, repeated Replay (demo has no L/E) | None |
| treemap | yes | yes | rapid, tile hover, L/E | Stage corner was 16px around 8px tiles and clipped them; now 9px. Tooltip focus pull |
| waffle-chart | yes | yes | rapid, cell hover, L/E | Tooltip focus pull |
| waterfall-chart | yes | yes | rapid, hover, L/E | None |

## components/data-display

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| agent-handoffs | yes | yes | rapid previous and next | "Sent back" tag uses `--chip-radius`. |
| agent-log | yes | yes | rapid expand and collapse of a tool row, run to "Latest step" | Floating "Latest step" button is glass. |
| animated-counter | yes | yes | rapid range switching and simulate | None: already right. |
| avatar | yes | yes | rapid status switching | None: already right. |
| avatar-group | yes | yes | hover name, open "+2", rapid add and remove | Name bubble matches the kit tooltip (glass ink, control radius). Slot entrance scale .9 to .95. |
| badge | yes | yes | redeploy, outline, remove chips | Default corners are `--chip-radius` (were fully round); `pill` now does what its doc says. Remove button radius is concentric. |
| batch-column | yes | yes | run column, open editor | Source link chip uses `--chip-radius`. |
| cache-visualizer | yes | yes | repeated sends, change system prompt | None: already right. The send button renames to "Let the cache expire" by design. |
| card | yes | yes | hover, open quick look, Escape, reopen, pin | Cover badge uses `--chip-radius`. Quick look is a dialog, so frosted material and modal shadow. |
| card-stack | yes | yes | drag, rapid approve, decline, undo | Verdict stamp uses `--chip-radius`. |
| carousel | yes | yes | rapid next and previous | None: dots are progress marks and stay round. |
| chat-thread | yes | yes | send, open reactions, react, scroll up | Reaction and retry chips `--chip-radius`; suggestions control radius; "Jump to latest" is glass; message, typing, picker and tray entrances start at .95 (were .9 to .92). Reaction pop (.7) kept, the pop is the point. |
| citation-list | yes | yes | hover preview, pick a marker, expand sources | Citation markers use `--chip-radius`. Preview pulls into focus. |
| code-block | yes | yes | rapid package tabs, show all, copy | Header sits on the same surface as the code (no tinted band). |
| diff-review | yes | yes | accept one, reject one | None: hunk bars carry the accept and reject controls, so their tint stays. |
| filter-toolbar | yes | yes | open menu, submenu, rapid toggle, remove a chip | Menu row and highlight radius made concentric (panel minus 8px). |
| image-compare | yes | yes | rapid layout switching | Caption chips use `--chip-radius`. |
| invite-rewards | yes | yes | add two emails, send, copy | Email and stage chips use `--chip-radius`; chip entrance scale .9 to .95. |
| json-viewer | yes | yes | hover, expand and collapse all, search | Tool buttons were nearly round; now control radius. Search tools, path copy and row radii made concentric. |
| kanban | yes | yes | hover, drag to another lane, open composer | Cards and drop slot are concentric with the lane (20 minus 8). |
| kbd | yes | yes | held Shift+A | None: already right. |
| live-count | yes | yes | live updates, rapid pause and resume | Status chip uses `--chip-radius`; country tag radius concentric. |
| live-presence | yes | yes | hover, keyboard, open list, rapid join, leave, status | Name tag is glass like the kit tooltip. Faces enter at .95 with a focus pull (were .6). Fixed the name tag running off the screen at 375. |
| metric-card | yes | yes | range switching (rapid), scrub, failed refresh | Sparkline bottom corners now follow the card radius (they were 16px inside a 20px card). |
| model-spec | yes | yes | Benchmarks / Side by side (rapid) | Modality and margin chips use `--chip-radius`; compare-table header is regular and muted. |
| pipeline-diagram | yes | yes | node hover | Hover tag is glass instead of inverted, and pulls into focus on entry. |
| plan-matrix | yes | yes | differences switch and group collapse (rapid), phone plan tabs | Phone plan tabs use the control radius with a concentric tab radius. |
| record-table | yes | yes | sort, row-height menu (rapid open/close), bulk select, filters, phone bulk bar | Grid headers quieter (regular, muted; sorted is medium). Sort arrow animates on each direction change. Menu blurs in and now animates out. Narrow bulk buttons are square. `RecordTable` header is regular, its arrow turns over; checked in admin-dashboard. |
| redaction-preview | yes | yes | run, show original | None: already calm, inline tokens use a small radius, nothing floating. |
| reorderable-list | yes | yes | keyboard reorder, pointer drag | Position badge uses `--chip-radius`. |
| request-path | yes | yes | step scrubbing (rapid), play, node hover | Travelling record label uses `--chip-radius` and glass. |
| secret-manager | yes | yes | reveal, check, rotate, remove, add | Status chips use `--chip-radius`. |
| service-status | yes | yes | expand rows (rapid), history tooltip, check now | History tooltip is glass instead of inverted. |
| sortable-data-table | yes | yes | sort (rapid), row hover, select, loading, empty, phone sort and select | None: header, separators, row wash and spring sort arrow already meet the table brief. |
| status-dot | yes | yes | all four states (rapid) | None: round marks are dots; the morphs work. |
| stream-metrics | yes | yes | replay, breakdown toggle (rapid), chart tooltip | Status chip uses `--chip-radius`; tooltip is glass with a focus-in. |
| task-plan | yes | yes | suggest a step, start the work | None: layout holds at the new control heights. |
| timeline | yes | yes | expand (rapid), add update, loading | None. |
| token-budget | yes | yes | model menu (rapid), send (rapid), row hover, compact, phone menu | Model trigger uses the control radius; menu blurs in and now animates out. |
| tool-step | yes | yes | open call, retry, allow | Result tags use `--chip-radius`; summary header radius is concentric with the card. |
| tree-table | yes | yes | expand/collapse all (rapid), sort, select | Sort and expand-all buttons use the control radius (`--radius-lg` grew to 12px). |
| tree-view | yes | yes | expand all, select, rapid folder toggle | Folder counts use `--chip-radius`. |
| triage-lanes | yes | yes | live routing, manual route | Labels and their placeholders use `--chip-radius`. |
| usage-estimator | yes | yes | profile switching (rapid), model pick, error state | Profile tray radius is concentric with the selected pill. |
| virtual-list | yes | yes | jump to row, row hover | None: chips, separators and glide highlight are already right. |
| workflow-steps | yes | yes | test run, add step, failing run | Failure label uses `--chip-radius`. |

## components/disclosure

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| accordion | yes | yes | switch panels, 7 rapid clicks, per-frame height | `lg` size: trigger and highlight concentric with the 20px surface. Height motion was already smooth (max 7.8px per frame), unchanged. `lg` has no preview, so that radius was not screenshotted. |
| design-sync-card | yes | yes | open, chat, reverse mid-way | Summary tile radius 20 to 10, so it no longer exceeds the card's 16. |
| expandable-card | yes | yes | open, 5 rapid clicks, per-frame height | None to the component. |
| expandable-screen | yes | yes | open, close, per-frame height | Height uses the same spring as the surface morph (largest frame step 108px to about 60px); header and form blur into focus just after the surface. |
| expandable-text | yes | yes | open, 5 rapid clicks, per-frame height | Read more / Show less labels drift and blur (the CSS comment described this, the CSS only faded). |
| product-showcase-card | yes | yes | open, add to cart | None. |
| resizable-panels | yes | yes | hover, drag, collapse | None. |
| scroll-area | yes | yes | arrow scroll, switch tab, wheel | None. |
| tabs | yes | yes | rapid tab changes, line style | Count chips use `--chip-radius`. |
| weather-forecast-card | yes | yes | open, switch to Celsius | Summary tile radius 20 to 10 (shared `details.module.css`). |

## components/feedback

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| activity-popups | yes | light only | rapid input only | Edited: activity-popups.module.css |
| alert | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| announcement-bar | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| answer-rating | yes | light only | rapid input only | Edited: answer-rating.module.css |
| connection-banner | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| content-loader | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| cookie-consent | yes | light only | rapid input only | Edited: cookie-consent.module.css |
| countdown | yes | light only | rapid input only | Edited: countdown.module.css |
| empty-state | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| feedback-widget | yes | light only | opened | Edited: feedback-widget.module.css |
| limit-upsell | yes | light only | rapid input only | Edited: limit-upsell.module.css |
| onboarding-checklist | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| progress | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| save-status | yes | light only | rapid input only | Edited: save-status.module.css |
| skeleton | yes | light only | rapid input only | Edited: skeleton.module.css |
| stepper | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| toast | yes | light only | opened | Edited: toast.module.css |
| toast-stack | yes | light only | opened | Edited: toast-stack.module.css |
| trial-countdown | yes | light only | rapid input only | Edited: trial-countdown.module.css |
| undoable-list | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| unsaved-bar | yes | light only | rapid input only | Edited: unsaved-bar.module.css |
| usage-meter | yes | light only | rapid input only | Edited: usage-meter.module.css |

## components/inputs

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| avatar-uploader | yes | yes | pick sample photo, crop view; rapid | None. Round portrait, round camera badge and pill slider track are correct; layout holds at 36px controls. |
| billing-toggle | yes | yes | switch Monthly; rapid | None. Segmented thumb stays pill; the "Save 20%" badge stays pill so it is concentric with the thumb. |
| calendar | yes | yes | open month grid; rapid | Month grid now focus-pulls in (`--blur-enter`). |
| checkbox | yes | yes | toggle parent; rapid | None. Box, label and hit area still align with the 36px control height. |
| chip-group | yes | yes | expand "+6 more"; rapid | Chips and their surface use `--chip-radius` (were pill). |
| code-editor | yes | yes | type a line; rapid type/undo | None. One soft surface, concentric, no noise. |
| color-picker | yes | yes | open panel; rapid | Open clip radius now ends at 16px, the panel's own (was 26px, cutting the hairline at the corners). Saturation area 24px to 12px. Contrast grade uses `--chip-radius`. |
| combobox | yes | yes | open list; rapid | Menu now focus-pulls in and out. |
| date-picker | yes | yes | open calendar; rapid | Popover 276px to 304px: it was sized from the old 40px controls, so the month header and the shortcuts wrapped (height 493px to 447px). Removed tinted footer band. "In 3 days" tag uses `--chip-radius`. Focus pull added. |
| date-range-picker | yes | yes | open panel; rapid | Open panel is glass (was solid). Closed trigger radius 14px to 10px, matching other fields. Panel radius 20px to 16px, matching other floating panels. |
| elastic-slider | yes | yes | drag, keyboard jumps; rapid | Value tag uses `--chip-radius`. |
| emoji-grid | yes | yes | open picker popover; rapid | The bare picker inside the popover is transparent, so the popover glass shows (it painted a solid sheet over it). |
| expanding-search | yes | yes | expand, recent list; rapid | Result rows are concentric with the panel. |
| file-dropzone | yes | yes | hover Retry; rapid retry/remove | Thumbnail radius 12px to 6px (concentric in the row). Retry uses the control radius; icon-only on narrow lists it stays round like Remove. |
| filter-builder | yes | yes | field menu, date, multi-select | "and/or" joins and plan badges use `--chip-radius`. |
| form-field | yes | yes | submit taken name; rapid | None. Native controls already follow the field recipe. |
| inline-edit | yes | yes | enter edit; rapid edit/escape | None. Frame and actions fit the new heights. |
| input | yes | yes | type taken address; rapid | None. Field recipe already correct. |
| input-group | yes | yes | open protocol menu; rapid | Menu keyframes focus-pull in and out. Reduced motion still swaps in a fade. |
| link-preview | yes | yes | paste sample link, fold; rapid | Inline link chips, image badge and sample toggles use `--chip-radius`. |
| mention-input | yes | yes | type `@`; rapid | Suggestion panel radius 26px to 16px, rows 16px to 8px, focus pull added. |
| money-input | yes | yes | type amount, currency menu; rapid | Quick-add chips use `--chip-radius`. Currency button uses the control radius. Menu rows 20px to 8px. |
| morph-select | yes | yes | open plain and searchable; rapid | Open radius 22px to 16px, rows 24px to 8px. Closed trigger stays pill (its morph shape). |
| multi-select | yes | yes | open menu; rapid | Chips use `--chip-radius`. Menu focus-pulls in and out. |
| number-field | yes | yes | step up; rapid | None. Step keys stay concentric (control radius unchanged). |
| password-field | yes | yes | reveal; rapid | None. Already resolves dots to text with a small blur. |
| password-strength | yes | yes | suggest password; rapid typing | None. Meter tracks are correctly pill. |
| phone-input | yes | yes + open | Open country list, hover, Escape, type number | None. List is glass, field fits the 36px height. |
| precision-range | yes | yes | Drag thumb, rapid preset clicks, Monthly | None. Proportions and bubbles already right. |
| promo-code | yes | yes | Invalid code, then SAVE20 | None. |
| quantity-stepper | yes | yes + open | Add, step past the limit | "Limit 5" label now uses the tooltip material (92% inverted plus floating blur). |
| radio-cards | yes | yes | Rapid selection, hover | None. Ring and card radii match. |
| radio-group | yes | yes | Rapid selection, hover, Error state | None. Inner radius is concentric. |
| range-histogram-slider | yes | yes + open | Hover bar for tooltip, drag thumb | `.tip` was solid black/white: now glass with a floating shadow, and it fades in from a blur. |
| rating | yes | yes | Rapid star clicks, hover | None. |
| rich-text-editor | yes | yes + open | Select word (toolbar), `/` menu | Larger radius steps had made the toolbar fully round (24px) and the slash menu 26px. Toolbar 16 with 12px tools, slash menu and rows now use panel and menu-item radius, code block 12. |
| ruler-slider | yes | yes | Drag tape, arrow keys | None. |
| scrub-input | yes | yes + open | Drag W, arrow key, Shift-drag multiplier tag | Value wash covered the left part of the focus underline; it now stops above it. Multiplier tag uses the tooltip material and chip radius. |
| search-field | yes | yes | Type a query, loading and results | None. |
| segmented-control | yes | yes | Rapid segment clicks | None. |
| select | yes | yes + open | Open, hover option | Menu now pulls into focus on open and softens on close (mid-animation frame not captured). |
| shortcut-recorder | yes | yes + open | Record, conflict, open All shortcuts | None. |
| signature-pad | yes | yes + open | Draw, sign | "Signed" badge uses the chip radius. |
| slider | yes | yes + open | Drag, Marks variant, arrow key | None. See unfixed 1. |
| switch | yes | yes | Rapid toggling, saving, failed save | None. |
| tag-input | yes | yes + open | Add, suggestion, Backspace pick, duplicate | Tags, pick ring and suggestions use the chip radius; remove button radius is concentric (5px). |
| textarea | yes | yes | Near limit, Error state | None. |
| time-picker | yes | yes + open | Open, hover option | Menu entrance and exit gained the focus pull through `defocus()` (mid-animation frame not captured). |
| time-window | yes | yes + open | 90 days, drag window | None. |
| toggle-group | yes | yes | Rapid multi and single toggles, hover | None. |
| upload-queue | yes | yes + open | Pause, drag over, drop | Drop outline radius is concentric with the card (12px). |
| virtual-keyboard | yes | yes | Physical key presses, held key | None. |
| voice-input | yes | yes + open | Dictate, later state, blocked mic | None. |
| wheel-picker | yes | yes + open | Rapid quick picks, wheel scroll, Schedule | Quick picks were full pills; they now share the control radius of the Schedule button. |

## components/motion

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| dot-loader | yes | yes | all states rapidly | None |
| shape-loader | yes | yes | all shapes, Succeed/Fail | None |

## components/navigation

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| ask-palette | yes | light only | rapid input only | Edited: ask-palette.module.css |
| breadcrumb | yes | light only | opened | Edited: breadcrumb.module.css |
| file-explorer | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| mobile-tab-bar | yes | light only | rapid input only | Edited: mobile-tab-bar.module.css |
| pagination | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| reading-outline | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| sidebar | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| site-menu | yes | light only | opened | Edited: site-menu.module.css, site-menu.tsx |
| step-rail | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| workspace-switcher | yes | light only | rapid input only | Edited: workspace-switcher.module.css |

## components/overlays

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| access-panel | yes | light only | rapid input only | Edited: access-panel.module.css |
| bottom-sheet | yes | light only | opened | Edited: bottom-sheet.module.css |
| context-menu | yes | light only | opened | Edited: context-menu.module.css, context-menu.tsx |
| dialog | yes | light only | opened | Edited: dialog.module.css |
| drawer | yes | light only | opened | Edited: drawer.module.css |
| dropdown-menu | yes | light only | opened | Edited: dropdown-menu.module.css |
| hover-card | yes | light only | opened | Edited: hover-card.module.css, hover-card.tsx |
| inline-confirm | yes | light only | opened | Edited: inline-confirm.module.css |
| nested-sheets | yes | light only | opened | Edited: nested-sheets.module.css |
| popover | yes | light only | opened | Edited: popover.module.css |
| share-panel | yes | light only | opened | Edited: share-panel.module.css |
| tooltip | yes | light only | opened | Edited: tooltip.module.css |
| user-menu | yes | light only | opened | Edited: user-menu.module.css, user-menu.tsx |

## components/special

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| agent-pill | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| assistant-character | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| audio-recorder | yes | light only | rapid input only | Edited: audio-recorder.tsx |
| booking-flow | yes | light only | rapid input only | Edited: booking-flow.module.css, booking-flow.tsx |
| code-diff-stepper | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| collab-cursors | yes | light only | rapid input only | Edited: collab-cursors.module.css |
| depth-gallery | yes | light only | rapid input only | Edited: depth-gallery.tsx |
| file-folder | yes | light only | rapid input only | Edited: file-folder.module.css |
| generation-canvas | yes | light only | rapid input only | Edited: generation-canvas.module.css |
| integration-connect | yes | light only | rapid input only | Edited: integration-connect.module.css |
| integration-ring | yes | light only | rapid input only | Edited: integration-ring.module.css |
| media-player | yes | light only | rapid input only | Edited: media-player.module.css |
| pan-board | yes | light only | rapid input only | Edited: pan-board.module.css |
| payment-cards | yes | light only | rapid input only | Edited: payment-cards.module.css |
| pointer-gallery | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| product-viewer | yes | light only | rapid input only | Edited: product-viewer.module.css |
| pull-to-refresh | yes | light only | rapid input only | Edited: pull-to-refresh.tsx |
| quick-settings | yes | light only | rapid input only | Edited: quick-settings.module.css |
| quickstart | yes | light only | rapid input only | Edited: quickstart.module.css |
| radial-menu | yes | light only | rapid input only | Edited: radial-menu.module.css |
| sketch-board | yes | light only | rapid input only | Edited: sketch-board.module.css, sketch-board.tsx |
| slot-text | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| spin-wheel | yes | light only | rapid input only | Edited: spin-wheel.module.css, spin-wheel.tsx |
| spoiler | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| story-expander | yes | light only | rapid input only | Edited: story-expander.module.css |
| terminal | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| ticket-stub | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| tilt-card | yes | light only | rapid input only | Edited: tilt-card.module.css |
| timezone-planner | yes | light only | rapid input only | Edited: timezone-planner.module.css |
| voice-session | yes | light only | rapid input only | No item-specific edit. Takes the shared tokens, materials and motion. |
| zoom-lens | yes | light only | rapid input only | Edited: zoom-lens.module.css |

## components/typography

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| in-view-title | yes | yes | all five variants rapidly | None: already blur-to-focus |
| inline-translate | yes | yes | repeated Original toggle | "Written in" badge uses `--chip-radius`; cached language switch sharpens in |
| streaming-text | yes | yes | rapid question switching | None. Words fade in without blur on purpose (continuous) |
| text-morph | yes | yes | 5 quick presses of Deploy | None: already blur-to-focus |
| text-reveal | yes | yes | 5 quick presses of Next headline | None: already blur-to-focus |
| text-shimmer | yes | yes | Skip, label cycle | New label sharpens in (6px to none), old one softens out |
| wave-text | yes | yes | variants rapidly, repeated Play | None |

## templates

| Item | Light/dark | 375 | Interaction | Change, or why none |
| --- | --- | --- | --- | --- |
| admin-dashboard | yes | yes | Error state, scroll | Header frosts on scroll (shared). |
| ai-app | yes | yes | New chat | Header frosts on scroll (shared). |
| analytics-platform | yes | yes | Explore page | None of its own. |
| commerce-platform | yes | yes | Add to bag without a size | None. |
| crm-app | yes | yes | Loading state | None. |
| developer-platform | yes | yes | demo state menu | None. |
| docs-starter | yes | yes | Changelog page | None. |
| marketing-site | yes | yes | Pricing page | None. |
| portfolio-site | yes | yes | Contact page | None. |
| productivity-workspace | yes | yes | Run plan | None. |
| saas-app | yes | yes | Plan page | None. |
| security-dashboard | yes | yes | Empty state | None. |
