import { AgentLog } from './agent-log'
import d from './agent-log-demo.module.css'

/** The simulated run, large and on its own, so the stream, the folding rows and the run button are the whole demo. */
export function AgentLogDemo() {
  return (
    <div className={d.scene}>
      <AgentLog />
      <p className={d.note}>Simulated run. Nothing is queried or changed.</p>
    </div>
  )
}
