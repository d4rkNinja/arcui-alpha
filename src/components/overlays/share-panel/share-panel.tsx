'use client'
import { Link2, Mail, MessageSquare } from 'lucide-react'
import { useState } from 'react'
import { kit, Panel, Pill, Row } from '../../kit/kit'
import { CopyButton } from '../../actions/copy-button/copy-button'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Popover, PopoverContent, PopoverTrigger } from '../popover/popover'

const channels = [['Email', Mail], ['Chat', MessageSquare], ['Embed', Link2]] as const

/** A share button opening link, access level and channels in one panel. */
export function SharePanel({ url = 'https://example.com/r/q3', people = ['Ana', 'Marc', 'Ines'] }: { url?: string; people?: string[] }) {
  const [access, setAccess] = useState('team')
  const [sent, setSent] = useState<string[]>([])
  return (
    <Popover>
      <PopoverTrigger asChild><Button variant="secondary">Share</Button></PopoverTrigger>
      <PopoverContent aria-label="Share options">
        <Panel title="Share report" style={{ border: 0, padding: 0, boxShadow: 'none' }}>
          <SegmentedControl label="Who can open" value={access} onValueChange={setAccess} options={[{ value: 'team', label: 'Team' }, { value: 'link', label: 'Anyone' }, { value: 'me', label: 'Only me' }]} />
          <Row between><span className={`${kit.mono} ${kit.truncate}`}>{url}</span><CopyButton value={url} /></Row>
          <Row wrap>{channels.map(([name, Icon]) => <Button key={name} size="sm" variant="secondary" disabled={access === 'me'} onClick={() => setSent((s) => [...new Set([...s, name])])}><Icon size={14} aria-hidden="true" /> {name}</Button>)}</Row>
          <Row wrap>{people.map((p) => <button key={p} type="button" className={kit.bare} aria-pressed={sent.includes(p)} onClick={() => setSent((s) => [...new Set([...s, p])])}><Pill tone={sent.includes(p) ? 'success' : 'neutral'}>{sent.includes(p) ? `Sent to ${p}` : p}</Pill></button>)}</Row>
        </Panel>
      </PopoverContent>
    </Popover>
  )
}
