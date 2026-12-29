import { CacheVisualizer } from './cache-visualizer'
import d from './cache-visualizer-demo.module.css'

/** The explainer on its own, playing through its sample requests. */
export function CacheVisualizerDemo() {
  return (
    <div className={d.scene}>
      <CacheVisualizer />
      <p className={d.note}>Simulated requests with illustrative prices and timings.</p>
    </div>
  )
}