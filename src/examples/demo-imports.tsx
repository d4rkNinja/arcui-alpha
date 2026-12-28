/** The input-group demo: a settings panel whose fields combine the group's addons, selects, buttons and key hints. */
import { iconSize } from '../design-system/tokens/tokens'
import { useRef, useState, type ComponentType, type KeyboardEvent } from 'react'
import { Eye, EyeOff, KeyRound, Search, X } from 'lucide-react'
import { Button } from '../components/actions/button/button'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupCopyButton, InputGroupInput, InputGroupKbd, InputGroupSelect } from '../components/inputs/input-group/input-group'
import { Foot, Muted, Window } from './stage'
import d from './demo-imports.module.css'

const SAMPLE_KEY = 'sk_live_4f8a2c91d7be3f9a'
const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** One settings panel whose search field filters its own sections, the way a real settings search does. */
function InputGroupDemo() {
  const searchRef = useRef<HTMLInputElement>(null)
  const [protocol, setProtocol] = useState('https')
  const [site, setSite] = useState('arc.dev/pricing')
  const [currency, setCurrency] = useState('usd')
  const [amount, setAmount] = useState('1,250.00')
  const [query, setQuery] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle')
  const symbol = { usd: '$', eur: '€', gbp: '£' }[currency]
  const masked = `${SAMPLE_KEY.slice(0, 8)}${'•'.repeat(12)}${SAMPLE_KEY.slice(-4)}`
  const q = query.trim().toLowerCase()
  const show = (keywords: string) => !q || keywords.includes(q)
  const sections = [show('website domain url link site public'), show('payout amount currency payment price'), show('secret key api token access')]
  const save = () => {
    setStatus('loading')
    void later(1000).then(() => setStatus('success')).then(() => later(1600)).then(() => setStatus('idle'))
  }
  return (
    <Window title="Store settings" width="lg">
      <div
        className={d.stack}
        onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus() }
        }}
      >
        <InputGroup>
          <InputGroupAddon><Search size={iconSize.md} aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput aria-label="Search settings" ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search settings" />
          {query
            ? <InputGroupButton iconOnly aria-label="Clear search" onClick={() => { setQuery(''); searchRef.current?.focus() }}><X size={iconSize.sm} /></InputGroupButton>
            : <InputGroupAddon><InputGroupKbd>Ctrl K</InputGroupKbd></InputGroupAddon>}
        </InputGroup>
        {sections[0] && (
          <div className={d.field}>
            <label className={d.label} htmlFor="ig-site">Public website</label>
            <InputGroup>
              <InputGroupSelect aria-label="Protocol" value={protocol} onValueChange={setProtocol} options={[{ value: 'https', label: 'https://' }, { value: 'http', label: 'http://' }]} />
              <InputGroupInput id="ig-site" value={site} onChange={(e) => setSite(e.target.value)} placeholder="yourcompany.com" />
            </InputGroup>
            <p className={d.hint}>Links open at {protocol}://{site}</p>
          </div>
        )}
        {sections[1] && (
          <div className={d.field}>
            <label className={d.label} htmlFor="ig-amount">Payout amount</label>
            <InputGroup>
              <InputGroupAddon>{symbol}</InputGroupAddon>
              <InputGroupInput id="ig-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
              <InputGroupSelect aria-label="Currency" value={currency} onValueChange={setCurrency} options={[{ value: 'usd', label: 'US dollar', short: 'USD' }, { value: 'eur', label: 'Euro', short: 'EUR' }, { value: 'gbp', label: 'British pound', short: 'GBP' }]} />
            </InputGroup>
            <p className={d.hint}>Settled on the first of each month.</p>
          </div>
        )}
        {sections[2] && (
          <div className={d.field}>
            <label className={d.label} htmlFor="ig-key">Secret key</label>
            <InputGroup>
              <InputGroupAddon><KeyRound size={iconSize.md} aria-hidden="true" /></InputGroupAddon>
              <InputGroupInput id="ig-key" className={d.mono} readOnly value={revealed ? SAMPLE_KEY : masked} />
              <InputGroupButton iconOnly aria-label={revealed ? 'Hide key' : 'Reveal key'} aria-pressed={revealed} onClick={() => setRevealed((r) => !r)}>
                {revealed ? <EyeOff size={iconSize.md} /> : <Eye size={iconSize.md} />}
              </InputGroupButton>
              <InputGroupCopyButton value={() => SAMPLE_KEY} />
            </InputGroup>
            <p className={d.hint}>Sample key. Copy puts the full key on your clipboard.</p>
          </div>
        )}
        {q && !sections.some(Boolean) && <Muted>No settings match “{query.trim()}”.</Muted>}
      </div>
      <Foot>
        <Muted>Sample settings</Muted>
        <span data-push=""><Button status={status} successLabel="Saved" onClick={save}>Save changes</Button></span>
      </Foot>
    </Window>
  )
}

export const inputDemos: Record<string, ComponentType> = {
  'input-group': InputGroupDemo,
}
