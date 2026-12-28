import { CacheVisualizer, type PromptCacheRequest } from './cache-visualizer'
import d from './cache-visualizer-demo.module.css'

const requests: PromptCacheRequest[] = [
  { message: 'What time is low water at the quay on Saturday?', tokens: 210 },
  { message: 'Who is rostered on the rescue boat on Sunday morning?', tokens: 260, gap: 28 },
  { message: 'Which evenings this month have a high tide after nine?', tokens: 340, gap: 61 },
]

/** A paused cache explainer inside a harbour operations briefing. */
export function CacheVisualizerDemo() {
  return (
    <div className={d.scene}>
      <header className={d.context}>
        <div className={d.contextText}>
          <h2 className={d.title}>Rescue boat briefing costs</h2>
          <p className={d.meta}>Harbour training assistant · illustrative input prices</p>
        </div>
        <dl className={d.facts} aria-label="Cache facts">
          <div><dt>Shared prefix</dt><dd>43K tokens</dd></div>
          <div><dt>Cache lifetime</dt><dd>4 minutes</dd></div>
        </dl>
      </header>
      <CacheVisualizer requests={requests} autoPlay={false} loop={false} />
      <p className={d.note}>Illustrative figures. Use the playback controls to send the remaining question.</p>
    </div>
  )
}
