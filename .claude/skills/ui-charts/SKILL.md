---
name: ui-charts
description: Choose and configure accurate, accessible animated charts from @ui-system. Loaded by ui-system for data visualisation.
---

# Charts

| Question | Item |
| --- | --- |
| Trend | `area-chart`, `line-chart`, `sparkline`, `streaming-chart` |
| Compare categories | `bar-chart`, `stacked-bar-chart`, `comparison-chart`, `slope-chart`, `ranking-race` |
| Part of a whole | `donut-chart`, `proportion-bar`, `waffle-chart`, `treemap`, `radial-hierarchy` |
| Change bridge / funnel | `waterfall-chart`, `funnel-chart` |
| Distribution | `swarm-plot`, `ridgeline`, `scatter-chart`, `heatmap-chart`, `activity-heatmap` |
| Flow and relations | `sankey-chart`, `chord-chart`, `network-graph` |
| Many series | `horizon-chart`, `small-multiples-chart`, `streamgraph` |
| Finance, time, profile | `candlestick-chart`, `timeline-chart`, `radar-chart`, `radial-chart`, `gauge`, `goal-rings` |

Exact props and data shapes: `ui-catalog-components/references/<id>.md`.

## Rules

- `CartesianChart` (chart-core) gives crosshair, legend filtering, zoom, selection, keyboard access and a screen reader table. Wrap related charts in `ChartSync` to share the crosshair.
- Lead with the number that answers the question, then the chart.
- Never truncate a bar axis. Use `--series-1` to `--series-4`; they follow the accent. Label series; do not rely on colour.
- Give the chart a loading and an empty state. Reserve its height so nothing shifts when data arrives.
- Tooltips and legends use the library's styles; do not draw your own.
- Pass real data through props. The defaults are sample data and must not ship.
