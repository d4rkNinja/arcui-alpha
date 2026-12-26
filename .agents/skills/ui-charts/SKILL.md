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

- `CartesianChart` (chart-core) gives crosshair, legend filtering, zoom, selection, keyboard and a screen reader table. Wrap related charts in `ChartSync` to share the crosshair.
- Never truncate a bar axis. Use `--series-1..4`. Label series; do not rely on colour.
- Pass real data through props; the defaults are sample data and must not ship.
