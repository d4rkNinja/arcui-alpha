'use client'
import { useState } from 'react'
import { kit, Panel, Row, Swap, Step } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { CopyButton } from '../../actions/copy-button/copy-button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'

const snippets: Record<string, string[]> = {
  React: ['npm install @example/sdk', 'const client = createClient("KEY")', 'client.track("signed_up")'],
  Node: ['npm install @example/node', 'const client = new Client("KEY")', 'await client.track("signed_up")'],
  Python: ['pip install example-sdk', 'client = Client("KEY")', 'client.track("signed_up")'],
}
const titles = ['Install', 'Initialise', 'Send an event']

/** Framework tabs and numbered steps from install to first event. */
export function Quickstart({ code = snippets }: { code?: Record<string, string[]> }) {
  const [lang, setLang] = useState(Object.keys(code)[0])
  const [key, setKey] = useState('')
  const fill = (s: string) => s.replace('KEY', key || 'YOUR_API_KEY')
  return (
    <Panel title="Get started" actions={<Button size="sm" variant="secondary" onClick={() => setKey(`demo_${Math.random().toString(36).slice(2, 10)}`)}>Generate key</Button>}>
      <SegmentedControl label="Framework" value={lang} onValueChange={setLang} options={Object.keys(code).map((k) => ({ value: k, label: k }))} />
      <Step id={lang}>
        <ol className={kit.list}>
          {code[lang].map((s, i) => (
            <li key={i} className={kit.stack}>
              <Row between><span className={kit.heading}>{i + 1}. {titles[i]}</span><CopyButton value={fill(s)} /></Row>
              <pre className={kit.code} tabIndex={0} aria-label={titles[i]}><Swap id={fill(s)}>{fill(s)}</Swap></pre>
            </li>
          ))}
        </ol>
      </Step>
    </Panel>
  )
}
