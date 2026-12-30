# Visual refinement checklist

This pass covers 403 previews and 13 shared foundations. The source scan found local visual edits in 92 items. The other previews receive the redesign through shared components, themes and motion. Links open each implementation.

## Reading the checklist

- **Scope** distinguishes local edits from inherited changes. The adjacent column lists a design change or some shared styles used by that item.
- **Captures** counts reduced-motion previews in both themes at 375 px with touch and comfortable density, 768 px compact and 1280 px default. This records image capture, not individual approval of every state.
- **Sweep** checks browser errors, page overflow at 320, 375, 768, 1024 and 1440 px, and serious or critical axe findings in light and reduced-motion dark mode. The repository’s existing exceptions apply.
- **Interaction** records the Playwright smoke test. It attempts rapid activation on up to 14 controls, up to four text fields and keyboard input where available. Passing does not establish exhaustive gesture, timing or state coverage.
- **Variants** covers the 40 separate galleries in the example catalog. A dash means there is no dedicated gallery. Each gallery was also captured in the six theme and viewport combinations.

## Foundations

- [arc-arc-provider](../src/utilities/arc/arc-provider.tsx) · retained
- [arc-icons](../src/utilities/arc/icons.tsx) · retained
- [arc-use-copy-feedback](../src/utilities/arc/use-copy-feedback.ts) · retained
- [arc-use-today](../src/utilities/arc/use-today.ts) · retained
- [arc-v2-avatars](../src/utilities/arc/v2-avatars.ts) · updated
- [chart-core](../src/components/charts/core/cartesian.tsx) · retained
- [foundation](../src/design-system/tokens/build-css.ts) · updated
- [kit](../src/components/kit/kit.module.css) · updated
- [motion](../src/design-system/motion/indicator.tsx) · updated
- [sample-art](../src/utilities/art.ts) · retained
- [template-shell](../src/templates/template-shell.module.css) · retained
- [theme-provider](../src/design-system/themes/theme-provider.tsx) · retained
- [utils](../src/hooks/use-timers.ts) · retained

## actions

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [action-button](../src/components/actions/action-button/action-button.tsx) | Shared | button | 6/6 | Pass | Pass | — |
| [action-menu](../src/components/actions/action-menu/action-menu.tsx) | Local | Reversible overlay timing, Accent tint | 6/6 | Pass | Pass | — |
| [action-swap](../src/components/actions/action-swap/action-swap.tsx) | Shared | button | 6/6 | Pass | Pass | Pass |
| [action-system](../src/components/actions/action-system/action-system.tsx) | Shared | row highlight, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [action-toolbar](../src/components/actions/action-toolbar/action-toolbar.tsx) | Shared | floating glass, row highlight, panel geometry | 6/6 | Pass | Pass | — |
| [add-to-cart](../src/components/actions/add-to-cart/add-to-cart.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [button](../src/components/actions/button/button.tsx) | Shared | Shorter side padding, softer press and a smaller default radius | 6/6 | Pass | Pass | Pass |
| [button-group](../src/components/actions/button-group/button-group.tsx) | Local | Reversible overlay timing, Accent tint | 6/6 | Pass | Pass | Pass |
| [confirm-morph](../src/components/actions/confirm-morph/confirm-morph.tsx) | Shared | control geometry, elevation, button | 6/6 | Pass | Pass | Pass |
| [copy-button](../src/components/actions/copy-button/copy-button.tsx) | Shared | field, control geometry, button | 6/6 | Pass | Pass | Pass |
| [drag-confirm](../src/components/actions/drag-confirm/drag-confirm.tsx) | Shared | field, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [floating-button-group](../src/components/actions/floating-button-group/floating-button-group.tsx) | Shared | floating glass, selection, row highlight | 6/6 | Pass | Pass | Pass |
| [hold-to-confirm](../src/components/actions/hold-to-confirm/hold-to-confirm.tsx) | Shared | control geometry, button, motion | 6/6 | Pass | Pass | Pass |
| [icon-morph](../src/components/actions/icon-morph/icon-morph.tsx) | Shared | motion | 6/6 | Pass | Pass | — |
| [quick-create](../src/components/actions/quick-create/quick-create.tsx) | Shared | floating glass, field, row highlight | 6/6 | Pass | Pass | — |
| [reactions](../src/components/actions/reactions/reactions.tsx) | Shared | floating glass, row highlight, panel geometry | 6/6 | Pass | Pass | — |
| [shortcut-sheet](../src/components/actions/shortcut-sheet/shortcut-sheet.tsx) | Local | Modal diffusion and solid fallback, Accent tint | 6/6 | Pass | Pass | — |
| [speed-dial](../src/components/actions/speed-dial/speed-dial.tsx) | Shared | floating glass, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [split-button](../src/components/actions/split-button/split-button.tsx) | Local | Reversible overlay timing | 6/6 | Pass | Pass | — |
| [success-burst](../src/components/actions/success-burst/success-burst.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | — |
| [swipe-actions](../src/components/actions/swipe-actions/swipe-actions.tsx) | Shared | floating glass, row highlight, panel geometry | 6/6 | Pass | Pass | — |
| [theme-switch](../src/components/actions/theme-switch/theme-switch.tsx) | Shared | elevation, button | 6/6 | Pass | Pass | Pass |
| [undo-history](../src/components/actions/undo-history/undo-history.tsx) | Shared | selection, row highlight, panel geometry | 6/6 | Pass | Pass | — |

## ai

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [agent-approvals](../src/blocks/ai/agent-approvals.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [agent-session](../src/blocks/ai/agent-session.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [answer-card](../src/blocks/ai/answer-card.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [assistant-panel](../src/blocks/ai/assistant-panel.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [call-insights](../src/blocks/ai/call-insights.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [chat-workspace](../src/blocks/ai/chat-workspace.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [document-extract](../src/blocks/ai/document-extract.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [eval-suite](../src/blocks/ai/eval-suite.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [feature-launch](../src/blocks/ai/feature-launch.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | — |
| [inline-ai-edit](../src/blocks/ai/inline-ai-edit.tsx) | Local | Shared card edge and resting shadow | 6/6 | Pass | Pass | — |
| [knowledge-base](../src/blocks/ai/knowledge-base.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [memory-review](../src/components/ai/memory-review/memory-review.tsx) | Shared | button, kit | 6/6 | Pass | Pass | — |
| [model-compare](../src/blocks/ai/model-compare.tsx) | Shared | field, chart palette, panel geometry | 6/6 | Pass | Pass | — |
| [model-picker](../src/blocks/ai/model-picker.tsx) | Local | Reversible overlay timing | 6/6 | Pass | Pass | — |
| [orchestration](../src/blocks/ai/orchestration.tsx) | Shared | row highlight, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [prompt-composer](../src/blocks/ai/prompt-composer.tsx) | Local | Reversible overlay timing, Accent tint | 6/6 | Pass | Pass | — |
| [prompt-lab](../src/blocks/ai/prompt-lab.tsx) | Shared | chart palette, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [prompt-variables](../src/components/ai/prompt-variables/prompt-variables.tsx) | Shared | kit | 6/6 | Pass | Pass | — |
| [response-versions](../src/components/ai/response-versions/response-versions.tsx) | Shared | button, kit | 6/6 | Pass | Pass | — |
| [scheduled-agents](../src/blocks/ai/scheduled-agents.tsx) | Shared | row highlight, chart palette, panel geometry | 6/6 | Pass | Pass | — |
| [smart-scheduler](../src/blocks/ai/smart-scheduler.tsx) | Shared | field, selection, panel geometry | 6/6 | Pass | Pass | — |
| [smart-search](../src/blocks/ai/smart-search.tsx) | Shared | row highlight, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [task-queue](../src/blocks/ai/task-queue.tsx) | Shared | field, panel geometry, control geometry | 6/6 | Pass | Pass | — |

## analytics

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [account-clusters](../src/blocks/analytics/account-clusters.tsx) | Shared | floating glass, row highlight, chart palette | 6/6 | Pass | Pass | — |
| [activity-surface](../src/blocks/analytics/activity-surface.tsx) | Shared | row highlight, display type, control geometry | 6/6 | Pass | Pass | — |
| [ai-insight-card](../src/blocks/analytics/ai-insight-card.tsx) | Shared | floating glass, row highlight, display type | 6/6 | Pass | Pass | — |
| [cohort-retention](../src/blocks/analytics/cohort-retention.tsx) | Local | Accent tint | 6/6 | Pass | Pass | — |
| [connected-scatter](../src/blocks/analytics/connected-scatter.tsx) | Shared | floating glass, display type, control geometry | 6/6 | Pass | Pass | — |
| [horizon-overview](../src/blocks/analytics/horizon-overview.tsx) | Shared | chart palette, display type, control geometry | 6/6 | Pass | Pass | — |
| [journey-flow](../src/blocks/analytics/journey-flow.tsx) | Shared | floating glass, row highlight, display type | 6/6 | Pass | Pass | — |
| [kpi-drilldown](../src/blocks/analytics/kpi-drilldown.tsx) | Shared | floating glass, display type, panel geometry | 6/6 | Pass | Pass | — |
| [metric-explorer](../src/blocks/analytics/metric-explorer.tsx) | Shared | display type, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [mrr-waterfall](../src/blocks/analytics/mrr-waterfall.tsx) | Shared | display type, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [org-zoom](../src/blocks/analytics/org-zoom.tsx) | Shared | display type, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [payments-globe](../src/blocks/analytics/payments-globe.tsx) | Shared | floating glass, row highlight, display type | 6/6 | Pass | Pass | — |
| [pivot-builder](../src/blocks/analytics/pivot-builder.tsx) | Shared | floating glass, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [region-map](../src/blocks/analytics/region-map.tsx) | Local | Accent tint | 6/6 | Pass | Pass | — |
| [regional-multiples](../src/blocks/analytics/regional-multiples.tsx) | Shared | chart palette, display type, panel geometry | 6/6 | Pass | Pass | — |
| [revenue-explorer](../src/blocks/analytics/revenue-explorer.tsx) | Shared | floating glass, chart palette, display type | 6/6 | Pass | Pass | — |
| [traffic-replay](../src/blocks/analytics/traffic-replay.tsx) | Shared | row highlight, chart palette, display type | 6/6 | Pass | Pass | — |

## authentication

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [login-centered](../src/blocks/authentication/login-centered/login-centered.tsx) | Local | Shared card edge and resting shadow | 6/6 | Pass | Pass | — |
| [login-split](../src/blocks/authentication/login-split.tsx) | Shared | display type, control geometry, button | 6/6 | Pass | Pass | — |
| [magic-link](../src/blocks/authentication/magic-link.tsx) | Shared | display type, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [otp-input](../src/blocks/authentication/otp-input/otp-input.tsx) | Shared | control geometry, motion | 6/6 | Pass | Pass | — |
| [signup-form](../src/blocks/authentication/signup-form/signup-form.tsx) | Shared | display type, panel geometry, button | 6/6 | Pass | Pass | — |
| [split-signup](../src/blocks/authentication/split-signup.tsx) | Shared | floating glass, display type, panel geometry | 6/6 | Pass | Pass | — |
| [two-factor-setup](../src/blocks/authentication/two-factor-setup.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |

## billing

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [billing-overview](../src/blocks/billing/billing-overview.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | — |
| [budget-variance](../src/blocks/billing/budget-variance.tsx) | Shared | row highlight, display type, panel geometry | 6/6 | Pass | Pass | — |
| [cancel-flow](../src/blocks/billing/cancel-flow.tsx) | Shared | selection, row highlight, display type | 6/6 | Pass | Pass | — |
| [order-summary](../src/blocks/billing/order-summary.tsx) | Shared | display type, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [pricing-calculator](../src/blocks/billing/pricing-calculator.tsx) | Shared | selection, display type, panel geometry | 6/6 | Pass | Pass | — |
| [seat-manager](../src/blocks/billing/seat-manager.tsx) | Local | Accent tint | 6/6 | Pass | Pass | — |
| [spend-alert](../src/blocks/billing/spend-alert.tsx) | Shared | display type, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [subscription-checkout](../src/blocks/billing/subscription-checkout.tsx) | Shared | display type, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [usage-billing](../src/blocks/billing/usage-billing.tsx) | Shared | floating glass, field, display type | 6/6 | Pass | Pass | — |
| [usage-forecast](../src/blocks/billing/usage-forecast.tsx) | Shared | floating glass, display type, panel geometry | 6/6 | Pass | Pass | — |
| [wallet-overview](../src/blocks/billing/wallet-overview.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |

## charts

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [activity-heatmap](../src/components/charts/activity-heatmap/activity-heatmap.tsx) | Shared | chart palette, display type, motion | 6/6 | Pass | Pass | — |
| [area-chart](../src/components/charts/area-chart/area-chart.tsx) | Shared | chart palette | 6/6 | Pass | Pass | — |
| [bar-chart](../src/components/charts/bar-chart/bar-chart.tsx) | Shared | chart palette, display type, control geometry | 6/6 | Pass | Pass | — |
| [brush-chart](../src/components/charts/brush-chart/brush-chart.tsx) | Shared | chart palette, control geometry, elevation | 6/6 | Pass | Pass | — |
| [candlestick-chart](../src/components/charts/candlestick-chart/candlestick-chart.tsx) | Shared | chart palette, motion | 6/6 | Pass | Pass | — |
| [chord-chart](../src/components/charts/chord-chart/chord-chart.tsx) | Shared | chart palette, control geometry, motion | 6/6 | Pass | Pass | — |
| [commit-graph](../src/components/charts/commit-graph/commit-graph.tsx) | Shared | chart palette, control geometry, kit | 6/6 | Pass | Pass | — |
| [comparison-chart](../src/components/charts/comparison-chart/comparison-chart.tsx) | Shared | chart palette, motion | 6/6 | Pass | Pass | — |
| [donut-chart](../src/components/charts/donut-chart/donut-chart.tsx) | Local | Rolling total scales with the space inside the ring | 6/6 | Pass | Pass | — |
| [funnel-chart](../src/components/charts/funnel-chart/funnel-chart.tsx) | Shared | chart palette, display type, control geometry | 6/6 | Pass | Pass | — |
| [gauge](../src/components/charts/gauge/gauge.tsx) | Shared | chart palette, display type, motion | 6/6 | Pass | Pass | — |
| [goal-rings](../src/components/charts/goal-rings/goal-rings.tsx) | Shared | selection, chart palette, display type | 6/6 | Pass | Pass | — |
| [heatmap-chart](../src/components/charts/heatmap-chart/heatmap-chart.tsx) | Shared | chart palette, control geometry | 6/6 | Pass | Pass | — |
| [horizon-chart](../src/components/charts/horizon-chart/horizon-chart.tsx) | Shared | chart palette, control geometry, motion | 6/6 | Pass | Pass | — |
| [job-monitor](../src/components/charts/job-monitor/job-monitor.tsx) | Shared | chart palette, control geometry, button | 6/6 | Pass | Pass | — |
| [line-chart](../src/components/charts/line-chart/line-chart.tsx) | Shared | chart palette, display type, motion | 6/6 | Pass | Pass | — |
| [model-benchmark](../src/components/charts/model-benchmark/model-benchmark.tsx) | Shared | chart palette, button, motion | 6/6 | Pass | Pass | — |
| [network-graph](../src/components/charts/network-graph/network-graph.tsx) | Shared | chart palette, elevation, button | 6/6 | Pass | Pass | — |
| [proportion-bar](../src/components/charts/proportion-bar/proportion-bar.tsx) | Shared | chart palette, control geometry, motion | 6/6 | Pass | Pass | — |
| [query-chart](../src/components/charts/query-chart/query-chart.tsx) | Shared | field, selection, chart palette | 6/6 | Pass | Pass | — |
| [radar-chart](../src/components/charts/radar-chart/radar-chart.tsx) | Shared | chart palette, motion | 6/6 | Pass | Pass | — |
| [radial-chart](../src/components/charts/radial-chart/radial-chart.tsx) | Local | Shared card edge and resting shadow | 6/6 | Pass | Pass | — |
| [radial-hierarchy](../src/components/charts/radial-hierarchy/radial-hierarchy.tsx) | Shared | chart palette, display type, control geometry | 6/6 | Pass | Pass | — |
| [ranking-race](../src/components/charts/ranking-race/ranking-race.tsx) | Shared | chart palette, display type, control geometry | 6/6 | Pass | Pass | — |
| [ridgeline](../src/components/charts/ridgeline/ridgeline.tsx) | Shared | chart palette, motion | 6/6 | Pass | Pass | — |
| [run-timeline](../src/components/charts/run-timeline/run-timeline.tsx) | Shared | chart palette, elevation, kit | 6/6 | Pass | Pass | — |
| [sankey-chart](../src/components/charts/sankey-chart/sankey-chart.tsx) | Shared | chart palette, motion | 6/6 | Pass | Pass | — |
| [scatter-chart](../src/components/charts/scatter-chart/scatter-chart.tsx) | Shared | chart palette | 6/6 | Pass | Pass | — |
| [slope-chart](../src/components/charts/slope-chart/slope-chart.tsx) | Shared | chart palette, motion | 6/6 | Pass | Pass | — |
| [small-multiples-chart](../src/components/charts/small-multiples-chart/small-multiples-chart.tsx) | Shared | chart palette, display type, control geometry | 6/6 | Pass | Pass | — |
| [sparkline](../src/components/charts/sparkline/sparkline.tsx) | Shared | chart palette, display type, kit | 6/6 | Pass | Pass | Pass |
| [stacked-bar-chart](../src/components/charts/stacked-bar-chart/stacked-bar-chart.tsx) | Shared | chart palette | 6/6 | Pass | Pass | — |
| [streamgraph](../src/components/charts/streamgraph/streamgraph.tsx) | Shared | chart palette, motion | 6/6 | Pass | Pass | — |
| [streaming-chart](../src/components/charts/streaming-chart/streaming-chart.tsx) | Shared | chart palette, control geometry, elevation | 6/6 | Pass | Pass | — |
| [swarm-plot](../src/components/charts/swarm-plot/swarm-plot.tsx) | Shared | chart palette, motion | 6/6 | Pass | Pass | — |
| [timeline-chart](../src/components/charts/timeline-chart/timeline-chart.tsx) | Shared | chart palette, control geometry | 6/6 | Pass | Pass | — |
| [trace-waterfall](../src/components/charts/trace-waterfall/trace-waterfall.tsx) | Shared | chart palette, control geometry, button | 6/6 | Pass | Pass | — |
| [treemap](../src/components/charts/treemap/treemap.tsx) | Shared | chart palette, button, motion | 6/6 | Pass | Pass | — |
| [waffle-chart](../src/components/charts/waffle-chart/waffle-chart.tsx) | Shared | chart palette, control geometry, motion | 6/6 | Pass | Pass | — |
| [waterfall-chart](../src/components/charts/waterfall-chart/waterfall-chart.tsx) | Shared | chart palette, kit, motion | 6/6 | Pass | Pass | — |

## crm

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [account-health](../src/blocks/crm/account-health.tsx) | Shared | display type, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [lead-scoring](../src/blocks/crm/lead-scoring.tsx) | Shared | row highlight, display type, panel geometry | 6/6 | Pass | Pass | — |

## dashboards

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [stat-row](../src/blocks/dashboards/stat-row.tsx) | Shared | display type, panel geometry, elevation | 6/6 | Pass | Pass | — |

## data-display

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [agent-handoffs](../src/components/data-display/agent-handoffs/agent-handoffs.tsx) | Shared | chart palette, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [agent-log](../src/components/data-display/agent-log/agent-log.tsx) | Local | Shared card edge and resting shadow | 6/6 | Pass | Pass | — |
| [animated-counter](../src/components/data-display/animated-counter/animated-counter.tsx) | Shared | display type, motion | 6/6 | Pass | Pass | — |
| [avatar](../src/components/data-display/avatar/avatar.tsx) | Local | Tokenized loading blur and subdued sample portraits | 6/6 | Pass | Pass | — |
| [avatar-group](../src/components/data-display/avatar-group/avatar-group.tsx) | Shared | floating glass, control geometry, elevation | 6/6 | Pass | Pass | — |
| [badge](../src/components/data-display/badge/badge.tsx) | Shared | button, motion | 6/6 | Pass | Pass | Pass |
| [batch-column](../src/components/data-display/batch-column/batch-column.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [cache-visualizer](../src/components/data-display/cache-visualizer/cache-visualizer.tsx) | Local | Shared card edge and resting shadow | 6/6 | Pass | Pass | — |
| [card](../src/components/data-display/card/card.tsx) | Local | Shared backdrop and close control materials | 6/6 | Pass | Pass | — |
| [card-stack](../src/components/data-display/card-stack/card-stack.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [carousel](../src/components/data-display/carousel/carousel.tsx) | Shared | panel geometry, button, motion | 6/6 | Pass | Pass | — |
| [chat-thread](../src/components/data-display/chat-thread/chat-thread.tsx) | Local | Accent tint | 6/6 | Pass | Pass | — |
| [citation-list](../src/components/data-display/citation-list/citation-list.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [code-block](../src/components/data-display/code-block/code-block.tsx) | Shared | panel geometry, button, motion | 6/6 | Pass | Pass | — |
| [diff-review](../src/components/data-display/diff-review/diff-review.tsx) | Local | Shared card edge and resting shadow | 6/6 | Pass | Pass | — |
| [filter-toolbar](../src/components/data-display/filter-toolbar/filter-toolbar.tsx) | Shared | floating glass, row highlight, panel geometry | 6/6 | Pass | Pass | — |
| [image-compare](../src/components/data-display/image-compare/image-compare.tsx) | Local | Floating labels respect reduced transparency | 6/6 | Pass | Pass | — |
| [invite-rewards](../src/components/data-display/invite-rewards/invite-rewards.tsx) | Local | Shared card edge and resting shadow, Status text contrast | 6/6 | Pass | Pass | — |
| [json-viewer](../src/components/data-display/json-viewer/json-viewer.tsx) | Shared | field, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [kanban](../src/components/data-display/kanban/kanban.tsx) | Local | Status text contrast, Accent tint | 6/6 | Pass | Pass | — |
| [kbd](../src/components/data-display/kbd/kbd.tsx) | Shared | theme and type | 6/6 | Pass | Pass | Pass |
| [live-count](../src/components/data-display/live-count/live-count.tsx) | Local | Shared card edge and resting shadow, Status text contrast | 6/6 | Pass | Pass | — |
| [live-presence](../src/components/data-display/live-presence/live-presence.tsx) | Local | Shared card edge and resting shadow | 6/6 | Pass | Pass | — |
| [metric-card](../src/components/data-display/metric-card/metric-card.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [model-spec](../src/components/data-display/model-spec/model-spec.tsx) | Local | Shared card edge and resting shadow | 6/6 | Pass | Pass | — |
| [pipeline-diagram](../src/components/data-display/pipeline-diagram/pipeline-diagram.tsx) | Shared | floating glass, display type, panel geometry | 6/6 | Pass | Pass | — |
| [plan-matrix](../src/components/data-display/plan-matrix/plan-matrix.tsx) | Local | Shorter travel on value changes | 6/6 | Pass | Pass | — |
| [record-table](../src/components/data-display/record-table/record-table.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [redaction-preview](../src/components/data-display/redaction-preview/redaction-preview.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [reorderable-list](../src/components/data-display/reorderable-list/reorderable-list.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [request-path](../src/components/data-display/request-path/request-path.tsx) | Shared | floating glass, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [secret-manager](../src/components/data-display/secret-manager/secret-manager.tsx) | Local | Status text contrast | 6/6 | Pass | Pass | — |
| [service-status](../src/components/data-display/service-status/service-status.tsx) | Local | Status text contrast, Accent tint | 6/6 | Pass | Pass | — |
| [sortable-data-table](../src/components/data-display/sortable-data-table/sortable-data-table.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [status-dot](../src/components/data-display/status-dot/status-dot.tsx) | Shared | motion | 6/6 | Pass | Pass | Pass |
| [stream-metrics](../src/components/data-display/stream-metrics/stream-metrics.tsx) | Local | Status text contrast, Accent tint | 6/6 | Pass | Pass | — |
| [task-plan](../src/components/data-display/task-plan/task-plan.tsx) | Shared | field, row highlight, panel geometry | 6/6 | Pass | Pass | — |
| [timeline](../src/components/data-display/timeline/timeline.tsx) | Shared | control geometry, motion | 6/6 | Pass | Pass | — |
| [token-budget](../src/components/data-display/token-budget/token-budget.tsx) | Local | Accent tint | 6/6 | Pass | Pass | — |
| [tool-step](../src/components/data-display/tool-step/tool-step.tsx) | Local | Status text contrast | 6/6 | Pass | Pass | — |
| [tree-table](../src/components/data-display/tree-table/tree-table.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [tree-view](../src/components/data-display/tree-view/tree-view.tsx) | Shared | row highlight, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [triage-lanes](../src/components/data-display/triage-lanes/triage-lanes.tsx) | Local | Status text contrast, Accent tint | 6/6 | Pass | Pass | — |
| [usage-estimator](../src/components/data-display/usage-estimator/usage-estimator.tsx) | Shared | selection, row highlight, chart palette | 6/6 | Pass | Pass | — |
| [virtual-list](../src/components/data-display/virtual-list/virtual-list.tsx) | Shared | row highlight, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [workflow-steps](../src/components/data-display/workflow-steps/workflow-steps.tsx) | Local | Status text contrast, Accent tint | 6/6 | Pass | Pass | — |

## developer

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [code-review](../src/blocks/developer/code-review.tsx) | Local | Shared card edge and resting shadow, Status text contrast | 6/6 | Pass | Pass | — |
| [mcp-servers](../src/blocks/developer/mcp-servers.tsx) | Shared | field, row highlight, chart palette | 6/6 | Pass | Pass | — |
| [status-page](../src/blocks/developer/status-page.tsx) | Local | Shared card edge and resting shadow | 6/6 | Pass | Pass | — |
| [webhook-console](../src/blocks/developer/webhook-console.tsx) | Local | Shared card edge and resting shadow, Status text contrast | 6/6 | Pass | Pass | — |
| [webhook-tester](../src/blocks/developer/webhook-tester.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |

## disclosure

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [accordion](../src/components/disclosure/accordion/accordion.tsx) | Shared | row highlight, panel geometry, elevation | 6/6 | Pass | Pass | Pass |
| [design-sync-card](../src/components/disclosure/design-sync-card/design-sync-card.tsx) | Shared | button | 6/6 | Pass | Pass | — |
| [expandable-card](../src/components/disclosure/expandable-card/expandable-card.tsx) | Local | Shared card edge and resting shadow | 6/6 | Pass | Pass | Pass |
| [expandable-screen](../src/components/disclosure/expandable-screen/expandable-screen.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | — |
| [expandable-text](../src/components/disclosure/expandable-text/expandable-text.tsx) | Shared | button, motion | 6/6 | Pass | Pass | — |
| [product-showcase-card](../src/components/disclosure/product-showcase-card/product-showcase-card.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [resizable-panels](../src/components/disclosure/resizable-panels/resizable-panels.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [scroll-area](../src/components/disclosure/scroll-area/scroll-area.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [tabs](../src/components/disclosure/tabs/tabs.tsx) | Local | Recessed track and floating selection | 6/6 | Pass | Pass | — |
| [weather-forecast-card](../src/components/disclosure/weather-forecast-card/weather-forecast-card.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |

## ecommerce

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [delivery-tracker](../src/blocks/ecommerce/delivery-tracker.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [plan-comparison](../src/blocks/ecommerce/plan-comparison/plan-comparison.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [seat-map](../src/blocks/ecommerce/seat-map.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |

## feedback

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [activity-popups](../src/components/feedback/activity-popups/activity-popups.tsx) | Shared | floating glass, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [alert](../src/components/feedback/alert/alert.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | Pass |
| [announcement-bar](../src/components/feedback/announcement-bar/announcement-bar.tsx) | Shared | control geometry, button, motion | 6/6 | Pass | Pass | Pass |
| [answer-rating](../src/components/feedback/answer-rating/answer-rating.tsx) | Shared | field, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [connection-banner](../src/components/feedback/connection-banner/connection-banner.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | — |
| [content-loader](../src/components/feedback/content-loader/content-loader.tsx) | Local | Shared focus blur | 6/6 | Pass | Pass | — |
| [cookie-consent](../src/components/feedback/cookie-consent/cookie-consent.tsx) | Shared | floating glass, elevation, button | 6/6 | Pass | Pass | — |
| [countdown](../src/components/feedback/countdown/countdown.tsx) | Shared | display type, motion | 6/6 | Pass | Pass | Pass |
| [empty-state](../src/components/feedback/empty-state/empty-state.tsx) | Shared | motion | 6/6 | Pass | Pass | Pass |
| [feedback-widget](../src/components/feedback/feedback-widget/feedback-widget.tsx) | Shared | floating glass, field, selection | 6/6 | Pass | Pass | — |
| [limit-upsell](../src/components/feedback/limit-upsell/limit-upsell.tsx) | Local | Status text contrast | 6/6 | Pass | Pass | — |
| [onboarding-checklist](../src/components/feedback/onboarding-checklist/onboarding-checklist.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | — |
| [progress](../src/components/feedback/progress/progress.tsx) | Shared | display type, motion | 6/6 | Pass | Pass | Pass |
| [save-status](../src/components/feedback/save-status/save-status.tsx) | Local | Status text contrast, Accent tint | 6/6 | Pass | Pass | — |
| [skeleton](../src/components/feedback/skeleton/skeleton.tsx) | Shared | control geometry, motion | 6/6 | Pass | Pass | Pass |
| [stepper](../src/components/feedback/stepper/stepper.tsx) | Shared | row highlight, control geometry, elevation | 6/6 | Pass | Pass | Pass |
| [toast](../src/components/feedback/toast/toast.tsx) | Shared | floating glass, panel geometry, elevation | 6/6 | Pass | Pass | Pass |
| [toast-stack](../src/components/feedback/toast-stack/toast-stack.tsx) | Shared | floating glass, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [trial-countdown](../src/components/feedback/trial-countdown/trial-countdown.tsx) | Local | Status text contrast, Accent tint | 6/6 | Pass | Pass | — |
| [undoable-list](../src/components/feedback/undoable-list/undoable-list.tsx) | Local | Status text contrast, Accent tint | 6/6 | Pass | Pass | — |
| [unsaved-bar](../src/components/feedback/unsaved-bar/unsaved-bar.tsx) | Shared | floating glass, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [usage-meter](../src/components/feedback/usage-meter/usage-meter.tsx) | Shared | display type, control geometry, motion | 6/6 | Pass | Pass | — |

## files

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [file-manager](../src/blocks/files/file-manager.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |

## inputs

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [avatar-uploader](../src/components/inputs/avatar-uploader/avatar-uploader.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | — |
| [billing-toggle](../src/components/inputs/billing-toggle/billing-toggle.tsx) | Shared | display type, motion | 6/6 | Pass | Pass | Pass |
| [calendar](../src/components/inputs/calendar/calendar.tsx) | Shared | selection, row highlight, control geometry | 6/6 | Pass | Pass | — |
| [checkbox](../src/components/inputs/checkbox/checkbox.tsx) | Shared | field, control geometry, elevation | 6/6 | Pass | Pass | — |
| [chip-group](../src/components/inputs/chip-group/chip-group.tsx) | Shared | motion | 6/6 | Pass | Pass | — |
| [code-editor](../src/components/inputs/code-editor/code-editor.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [color-picker](../src/components/inputs/color-picker/color-picker.tsx) | Shared | field, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [combobox](../src/components/inputs/combobox/combobox.tsx) | Shared | floating glass, field, row highlight | 6/6 | Pass | Pass | — |
| [date-picker](../src/components/inputs/date-picker/date-picker.tsx) | Shared | floating glass, field, panel geometry | 6/6 | Pass | Pass | — |
| [date-range-picker](../src/components/inputs/date-range-picker/date-range-picker.tsx) | Shared | floating glass, field, control geometry | 6/6 | Pass | Pass | — |
| [elastic-slider](../src/components/inputs/elastic-slider/elastic-slider.tsx) | Shared | elevation, motion | 6/6 | Pass | Pass | — |
| [emoji-grid](../src/components/inputs/emoji-grid/emoji-grid.tsx) | Shared | field, selection, row highlight | 6/6 | Pass | Pass | — |
| [expanding-search](../src/components/inputs/expanding-search/expanding-search.tsx) | Shared | floating glass, field, panel geometry | 6/6 | Pass | Pass | — |
| [file-dropzone](../src/components/inputs/file-dropzone/file-dropzone.tsx) | Shared | panel geometry, control geometry, button | 6/6 | Pass | Pass | — |
| [filter-builder](../src/components/inputs/filter-builder/filter-builder.tsx) | Shared | field, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [form-field](../src/components/inputs/form-field/form-field.tsx) | Shared | field, control geometry, motion | 6/6 | Pass | Pass | — |
| [inline-edit](../src/components/inputs/inline-edit/inline-edit.tsx) | Shared | field, control geometry, button | 6/6 | Pass | Pass | Pass |
| [input](../src/components/inputs/input/input.tsx) | Shared | field, control geometry, motion | 6/6 | Pass | Pass | — |
| [input-group](../src/components/inputs/input-group/input-group.tsx) | Local | Accent tint, Shared portal layer | 6/6 | Pass | Pass | — |
| [link-preview](../src/components/inputs/link-preview/link-preview.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [mention-input](../src/components/inputs/mention-input/mention-input.tsx) | Shared | floating glass, field, panel geometry | 6/6 | Pass | Pass | — |
| [money-input](../src/components/inputs/money-input/money-input.tsx) | Shared | floating glass, field, display type | 6/6 | Pass | Pass | — |
| [morph-select](../src/components/inputs/morph-select/morph-select.tsx) | Shared | floating glass, row highlight, panel geometry | 6/6 | Pass | Pass | — |
| [multi-select](../src/components/inputs/multi-select/multi-select.tsx) | Shared | floating glass, field, row highlight | 6/6 | Pass | Pass | — |
| [number-field](../src/components/inputs/number-field/number-field.tsx) | Shared | field, control geometry, button | 6/6 | Pass | Pass | Pass |
| [password-field](../src/components/inputs/password-field/password-field.tsx) | Shared | field, control geometry, button | 6/6 | Pass | Pass | — |
| [password-strength](../src/components/inputs/password-strength/password-strength.tsx) | Shared | field, control geometry, button | 6/6 | Pass | Pass | — |
| [phone-input](../src/components/inputs/phone-input/phone-input.tsx) | Shared | floating glass, field, panel geometry | 6/6 | Pass | Pass | — |
| [precision-range](../src/components/inputs/precision-range/precision-range.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [promo-code](../src/components/inputs/promo-code/promo-code.tsx) | Shared | field, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [quantity-stepper](../src/components/inputs/quantity-stepper/quantity-stepper.tsx) | Shared | floating glass, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [radio-cards](../src/components/inputs/radio-cards/radio-cards.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | Pass |
| [radio-group](../src/components/inputs/radio-group/radio-group.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [range-histogram-slider](../src/components/inputs/range-histogram-slider/range-histogram-slider.tsx) | Shared | floating glass, control geometry, elevation | 6/6 | Pass | Pass | — |
| [rating](../src/components/inputs/rating/rating.tsx) | Shared | control geometry, motion | 6/6 | Pass | Pass | Pass |
| [rich-text-editor](../src/components/inputs/rich-text-editor/rich-text-editor.tsx) | Shared | floating glass, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [ruler-slider](../src/components/inputs/ruler-slider/ruler-slider.tsx) | Shared | field, panel geometry, motion | 6/6 | Pass | Pass | — |
| [scrub-input](../src/components/inputs/scrub-input/scrub-input.tsx) | Shared | floating glass, field, control geometry | 6/6 | Pass | Pass | Pass |
| [search-field](../src/components/inputs/search-field/search-field.tsx) | Shared | field, control geometry, button | 6/6 | Pass | Pass | — |
| [segmented-control](../src/components/inputs/segmented-control/segmented-control.tsx) | Local | Recessed track and floating selection | 6/6 | Pass | Pass | — |
| [select](../src/components/inputs/select/select.tsx) | Local | Reversible opening and closing, shared portal layer | 6/6 | Pass | Pass | Pass |
| [shortcut-recorder](../src/components/inputs/shortcut-recorder/shortcut-recorder.tsx) | Shared | field, control geometry, button | 6/6 | Pass | Pass | — |
| [signature-pad](../src/components/inputs/signature-pad/signature-pad.tsx) | Shared | panel geometry, button, motion | 6/6 | Pass | Pass | — |
| [slider](../src/components/inputs/slider/slider.tsx) | Shared | elevation, motion | 6/6 | Pass | Pass | — |
| [switch](../src/components/inputs/switch/switch.tsx) | Shared | field, elevation | 6/6 | Pass | Pass | — |
| [tag-input](../src/components/inputs/tag-input/tag-input.tsx) | Shared | field, control geometry, motion | 6/6 | Pass | Pass | — |
| [textarea](../src/components/inputs/textarea/textarea.tsx) | Shared | field, control geometry, motion | 6/6 | Pass | Pass | — |
| [time-picker](../src/components/inputs/time-picker/time-picker.tsx) | Shared | floating glass, field, row highlight | 6/6 | Pass | Pass | — |
| [time-window](../src/components/inputs/time-window/time-window.tsx) | Shared | display type, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [toggle-group](../src/components/inputs/toggle-group/toggle-group.tsx) | Local | Concentric selection and recessed track | 6/6 | Pass | Pass | — |
| [upload-queue](../src/components/inputs/upload-queue/upload-queue.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | — |
| [virtual-keyboard](../src/components/inputs/virtual-keyboard/virtual-keyboard.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [voice-input](../src/components/inputs/voice-input/voice-input.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [wheel-picker](../src/components/inputs/wheel-picker/wheel-picker.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |

## marketing

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [comparison-table](../src/blocks/marketing/comparison-table/comparison-table.tsx) | Local | Accent tint | 6/6 | Pass | Pass | — |
| [contact-section](../src/blocks/marketing/contact-section/contact-section.tsx) | Shared | row highlight, display type, panel geometry | 6/6 | Pass | Pass | Pass |
| [cta-section](../src/blocks/marketing/cta-section/cta-section.tsx) | Local | Shared focus blur on setup feedback | 6/6 | Pass | Pass | Pass |
| [customer-logos](../src/blocks/marketing/customer-logos.tsx) | Shared | row highlight, display type, panel geometry | 6/6 | Pass | Pass | — |
| [faq-section](../src/blocks/marketing/faq-section/faq-section.tsx) | Shared | row highlight, display type, panel geometry | 6/6 | Pass | Pass | Pass |
| [gallery-layouts](../src/blocks/marketing/gallery-layouts.tsx) | Shared | display type, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [layered-showcase](../src/blocks/marketing/layered-showcase.tsx) | Shared | floating glass, selection, display type | 6/6 | Pass | Pass | — |
| [logo-marquee](../src/blocks/marketing/logo-marquee/logo-marquee.tsx) | Shared | display type, panel geometry, button | 6/6 | Pass | Pass | Pass |
| [offices-map](../src/blocks/marketing/offices-map.tsx) | Shared | floating glass, display type, panel geometry | 6/6 | Pass | Pass | — |
| [product-turntable](../src/blocks/marketing/product-turntable.tsx) | Shared | display type, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [request-board](../src/blocks/marketing/request-board.tsx) | Shared | display type, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [scroll-statement](../src/blocks/marketing/scroll-statement.tsx) | Shared | display type, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [site-footer](../src/blocks/marketing/site-footer/site-footer.tsx) | Shared | display type, panel geometry, control geometry | 6/6 | Pass | Pass | Pass |
| [stats-band](../src/blocks/marketing/stats-band/stats-band.tsx) | Shared | display type, panel geometry, motion | 6/6 | Pass | Pass | Pass |
| [testimonial-stories](../src/blocks/marketing/testimonial-stories.tsx) | Shared | selection, display type, panel geometry | 6/6 | Pass | Pass | — |
| [voting-board](../src/blocks/marketing/voting-board.tsx) | Shared | display type, panel geometry, control geometry | 6/6 | Pass | Pass | — |

## monitoring

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [alert-rules](../src/blocks/monitoring/alert-rules.tsx) | Shared | floating glass, selection, row highlight | 6/6 | Pass | Pass | — |

## motion

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [dot-loader](../src/components/motion/dot-loader/dot-loader.tsx) | Shared | button, motion | 6/6 | Pass | Pass | Pass |
| [shape-loader](../src/components/motion/shape-loader/shape-loader.tsx) | Shared | button, motion | 6/6 | Pass | Pass | Pass |

## navigation

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [app-shell](../src/blocks/navigation/app-shell.tsx) | Shared | frosted surface, field, selection | 6/6 | Pass | Pass | — |
| [ask-palette](../src/components/navigation/ask-palette/ask-palette.tsx) | Local | Modal diffusion and solid fallback, Shared card edge and resting shadow | 6/6 | Pass | Pass | — |
| [breadcrumb](../src/components/navigation/breadcrumb/breadcrumb.tsx) | Local | Reversible overlay timing, Accent tint | 6/6 | Pass | Pass | Pass |
| [command-palette](../src/blocks/navigation/command-palette/command-palette.tsx) | Shared | floating glass, row highlight, panel geometry | 6/6 | Pass | Pass | — |
| [docs-sidebar](../src/blocks/navigation/docs-sidebar.tsx) | Shared | field, row highlight, display type | 6/6 | Pass | Pass | — |
| [file-explorer](../src/components/navigation/file-explorer/file-explorer.tsx) | Shared | field, selection, row highlight | 6/6 | Pass | Pass | — |
| [mail-sidebar](../src/blocks/navigation/mail-sidebar.tsx) | Shared | floating glass, row highlight, display type | 6/6 | Pass | Pass | — |
| [mobile-tab-bar](../src/components/navigation/mobile-tab-bar/mobile-tab-bar.tsx) | Shared | floating glass, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [page-header](../src/blocks/navigation/page-header/page-header.tsx) | Local | Reversible overlay timing | 6/6 | Pass | Pass | — |
| [pagination](../src/components/navigation/pagination/pagination.tsx) | Shared | selection, control geometry, elevation | 6/6 | Pass | Pass | — |
| [reading-outline](../src/components/navigation/reading-outline/reading-outline.tsx) | Shared | row highlight, display type, panel geometry | 6/6 | Pass | Pass | — |
| [selection-toolbar](../src/blocks/navigation/selection-toolbar.tsx) | Shared | floating glass, display type, panel geometry | 6/6 | Pass | Pass | — |
| [sidebar](../src/components/navigation/sidebar/sidebar.tsx) | Shared | selection, row highlight, chart palette | 6/6 | Pass | Pass | — |
| [sidebar-rail](../src/blocks/navigation/sidebar-rail.tsx) | Shared | display type | 6/6 | Pass | Pass | — |
| [sidebar-shell](../src/blocks/navigation/sidebar-shell.tsx) | Shared | row highlight, display type, panel geometry | 6/6 | Pass | Pass | — |
| [site-menu](../src/components/navigation/site-menu/site-menu.tsx) | Shared | floating glass, row highlight, display type | 6/6 | Pass | Pass | — |
| [step-rail](../src/components/navigation/step-rail/step-rail.tsx) | Shared | row highlight, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [workspace-sidebar](../src/blocks/navigation/workspace-sidebar.tsx) | Shared | row highlight, display type, panel geometry | 6/6 | Pass | Pass | — |
| [workspace-switcher](../src/components/navigation/workspace-switcher/workspace-switcher.tsx) | Shared | floating glass, field, row highlight | 6/6 | Pass | Pass | — |

## notifications

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [activity-feed](../src/blocks/notifications/activity-feed.tsx) | Local | Shared card edge and resting shadow, Status text contrast | 6/6 | Pass | Pass | — |

## onboarding

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [empty-states](../src/blocks/onboarding/empty-states/empty-states.tsx) | Shared | panel geometry, button, motion | 6/6 | Pass | Pass | — |
| [import-wizard](../src/blocks/onboarding/import-wizard.tsx) | Shared | field, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [multi-step-form](../src/blocks/onboarding/multi-step-form.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | — |
| [onboarding-card](../src/blocks/onboarding/onboarding-card.tsx) | Shared | selection, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [onboarding-survey](../src/blocks/onboarding/onboarding-survey.tsx) | Shared | row highlight, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [onboarding-tour](../src/blocks/onboarding/onboarding-tour.tsx) | Shared | floating glass, row highlight, panel geometry | 6/6 | Pass | Pass | — |

## overlays

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [access-panel](../src/components/overlays/access-panel/access-panel.tsx) | Shared | floating glass, field, selection | 6/6 | Pass | Pass | — |
| [bottom-sheet](../src/components/overlays/bottom-sheet/bottom-sheet.tsx) | Local | Modal diffusion and solid fallback | 6/6 | Pass | Pass | — |
| [context-menu](../src/components/overlays/context-menu/context-menu.tsx) | Shared | floating glass, row highlight, panel geometry | 6/6 | Pass | Pass | — |
| [dialog](../src/components/overlays/dialog/dialog.tsx) | Local | Shorter focus pull and shared scrim filter | 6/6 | Pass | Pass | — |
| [drawer](../src/components/overlays/drawer/drawer.tsx) | Local | Modal diffusion and solid fallback | 6/6 | Pass | Pass | — |
| [dropdown-menu](../src/components/overlays/dropdown-menu/dropdown-menu.tsx) | Local | Reversible overlay timing | 6/6 | Pass | Pass | — |
| [hover-card](../src/components/overlays/hover-card/hover-card.tsx) | Shared | floating glass, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [inline-confirm](../src/components/overlays/inline-confirm/inline-confirm.tsx) | Shared | floating glass, field, panel geometry | 6/6 | Pass | Pass | — |
| [nested-sheets](../src/components/overlays/nested-sheets/nested-sheets.tsx) | Shared | frosted surface, field, panel geometry | 6/6 | Pass | Pass | — |
| [popover](../src/components/overlays/popover/popover.tsx) | Local | Reversible overlay timing | 6/6 | Pass | Pass | — |
| [share-panel](../src/components/overlays/share-panel/share-panel.tsx) | Shared | floating glass, row highlight, panel geometry | 6/6 | Pass | Pass | — |
| [tooltip](../src/components/overlays/tooltip/tooltip.tsx) | Shared | floating glass, control geometry, elevation | 6/6 | Pass | Pass | — |
| [user-menu](../src/components/overlays/user-menu/user-menu.tsx) | Shared | floating glass, selection, row highlight | 6/6 | Pass | Pass | — |

## projects

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [goal-tracker](../src/blocks/projects/goal-tracker.tsx) | Local | Shared card edge and resting shadow, Status text contrast | 6/6 | Pass | Pass | — |
| [release-readiness](../src/blocks/projects/release-readiness.tsx) | Local | Shared card edge and resting shadow | 6/6 | Pass | Pass | — |

## screens

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [crm-contacts](../src/blocks/screens/crm-contacts.tsx) | Shared | button, kit, motion | 6/6 | Pass | Pass | — |
| [docs-site](../src/blocks/screens/docs-site.tsx) | Shared | panel geometry, button, motion | 6/6 | Pass | Pass | — |
| [gantt-timeline](../src/blocks/screens/gantt-timeline.tsx) | Shared | display type, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [help-center](../src/blocks/screens/help-center.tsx) | Shared | row highlight, chart palette, panel geometry | 6/6 | Pass | Pass | — |
| [inbox-triage](../src/blocks/screens/inbox-triage.tsx) | Shared | row highlight, chart palette, display type | 6/6 | Pass | Pass | — |
| [invoice-studio](../src/blocks/screens/invoice-studio.tsx) | Shared | field, selection, row highlight | 6/6 | Pass | Pass | — |
| [kanban-board](../src/blocks/screens/kanban-board.tsx) | Shared | field, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [market-terminal](../src/blocks/screens/market-terminal.tsx) | Shared | row highlight, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [metrics-dashboard](../src/blocks/screens/metrics-dashboard.tsx) | Local | Shared card edge and resting shadow, Accent tint | 6/6 | Pass | Pass | — |
| [month-calendar](../src/blocks/screens/month-calendar.tsx) | Shared | display type, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [product-listing](../src/blocks/screens/product-listing.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [project-board](../src/blocks/screens/project-board.tsx) | Shared | selection, row highlight, display type | 6/6 | Pass | Pass | — |
| [support-conversation](../src/blocks/screens/support-conversation.tsx) | Shared | row highlight, chart palette, display type | 6/6 | Pass | Pass | — |
| [team-directory](../src/blocks/screens/team-directory.tsx) | Shared | field, selection, display type | 6/6 | Pass | Pass | — |
| [week-calendar](../src/blocks/screens/week-calendar.tsx) | Shared | display type, panel geometry, control geometry | 6/6 | Pass | Pass | — |

## security

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [api-keys](../src/blocks/security/api-keys.tsx) | Shared | row highlight, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [domain-verify](../src/blocks/security/domain-verify.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [env-variables](../src/blocks/security/env-variables.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [roles-permissions](../src/blocks/security/roles-permissions.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [security-settings](../src/blocks/security/security-settings.tsx) | Shared | selection, panel geometry, control geometry | 6/6 | Pass | Pass | — |

## settings

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [notification-center](../src/blocks/settings/notification-center/notification-center.tsx) | Shared | floating glass, row highlight, panel geometry | 6/6 | Pass | Pass | — |
| [notification-preferences](../src/blocks/settings/notification-preferences.tsx) | Shared | floating glass, row highlight, panel geometry | 6/6 | Pass | Pass | — |
| [settings-search](../src/blocks/settings/settings-search.tsx) | Shared | floating glass, field, row highlight | 6/6 | Pass | Pass | — |

## special

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [agent-pill](../src/components/special/agent-pill/agent-pill.tsx) | Shared | elevation, button, motion | 6/6 | Pass | Pass | — |
| [assistant-character](../src/components/special/assistant-character/assistant-character.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | Pass |
| [audio-recorder](../src/components/special/audio-recorder/audio-recorder.tsx) | Shared | panel geometry, elevation, motion | 6/6 | Pass | Pass | — |
| [booking-flow](../src/components/special/booking-flow/booking-flow.tsx) | Shared | selection, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [code-diff-stepper](../src/components/special/code-diff-stepper/code-diff-stepper.tsx) | Local | Status text contrast, Accent tint | 6/6 | Pass | Pass | — |
| [collab-cursors](../src/components/special/collab-cursors/collab-cursors.tsx) | Shared | floating glass, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [depth-gallery](../src/components/special/depth-gallery/depth-gallery.tsx) | Shared | selection, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [file-folder](../src/components/special/file-folder/file-folder.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [generation-canvas](../src/components/special/generation-canvas/generation-canvas.tsx) | Local | Lens and image blur follow the motion scale | 6/6 | Pass | Pass | — |
| [integration-connect](../src/components/special/integration-connect/integration-connect.tsx) | Shared | row highlight, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [integration-ring](../src/components/special/integration-ring/integration-ring.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [media-player](../src/components/special/media-player/media-player.tsx) | Shared | floating glass, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [pan-board](../src/components/special/pan-board/pan-board.tsx) | Shared | floating glass, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [payment-cards](../src/components/special/payment-cards/payment-cards.tsx) | Shared | display type, panel geometry, control geometry | 6/6 | Pass | Pass | — |
| [pointer-gallery](../src/components/special/pointer-gallery/pointer-gallery.tsx) | Shared | chart palette, display type, panel geometry | 6/6 | Pass | Pass | — |
| [product-viewer](../src/components/special/product-viewer/product-viewer.tsx) | Shared | floating glass, selection, panel geometry | 6/6 | Pass | Pass | — |
| [pull-to-refresh](../src/components/special/pull-to-refresh/pull-to-refresh.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [quick-settings](../src/components/special/quick-settings/quick-settings.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [quickstart](../src/components/special/quickstart/quickstart.tsx) | Shared | selection, display type, panel geometry | 6/6 | Pass | Pass | — |
| [radial-menu](../src/components/special/radial-menu/radial-menu.tsx) | Shared | floating glass, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [sketch-board](../src/components/special/sketch-board/sketch-board.tsx) | Shared | floating glass, selection, panel geometry | 6/6 | Pass | Pass | — |
| [slot-text](../src/components/special/slot-text/slot-text.tsx) | Shared | motion | 6/6 | Pass | Pass | — |
| [spin-wheel](../src/components/special/spin-wheel/spin-wheel.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [spoiler](../src/components/special/spoiler/spoiler.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | — |
| [story-expander](../src/components/special/story-expander/story-expander.tsx) | Shared | floating glass, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [terminal](../src/components/special/terminal/terminal.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [ticket-stub](../src/components/special/ticket-stub/ticket-stub.tsx) | Shared | panel geometry, button, motion | 6/6 | Pass | Pass | — |
| [tilt-card](../src/components/special/tilt-card/tilt-card.tsx) | Local | Shared cast shadow blur | 6/6 | Pass | Pass | — |
| [timezone-planner](../src/components/special/timezone-planner/timezone-planner.tsx) | Shared | row highlight, panel geometry, elevation | 6/6 | Pass | Pass | — |
| [voice-session](../src/components/special/voice-session/voice-session.tsx) | Shared | panel geometry, elevation, motion | 6/6 | Pass | Pass | — |
| [zoom-lens](../src/components/special/zoom-lens/zoom-lens.tsx) | Shared | floating glass, panel geometry, elevation | 6/6 | Pass | Pass | — |

## support

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [support-widget](../src/blocks/support/support-widget.tsx) | Local | Shared card edge and resting shadow | 6/6 | Pass | Pass | — |

## team

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [invite-people](../src/blocks/team/invite-people.tsx) | Shared | floating glass, display type, panel geometry | 6/6 | Pass | Pass | — |
| [member-profile](../src/blocks/team/member-profile.tsx) | Shared | display type, panel geometry, button | 6/6 | Pass | Pass | — |
| [team-grid](../src/blocks/team/team-grid.tsx) | Shared | selection, display type, panel geometry | 6/6 | Pass | Pass | — |
| [team-members](../src/blocks/team/team-members.tsx) | Shared | field, display type, panel geometry | 6/6 | Pass | Pass | — |

## templates

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [admin-dashboard](../src/templates/admin-dashboard.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [ai-app](../src/templates/ai-app.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [analytics-platform](../src/templates/analytics-platform.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [commerce-platform](../src/templates/commerce-platform.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [crm-app](../src/templates/crm-app.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [developer-platform](../src/templates/developer-platform.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [docs-starter](../src/templates/docs-starter.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [marketing-site](../src/templates/marketing-site.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [portfolio-site](../src/templates/portfolio-site.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [productivity-workspace](../src/templates/productivity-workspace.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [saas-app](../src/templates/saas-app.tsx) | Shared | theme and type | 6/6 | Pass | Pass | — |
| [security-dashboard](../src/templates/security-dashboard.tsx) | Shared | kit | 6/6 | Pass | Pass | — |

## typography

| Item | Scope | Change or shared styles | Captures | Sweep | Interaction | Variants |
| --- | --- | --- | --- | --- | --- | --- |
| [in-view-title](../src/components/typography/in-view-title/in-view-title.tsx) | Shared | motion | 6/6 | Pass | Pass | — |
| [inline-translate](../src/components/typography/inline-translate/inline-translate.tsx) | Shared | panel geometry, control geometry, elevation | 6/6 | Pass | Pass | — |
| [streaming-text](../src/components/typography/streaming-text/streaming-text.tsx) | Shared | panel geometry, elevation, button | 6/6 | Pass | Pass | — |
| [text-morph](../src/components/typography/text-morph/text-morph.tsx) | Local | Shared glyph blur with the original directional motion | 6/6 | Pass | Pass | — |
| [text-reveal](../src/components/typography/text-reveal/text-reveal.tsx) | Shared | motion | 6/6 | Pass | Pass | — |
| [text-shimmer](../src/components/typography/text-shimmer/text-shimmer.tsx) | Shared | motion | 6/6 | Pass | Pass | — |
| [wave-text](../src/components/typography/wave-text/wave-text.tsx) | Shared | motion | 6/6 | Pass | Pass | Pass |
