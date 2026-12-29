/** The input-group demo: a settings panel whose fields combine the group's addons, selects, buttons and key hints. */
import { iconSize } from '../design-system/tokens/tokens'
import { useRef, useState, type ComponentType, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Eye, EyeOff, KeyRound, Search, X } from 'lucide-react'
import { collapse } from '../design-system/motion/presets'
import { Button } from '../components/actions/button/button'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupCopyButton, InputGroupInput, InputGroupKbd, InputGroupSelect } from '../components/inputs/input-group/input-group'
import { Center, Muted, Surface } from './stage'
import d from './demo-imports.module.css'

const SAMPLE_KEY = 'sk_test_9d27b4e1c05a8f62'
const symbols: Record<string, string> = { usd: '$', eur: '€', gbp: '£' }
const later = (ms = 900) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** One settings panel whose search field filters its own sections, the way a real settings search does. */
function InputGroupDemo() {
  const searchRef = useRef<HTMLInputElement>(null)
  const [protocol, setProtocol] = useState('https')
  const [site, setSite] = useState('northwind.studio')
  const [currency, setCurrency] = useState('usd')
  const [amount, setAmount] = useState('4,800.00')
  const [query, setQuery] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle')
  const masked = `sk_${'•'.repeat(4)}${SAMPLE_KEY.slice(-4)}`
  const q = query.trim().toLowerCase()
  const show = (keywords: string) => !q || keywords.includes(q)
  const sections = [show('website domain url link site public'), show('monthly budget amount currency spend'), show('api key secret token access')]
  const save = () => {
    setStatus('loading')
    void later(1000).then(() => setStatus('success')).then(() => later(1600)).then(() => setStatus('idle'))
  }
  const section = (key: string, visible: boolean, children: React.ReactNode) => (
    <AnimatePresence initial={false}>
      {visible && <motion.div key={key} className={d.slot} {...collapse}><div className={d.field}>{children}</div></motion.div>}
    </AnimatePresence>
  )
  return (
    <Center width="md">
      <Surface width="md" className={d.card}>
        <div
          className={d.stack}
          onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus() }
          }}
        >
          <h2 className={d.heading}>Workspace settings</h2>
          <InputGroup>
            <InputGroupAddon><Search size={iconSize.md} aria-hidden="true" /></InputGroupAddon>
            <InputGroupInput aria-label="Search settings" ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search settings" />
            {query
              ? <InputGroupButton iconOnly aria-label="Clear search" onClick={() => { setQuery(''); searchRef.current?.focus() }}><X size={iconSize.sm} /></InputGroupButton>
              : <InputGroupAddon><InputGroupKbd>Ctrl K</InputGroupKbd></InputGroupAddon>}
          </InputGroup>
          {section('site', sections[0]!, <>
            <label className={d.label} htmlFor="ig-site">Website</label>
            <InputGroup>
              <InputGroupSelect aria-label="Protocol" value={protocol} onValueChange={setProtocol} options={[{ value: 'https', label: 'https://' }, { value: 'http', label: 'http://' }]} />
              <InputGroupInput id="ig-site" value={site} onChange={(e) => setSite(e.target.value)} placeholder="yourcompany.com" />
            </InputGroup>
          </>)}
          {section('budget', sections[1]!, <>
            <label className={d.label} htmlFor="ig-amount">Monthly budget</label>
            <InputGroup>
              <InputGroupAddon>{symbols[currency]}</InputGroupAddon>
              <InputGroupInput id="ig-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
              <InputGroupSelect aria-label="Currency" value={currency} onValueChange={setCurrency} options={[{ value: 'usd', label: 'US dollar', short: 'USD' }, { value: 'eur', label: 'Euro', short: 'EUR' }, { value: 'gbp', label: 'British pound', short: 'GBP' }]} />
            </InputGroup>
          </>)}
          {section('key', sections[2]!, <>
            <label className={d.label} htmlFor="ig-key">API key</label>
            <InputGroup>
              <InputGroupAddon><KeyRound size={iconSize.md} aria-hidden="true" /></InputGroupAddon>
              <InputGroupInput id="ig-key" className={d.mono} readOnly value={revealed ? SAMPLE_KEY : masked} />
              <InputGroupButton iconOnly aria-label={revealed ? 'Hide key' : 'Reveal key'} aria-pressed={revealed} onClick={() => setRevealed((r) => !r)}>
                {revealed ? <EyeOff size={iconSize.md} /> : <Eye size={iconSize.md} />}
              </InputGroupButton>
              <InputGroupCopyButton value={() => SAMPLE_KEY} />
            </InputGroup>
          </>)}
          {q && !sections.some(Boolean) && <p className={d.hint}>No settings match “{query.trim()}”.</p>}
        </div>
        <Button className={d.save} status={status} successLabel="Saved" onClick={save}>Save changes</Button>
      </Surface>
      <Muted>Sample settings. Nothing is saved.</Muted>
    </Center>
  )
}

export const inputDemos: Record<string, ComponentType> = {
  'input-group': InputGroupDemo,
}
