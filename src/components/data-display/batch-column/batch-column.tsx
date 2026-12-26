'use client'
import { useState } from 'react'
import { useInterval } from '../../../hooks/use-timers'
import { kit, Panel, Spinner, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** Run one instruction down every row; cells settle into a value or a retryable failure. */
export function BatchColumn({ rows = ['Northwind', 'Globex', 'Initech', 'Umbrella'], enrich = (name: string) => ({ value: `${name.length * 12} staff`, source: 'Sample registry', ok: name !== 'Initech' }) }: { rows?: string[]; enrich?: (row: string) => { value: string; source: string; ok: boolean } }) {
  const [done, setDone] = useState(-1)
  const [retried, setRetried] = useState<string[]>([])
  useInterval(() => setDone(done + 1), done >= 0 && done < rows.length ? 500 : null)
  return (
    <Panel title="Company size" actions={<Button size="sm" onClick={() => { setRetried([]); setDone(0) }}>Run column</Button>}>
      <div className={kit.scroll} tabIndex={0} role="region" aria-label="Enrichment table">
        <table className={kit.table}>
          <thead><tr><th scope="col">Company</th><th scope="col">Size</th><th scope="col">Source</th></tr></thead>
          <tbody>
            {rows.map((r, i) => {
              const res = enrich(r)
              const ok = res.ok || retried.includes(r)
              return (
                <tr key={r}>
                  <th scope="row">{r}</th>
                  <td aria-busy={done === i}>{i < done ? <Swap id={String(ok)}>{ok ? res.value : <Button size="sm" variant="ghost" onClick={() => setRetried([...retried, r])}>Failed, retry</Button>}</Swap> : done === i ? <Spinner /> : <span className={kit.muted}>Empty</span>}</td>
                  <td>{i < done && ok ? res.source : ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}
