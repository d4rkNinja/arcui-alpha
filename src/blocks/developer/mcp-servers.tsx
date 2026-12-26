'use client'
import { useState } from 'react'
import { Collapse, kit, Meter, Panel, Pill, Row, Swap } from '../../components/kit/kit'
import { Switch } from '../../components/inputs/switch/switch'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'

type Server = { name: string; url: string; on: boolean; tools: { name: string; tokens: number; on: boolean }[] }
const start: Server[] = [{ name: 'Docs', url: 'https://mcp.example.com/docs', on: true, tools: [{ name: 'search_docs', tokens: 900, on: true }, { name: 'read_page', tokens: 600, on: true }] }, { name: 'Tracker', url: 'https://mcp.example.com/tracker', on: false, tools: [{ name: 'list_issues', tokens: 700, on: true }, { name: 'create_issue', tokens: 1100, on: false }] }]

/** Configure MCP servers: connect, pause, toggle tools and see their context cost. */
export function McpServers() {
  const [servers, setServers] = useState(start)
  const [open, setOpen] = useState('Docs')
  const [url, setUrl] = useState('')
  const cost = servers.filter((s) => s.on).flatMap((s) => s.tools.filter((t) => t.on)).reduce((a, t) => a + t.tokens, 0)
  const patch = (name: string, next: Partial<Server>) => setServers(servers.map((s) => (s.name === name ? { ...s, ...next } : s)))
  const valid = /^https:\/\/\S+\.\S+/.test(url)
  return (
    <Panel title="MCP servers" description={<Swap id={cost}>{cost.toLocaleString('en-US')} tokens of tool context</Swap>}>
      <Meter label="Context used by tools" value={cost} max={8000} tone={cost > 6000 ? 'warning' : undefined} />
      {servers.map((s) => (
        <div key={s.name} className={kit.item} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <Row><button type="button" className={`${kit.bare} ${kit.grow}`} aria-expanded={open === s.name} onClick={() => setOpen(open === s.name ? '' : s.name)}>{s.name}<span className={`${kit.mono} ${kit.muted}`} style={{ display: 'block' }}>{s.url}</span></button><Pill tone={s.on ? 'success' : 'neutral'}>{s.on ? 'Connected' : 'Paused'}</Pill><Switch aria-label={`Enable ${s.name}`} checked={s.on} onCheckedChange={(on) => patch(s.name, { on })} /></Row>
          <Collapse open={open === s.name}>{s.tools.map((t) => <Row key={t.name} between><Switch label={t.name} checked={t.on} onCheckedChange={(on) => patch(s.name, { tools: s.tools.map((x) => (x.name === t.name ? { ...x, on } : x)) })} /><span className={kit.muted}>{t.tokens} tokens</span></Row>)}</Collapse>
        </div>
      ))}
      <form onSubmit={(e) => { e.preventDefault(); if (!valid) return; const name = new URL(url).pathname.split('/').filter(Boolean).pop() || new URL(url).hostname; if (!servers.some((s) => s.name === name)) setServers([...servers, { name, url, on: true, tools: [{ name: 'ping', tokens: 200, on: true }] }]); setUrl('') }}><Input label="Server URL" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /><Button type="submit" disabled={!valid}>Add server</Button></form>
    </Panel>
  )
}
