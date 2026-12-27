'use client'
import { AlertCircle, Check, Eye, Key as KeyRound, Pencil, Plus, Search, Trash2, Undo2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { Switch } from '../../components/inputs/switch/switch'
import { Roll, Shimmer, type Brand } from '../ai/agent-approvals-marks'
import { connectorArt, skeinEmpty, type ConnectorArt } from './mcp-servers-art'
import { Button } from '../../components/actions/button/button'
import { GlideHighlight } from '../../design-system/motion/indicator'
import s from './mcp-servers.module.css'

export type McpStatus = 'connected' | 'needs-auth' | 'error' | 'connecting'
export type McpPermission = 'ask' | 'allow-reads'

export interface McpTool {
  id: string
  /** The name the helper sees, set in the mono face. */
  name: string
  /** Read tools only look things up. Write tools change a record. */
  access: 'read' | 'write'
  /** Tokens the tool's definition takes up in context. */
  tokens: number
  enabled: boolean
}

export interface McpServer {
  id: string
  name: string
  /** Kept for older callers. The block draws its own marks and ignores it. */
  brand?: Brand
  /** Which of the block's drawings stands for this connector. */
  art?: ConnectorArt
  transport: 'remote' | 'local'
  endpoint?: string
  status: McpStatus
  /** Why the connector is in error. */
  error?: string
  permission?: McpPermission
  tools: McpTool[]
}

export interface McpDirectoryEntry {
  id: string
  name: string
  /** Kept for older callers. The block draws its own marks and ignores it. */
  brand?: Brand
  /** Which of the block's drawings stands for this connector. */
  art?: ConnectorArt
  /** One line about what the connector does. */
  description: string
  transport: 'remote' | 'local'
  endpoint?: string
  auth: 'oauth' | 'none'
  tools: McpTool[]
}

export interface McpConnectRequest {
  kind: 'directory' | 'url' | 'reconnect' | 'retry'
  serverId: string
  name: string
  transport: 'remote' | 'local'
  endpoint?: string
}

const tool = (name: string, access: 'read' | 'write', tokens: number, enabled = true): McpTool => ({ id: name, name, access, tokens, enabled })

/** Five sample connectors for a dye studio: three connected, one that needs sign in and one in error. */
export const sampleServers: McpServer[] = [
  { id: 'dye-lots', name: 'Dye lot ledger', art: 'vat', transport: 'remote', endpoint: 'https://hub.larkspur-dyeworks.example/lots/mcp', status: 'connected', permission: 'allow-reads', tools: [tool('find_lot', 'read', 380), tool('get_recipe', 'read', 310), tool('list_lots_by_colour', 'read', 420), tool('record_lot', 'write', 460), tool('retire_lot', 'write', 300, false)] },
  { id: 'pattern-shelf', name: 'Pattern shelf', art: 'needles', transport: 'remote', endpoint: 'https://hub.larkspur-dyeworks.example/patterns/mcp', status: 'connected', permission: 'ask', tools: [tool('search_patterns', 'read', 400), tool('get_pattern', 'read', 290), tool('estimate_yardage', 'read', 340), tool('save_pattern', 'write', 380, false), tool('annotate_pattern', 'write', 350, false)] },
  { id: 'fibre-mill', name: 'Fibre mill orders', art: 'fleece', transport: 'remote', endpoint: 'https://orders.eastfold-mill.example/mcp', status: 'needs-auth', tools: [] },
  { id: 'guild-hall', name: 'Guild hall rooms', art: 'calendar', transport: 'remote', endpoint: 'https://hub.larkspur-dyeworks.example/rooms/mcp', status: 'connected', permission: 'allow-reads', tools: [tool('list_workshops', 'read', 330), tool('check_room', 'read', 280), tool('book_room', 'write', 390), tool('cancel_booking', 'write', 300, false)] },
  { id: 'vat-sensors', name: 'Vat sensors', art: 'thermometer', transport: 'remote', endpoint: 'https://sensors.larkspur-dyeworks.example/mcp', status: 'error', error: 'The sensor hub closed the connection while listing tools.', tools: [] },
]

/** Connectors offered by Add connector. Names and descriptions are sample values. */
export const sampleDirectory: McpDirectoryEntry[] = [
  { id: 'fleece-auctions', name: 'Fleece auction board', art: 'fleece', description: 'See lots on offer and reserve a bid', transport: 'remote', endpoint: 'https://bids.highmoor-wool.example/mcp', auth: 'oauth', tools: [tool('list_auctions', 'read', 300), tool('get_lot_notes', 'read', 280), tool('place_bid', 'write', 420, false)] },
  { id: 'swatch-library', name: 'Swatch library', art: 'swatch', description: 'Match a colour to swatches kept on this computer', transport: 'local', auth: 'none', tools: [tool('match_swatch', 'read', 360), tool('list_swatches', 'read', 220), tool('add_swatch', 'write', 480, false)] },
  { id: 'parcel-desk', name: 'Parcel desk', art: 'parcel', description: 'Follow outgoing yarn parcels', transport: 'remote', endpoint: 'https://post.quillcross-couriers.example/mcp', auth: 'oauth', tools: [tool('track_parcel', 'read', 300), tool('list_parcels', 'read', 340), tool('print_label', 'write', 360, false)] },
  { id: 'workshop-signups', name: 'Workshop sign ups', art: 'spool', description: 'Read class lists and waiting lists', transport: 'remote', endpoint: 'https://hub.larkspur-dyeworks.example/signups/mcp', auth: 'oauth', tools: [tool('list_signups', 'read', 320), tool('get_waitlist', 'read', 380), tool('add_signup', 'write', 420, false)] },
]

const discovered = (name: string): McpTool[] => [tool(`list_${name.toLowerCase().replace(/\W+/g, '_')}`, 'read', 300), tool('get_item', 'read', 260), tool('update_item', 'write', 360, false)]
const k = (n: number) => (n < 1000 ? String(n) : `${(n / 1000).toFixed(1)}k`)
const kBudget = (n: number) => (n % 1000 === 0 ? `${n / 1000}k` : k(n))
const enabledOf = (server: McpServer) => (server.status === 'connected' ? server.tools.filter((t) => t.enabled) : [])
const costOf = (server: McpServer) => enabledOf(server).reduce((a, t) => a + t.tokens, 0)

type Panel =
  | { step: 'directory' }
  | { step: 'authorize'; entry: McpDirectoryEntry; kind: McpConnectRequest['kind']; reconnectId?: string }
  | { step: 'discover'; entry: McpDirectoryEntry; kind: McpConnectRequest['kind']; reconnectId?: string; found: McpTool[]; total: number; finished: boolean }
  | { step: 'failed'; entry: McpDirectoryEntry; kind: McpConnectRequest['kind']; reconnectId?: string; message: string }

function Mark({ art }: { art?: ConnectorArt }) {
  return <span className={s.mark} aria-hidden="true" dangerouslySetInnerHTML={{ __html: connectorArt[art ?? 'spool'] }} />
}

const statusInfo: Record<McpStatus, { label: string; icon: ReactNode }> = {
  connected: { label: 'Online', icon: <Check aria-hidden="true" /> },
  'needs-auth': { label: 'Sign in required', icon: <KeyRound aria-hidden="true" /> },
  error: { label: 'Not responding', icon: <AlertCircle aria-hidden="true" /> },
  connecting: { label: 'Connecting', icon: <span className={s.dotSpin} aria-hidden="true" /> },
}

export interface McpServersProps {
  /** The helper's connectors. Only enabled tools of connected connectors count toward context. */
  servers?: McpServer[]
  /** What Add connector offers. Entries already in the list read Added. */
  directory?: McpDirectoryEntry[]
  /** Tokens of context you are willing to spend on tool definitions. Past it the track rescales and the overflow turns amber. */
  budget?: number
  /** Always-on tools of the helper itself, counted toward the context total. */
  builtin?: { tools: number; tokens: number }
  /** Heading of the block. */
  title?: string
  /** The helper's name on the authorize step. */
  clientName?: string
  /** The signed in person shown on the authorize step. */
  account?: { name: string; email: string }
  /** Called when a tool is switched on or off. */
  onToggleTool?: (serverId: string, toolId: string, enabled: boolean) => void
  /** Called when a connector connects. Resolve with the tools it reported, or nothing to use the directory's. Reject to show the error with Try again. */
  onConnect?: (request: McpConnectRequest) => void | McpTool[] | Promise<void | McpTool[]>
  /** Called once a removal's undo window closes. */
  onRemove?: (serverId: string) => void
  /** Called when a connector's default for tool calls changes. */
  onPermissionChange?: (serverId: string, permission: McpPermission) => void
  /** Class on the root element. */
  className?: string
}

/** Manage the studio helper's connectors: a list on the left, the selected connector's tools on the right, and a context allowance at the foot. Simulated with sample data. */
export function McpServers({ servers: initial = sampleServers, directory = sampleDirectory, budget = 6000, builtin = { tools: 5, tokens: 1400 }, title = 'Studio connectors', clientName = 'Larkspur helper', account = { name: 'Wren Alderidge', email: 'wren@larkspur-dyeworks.example' }, onToggleTool, onConnect, onRemove, onPermissionChange, className }: McpServersProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const [servers, setServers] = useState(initial)
  const [sel, setSel] = useState<string | null>(initial[0]?.id ?? null)
  const [hover, setHover] = useState<string | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [query, setQuery] = useState('')
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  const [fresh, setFresh] = useState<string | null>(null)
  const [undo, setUndo] = useState<{ server: McpServer; index: number } | null>(null)
  const timers = useRef<number[]>([])
  const ticket = useRef(0)
  const undoTimer = useRef<number | undefined>(undefined)
  const seq = useRef(1)
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useEffect(() => () => { timers.current.forEach((id) => window.clearTimeout(id)); window.clearTimeout(undoTimer.current) }, [])

  const toolTotal = builtin.tools + servers.reduce((a, sv) => a + enabledOf(sv).length, 0)
  const tokenTotal = builtin.tokens + servers.reduce((a, sv) => a + costOf(sv), 0)
  const over = Math.max(0, tokenTotal - budget)
  const segments = [...servers.map((sv) => ({ id: sv.id, tokens: costOf(sv) })).filter((x) => x.tokens > 0), { id: 'builtin', tokens: builtin.tokens }]
  const activeId = hover ?? sel
  const current = servers.find((x) => x.id === sel) ?? null

  const patchServer = (id: string, p: Partial<McpServer>) => setServers((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const toggleTool = (server: McpServer, t: McpTool, enabled: boolean) => {
    patchServer(server.id, { tools: server.tools.map((x) => (x.id === t.id ? { ...x, enabled } : x)) })
    onToggleTool?.(server.id, t.id, enabled)
    setNote(`${t.name} ${enabled ? 'on' : 'off'}. ${k(tokenTotal + (enabled ? t.tokens : -t.tokens))} tokens of tool definitions.`)
  }

  const closePanel = (returnFocus = true) => {
    ticket.current += 1
    setPanel(null)
    setQuery('')
    setUrl('')
    if (returnFocus) requestAnimationFrame(() => opener.current?.focus())
  }
  const openPanel = () => { setPanel({ step: 'directory' }); requestAnimationFrame(() => search.current?.focus()) }
  const choose = (id: string) => {
    if (panel) closePanel(false)
    setSel(id)
  }

  const finishConnect = useCallback((entry: McpDirectoryEntry, reconnectId: string | undefined, tools: McpTool[]) => {
    if (reconnectId) {
      setServers((l) => l.map((x) => (x.id === reconnectId ? { ...x, status: 'connected', error: undefined, tools, permission: x.permission ?? 'ask' } : x)))
      setSel(reconnectId)
      setNote(`${entry.name} connected with ${tools.length} tools.`)
    } else {
      const id = `${entry.id}-${seq.current++}`
      setServers((l) => [{ id, name: entry.name, art: entry.art, brand: entry.brand, transport: entry.transport, endpoint: entry.endpoint, status: 'connected', permission: 'ask', tools }, ...l])
      setSel(id)
      setFresh(id)
      later(() => setFresh((f) => (f === id ? null : f)), 1600)
      setNote(`${entry.name} added with ${tools.length} tools. This preview simulates the connection.`)
    }
    ticket.current += 1
    setPanel(null)
    setQuery('')
    setUrl('')
    requestAnimationFrame(() => opener.current?.focus())
  }, [later])

  const discover = async (entry: McpDirectoryEntry, kind: McpConnectRequest['kind'], reconnectId?: string) => {
    const mine = ++ticket.current
    setPanel({ step: 'discover', entry, kind, reconnectId, found: [], total: 0, finished: false })
    let tools = entry.tools
    try {
      if (onConnect) {
        const got = await onConnect({ kind, serverId: reconnectId ?? entry.id, name: entry.name, transport: entry.transport, endpoint: entry.endpoint })
        if (got) tools = got
      } else {
        await new Promise<void>((resolve) => later(resolve, 600))
      }
    } catch (e) {
      if (mine !== ticket.current) return
      setPanel({ step: 'failed', entry, kind, reconnectId, message: e instanceof Error ? e.message : 'The connector did not answer.' })
      return
    }
    if (mine !== ticket.current) return
    setPanel({ step: 'discover', entry, kind, reconnectId, found: [], total: tools.length, finished: false })
    tools.forEach((_, i) => later(() => { if (mine === ticket.current) setPanel((cur) => (cur && cur.step === 'discover' ? { ...cur, found: tools.slice(0, i + 1) } : cur)) }, (i + 1) * 380))
    later(() => { if (mine === ticket.current) setPanel((cur) => (cur && cur.step === 'discover' ? { ...cur, finished: true } : cur)) }, (tools.length + 1) * 380)
    later(() => { if (mine === ticket.current) finishConnect(entry, reconnectId, tools) }, (tools.length + 2) * 380 + 300)
  }

  const pick = (entry: McpDirectoryEntry) => {
    if (servers.some((x) => x.id === entry.id || x.name === entry.name)) return
    if (entry.auth === 'oauth') setPanel({ step: 'authorize', entry, kind: 'directory' })
    else void discover(entry, 'directory')
  }
  const validUrl = /^https:\/\/[^\s/]+\.[^\s/]+/.test(url.trim())
  const connectUrl = () => {
    if (!validUrl) return
    const host = new URL(url.trim()).hostname.replace(/^(mcp|www|api|hub)\./, '').split('.')[0]
    void discover({ id: `url-${host}`, name: host.charAt(0).toUpperCase() + host.slice(1), art: 'spool', description: url.trim(), transport: 'remote', endpoint: url.trim(), auth: 'none', tools: discovered(host) }, 'url')
  }

  const signIn = (server: McpServer) => {
    setPanel({ step: 'authorize', kind: 'reconnect', reconnectId: server.id, entry: { id: server.id, name: server.name, art: server.art, brand: server.brand, description: '', transport: server.transport, endpoint: server.endpoint, auth: 'oauth', tools: server.tools.length ? server.tools : discovered(server.name) } })
  }
  const retry = async (server: McpServer) => {
    patchServer(server.id, { status: 'connecting' })
    let tools = server.tools.length ? server.tools : discovered(server.name)
    try {
      if (onConnect) { const got = await onConnect({ kind: 'retry', serverId: server.id, name: server.name, transport: server.transport, endpoint: server.endpoint }); if (got) tools = got }
      else await new Promise<void>((resolve) => later(resolve, 1100))
      patchServer(server.id, { status: 'connected', error: undefined, tools, permission: server.permission ?? 'ask' })
      setNote(`${server.name} connected with ${tools.length} tools.`)
    } catch (e) {
      patchServer(server.id, { status: 'error', error: e instanceof Error ? e.message : 'The connector did not answer.' })
      setNote(`${server.name} is still not responding.`)
    }
  }

  const remove = (server: McpServer) => {
    const index = servers.findIndex((x) => x.id === server.id)
    const rest = servers.filter((x) => x.id !== server.id)
    if (undo) onRemove?.(undo.server.id)
    setServers(rest)
    setUndo({ server, index })
    setSel(rest[Math.min(index, rest.length - 1)]?.id ?? null)
    setNote(`Removed ${server.name}. Press Control Z to undo.`)
    window.clearTimeout(undoTimer.current)
    undoTimer.current = window.setTimeout(() => { onRemove?.(server.id); setUndo(null) }, 6000)
  }
  const restore = () => {
    if (!undo) return
    window.clearTimeout(undoTimer.current)
    const { server, index } = undo
    setServers((l) => [...l.slice(0, index), server, ...l.slice(index)])
    setSel(server.id)
    setUndo(null)
    setNote(`Restored ${server.name}`)
  }

  const rowKey = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    const ids = servers.map((x) => x.id)
    const at = ids.indexOf(id)
    const to = e.key === 'ArrowDown' ? Math.min(ids.length - 1, at + 1) : e.key === 'ArrowUp' ? Math.max(0, at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    root.current?.querySelector<HTMLButtonElement>(`[data-toggle="${ids[to]}"]`)?.focus()
  }

  const onRootKey = (e: KeyboardEvent<HTMLElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && undo) { e.preventDefault(); restore() }
    if (panel && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePanel() }
  }

  const entries = directory.filter((d) => `${d.name} ${d.description}`.toLowerCase().includes(query.trim().toLowerCase()))
  const entryKey = (e: KeyboardEvent<HTMLElement>) => {
    const list = Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[data-entry]:not(:disabled)') ?? [])
    const at = list.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); (list[at + 1] ?? list[0])?.focus() }
    if (e.key === 'ArrowUp') { e.preventDefault(); if (at <= 0) search.current?.focus(); else list[at - 1]?.focus() }
  }

  const swap = reduced ? transitions.instant : transitions.enter
  const paneKey = panel ? `add-${panel.step}` : `server-${current?.id ?? 'none'}`

  const detail = (server: McpServer) => {
    const st = statusInfo[server.status]
    const on = enabledOf(server)
    const perm = server.permission ?? 'ask'
    const setPerm = (p: McpPermission) => { patchServer(server.id, { permission: p }); onPermissionChange?.(server.id, p) }
    return (
      <>
        <div className={s.paneHead}>
          <Mark art={server.art} />
          <div className={s.paneTitle}>
            <h4 className={s.paneName}>{server.name}</h4>
            <p className={s.paneMeta}>
              <span className={s.status} data-status={server.status}>{st.icon}{server.status === 'connecting' ? <Shimmer>Connecting</Shimmer> : st.label}</span>
              <span aria-hidden="true">·</span>
              <span>{server.transport === 'remote' ? 'Hosted online' : 'On this computer'}</span>
              {server.status === 'connected' && <><span aria-hidden="true">·</span><span><Roll value={on.length} /> of {server.tools.length} tools on</span></>}
            </p>
          </div>
          <div className={s.paneActions}>
            {server.status === 'needs-auth' && <Button type="button" variant="primary" size="sm" className={s.primary} onClick={() => signIn(server)}><KeyRound aria-hidden="true" />Sign in</Button>}
            {(server.status === 'error' || server.status === 'connecting') && <Button type="button" variant="primary" size="sm" className={s.primary} disabled={server.status === 'connecting'} onClick={() => void retry(server)}>Retry</Button>}
            <Button type="button" variant="ghost" size="sm" className={s.quiet} onClick={() => remove(server)}><Trash2 aria-hidden="true" />Remove</Button>
          </div>
        </div>
        {server.status === 'connected' ? (
          <>
            <div className={s.toolHead} aria-hidden="true"><span>Tool</span><span>Access</span><span className={s.num}>Weight</span><span /></div>
            <ul className={s.tools} aria-label={`${server.name} tools`}>
              {server.tools.map((t) => (
                <li key={t.id} className={s.tool} data-off={!t.enabled}>
                  <label className={s.toolName} htmlFor={`${uid}-${server.id}-${t.id}`}>{t.name}</label>
                  <span className={s.access} data-access={t.access}>{t.access === 'read' ? <Eye aria-hidden="true" /> : <Pencil aria-hidden="true" />}<span>{t.access === 'read' ? 'Read' : 'Write'}</span></span>
                  <span className={cx(s.tokens, s.num)}>{t.tokens}</span>
                  <Switch id={`${uid}-${server.id}-${t.id}`} aria-label={`${t.name}, ${t.access}, ${t.tokens} tokens`} checked={t.enabled} onCheckedChange={(v) => toggleTool(server, t, v)} />
                </li>
              ))}
            </ul>
            <div className={s.permRow}>
              <span className={s.permLabel} id={`${uid}-${server.id}-perm`}>When the helper calls a tool</span>
              <div className={s.perm} role="radiogroup" aria-labelledby={`${uid}-${server.id}-perm`}>
                {(['ask', 'allow-reads'] as McpPermission[]).map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={perm === p} tabIndex={perm === p ? 0 : -1} className={s.permOption}
                    onClick={() => setPerm(p)}
                    onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const next: McpPermission = p === 'ask' ? 'allow-reads' : 'ask'; setPerm(next); e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')[next === 'ask' ? 0 : 1]?.focus() } }}>
                    {p === 'ask' ? 'Ask me first' : 'Allow reads, ask for writes'}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className={s.problem}>
            <p className={s.problemText} role={server.status === 'error' ? 'alert' : undefined}>{server.status === 'needs-auth' ? 'Sign in to load the tools this connector offers.' : server.status === 'connecting' ? 'Waiting for the connector to answer.' : server.error ?? 'The connector did not answer.'}</p>
          </div>
        )}
        {server.endpoint && <p className={s.endpoint}>{server.endpoint}</p>}
      </>
    )
  }

  const adding = (p: Panel) => (
    <>
      <div className={s.paneHead}>
        {p.step !== 'directory' && <Mark art={p.entry.art} />}
        <div className={s.paneTitle}><h4 className={s.paneName} id={`${uid}-panel`}>{p.step === 'directory' ? 'Add a connector' : p.entry.name}</h4></div>
        <div className={s.paneActions}><Button type="button" variant="ghost" size="sm" iconOnly className={s.iconButton} aria-label="Close" onClick={() => closePanel()}><X aria-hidden="true" /></Button></div>
      </div>
      {p.step === 'directory' && (
        <div className={s.stepBody}>
          <label className={s.searchField}>
            <Search aria-hidden="true" />
            <span className={s.srOnly}>Search connectors</span>
            <input ref={search} type="search" placeholder="Search connectors" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); root.current?.querySelector<HTMLButtonElement>('[data-entry]:not(:disabled)')?.focus() } }} />
          </label>
          <ul className={s.entries} onKeyDown={entryKey}>
            <GlideHighlight hover="[data-glide-row]" className={s.glide} />
            {entries.map((d) => {
              const added = servers.some((x) => x.id === d.id || x.name === d.name)
              return (
                <li key={d.id}>
                  <button type="button" data-entry data-glide-row="" className={s.entry} disabled={added} onClick={() => pick(d)}>
                    <Mark art={d.art} />
                    <span className={s.entryText}><span className={s.entryName}>{d.name}</span><span className={s.entryDesc}>{d.description}</span></span>
                    <span className={s.entryTag}>{added ? 'Added' : d.transport === 'remote' ? 'Hosted online' : 'On this computer'}</span>
                  </button>
                </li>
              )
            })}
            {!entries.length && <li className={s.entryDesc}>No connector matches that search.</li>}
          </ul>
          <form className={s.urlForm} onSubmit={(e) => { e.preventDefault(); connectUrl() }}>
            <label className={s.urlLabel} htmlFor={`${uid}-url`}>Or paste a connector address</label>
            <div className={s.urlRow}>
              <input id={`${uid}-url`} className={s.urlInput} placeholder="https://hub.example.com/mcp" value={url} onChange={(e) => setUrl(e.target.value)} aria-invalid={url.length > 0 && !validUrl} />
              <Button variant="primary" size="sm" type="submit" className={s.primary} disabled={!validUrl}>Connect</Button>
            </div>
          </form>
        </div>
      )}
      {p.step === 'authorize' && (
        <div className={s.stepBody}>
          <p className={s.stepTitle}>{clientName} wants to connect to {p.entry.name}</p>
          <p className={s.entryDesc}>{account.name} ({account.email}) is signed in. The helper can use only the tools you leave switched on.</p>
          <p className={s.simulated}>This step is simulated. No account is contacted.</p>
          <div className={s.stepActions}>
            <Button type="button" variant="ghost" size="sm" className={s.quiet} onClick={() => closePanel()}>Cancel</Button>
            <Button type="button" variant="primary" size="sm" className={s.primary} autoFocus onClick={() => void discover(p.entry, p.kind, p.reconnectId)}>Allow access</Button>
          </div>
        </div>
      )}
      {p.step === 'discover' && (
        <div className={s.stepBody} aria-live="polite">
          <p className={s.stepTitle}>{p.finished ? `Found ${p.total} tools` : <Shimmer>Looking for tools</Shimmer>}</p>
          <ul className={s.found}>
            {p.found.map((t) => (
              <motion.li key={t.id} className={s.foundItem} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}><Check aria-hidden="true" /><span className={s.mono}>{t.name}</span><span className={s.entryDesc}>{t.access === 'read' ? 'Read' : 'Write'}</span></motion.li>
            ))}
          </ul>
        </div>
      )}
      {p.step === 'failed' && (
        <div className={s.stepBody}>
          <p className={s.stepTitle}><AlertCircle className={s.failIcon} aria-hidden="true" />Could not connect to {p.entry.name}</p>
          <p className={s.entryDesc} role="alert">{p.message}</p>
          <div className={s.stepActions}>
            <Button type="button" variant="ghost" size="sm" className={s.quiet} onClick={() => closePanel()}>Cancel</Button>
            <Button type="button" variant="primary" size="sm" className={s.primary} autoFocus onClick={() => void discover(p.entry, p.kind, p.reconnectId)}>Try again</Button>
          </div>
        </div>
      )}
    </>
  )

  return (
    <section ref={root} data-house className={cx(s.root, className)} aria-labelledby={`${uid}-title`} onKeyDown={onRootKey}>
      <header className={s.head}>
        <h3 id={`${uid}-title`} className={s.heading}>{title}</h3>
        <span className={s.headNote}><Roll value={servers.length} /> connectors</span>
        <span className={s.spacer} />
        <Button variant="secondary" size="sm" ref={opener} type="button" className={s.addButton} aria-expanded={Boolean(panel)} onClick={() => (panel ? closePanel() : openPanel())}><Plus aria-hidden="true" />Add connector</Button>
      </header>

      <div className={s.body}>
        <ul className={s.index} aria-label="Connectors">
          <GlideHighlight hover="[data-glide-row]" className={s.glide} />
          <AnimatePresence initial={false}>
            {servers.map((server, i) => {
              const picked = !panel && sel === server.id
              const st = statusInfo[server.status]
              const cost = costOf(server)
              return (
                <motion.li key={server.id} className={s.item} data-picked={picked} data-fresh={fresh === server.id} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse} onPointerEnter={() => setHover(server.id)} onPointerLeave={() => setHover(null)}>
                  <button type="button" data-toggle={server.id} data-glide-row="" className={s.row} aria-current={picked ? 'true' : undefined} aria-controls={`${uid}-pane`} onClick={() => choose(server.id)} onKeyDown={(e) => rowKey(e, server.id)} onFocus={() => setHover(server.id)} onBlur={() => setHover(null)}>
                    <span className={s.swatch} style={{ '--n': i } as CSSProperties} aria-hidden="true" />
                    <Mark art={server.art} />
                    <span className={s.info}>
                      <span className={s.name}>{server.name}</span>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span key={server.status} className={s.status} data-status={server.status} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>{st.icon}{server.status === 'connecting' ? <Shimmer>Connecting</Shimmer> : st.label}</motion.span>
                      </AnimatePresence>
                    </span>
                    {server.status === 'connected' && <span className={s.cost}><Roll value={k(cost)} /><span className={s.srOnly}> tokens</span></span>}
                  </button>
                </motion.li>
              )
            })}
          </AnimatePresence>
          {!servers.length && <li className={s.emptyItem}>No connectors yet.</li>}
        </ul>

        <div className={s.pane} id={`${uid}-pane`} role="region" aria-label={panel ? 'Add a connector' : current ? `${current.name} details` : 'Connector details'}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={paneKey} className={s.paneInner} initial={reduced ? false : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={swap}>
              {panel ? adding(panel) : current ? detail(current) : (
                <div className={s.empty}>
                  <span className={s.emptyArt} aria-hidden="true" dangerouslySetInnerHTML={{ __html: skeinEmpty }} />
                  <p className={s.emptyText}>Nothing connected. Add a connector to give the helper tools for the studio.</p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <footer className={s.foot}>
        <p className={s.summaryLine}>
          <strong><Roll value={toolTotal} /></strong> tools, <strong><Roll value={k(tokenTotal)} /></strong> of {kBudget(budget)} token allowance for tool definitions
          {over > 0 && <span className={s.over}><AlertCircle aria-hidden="true" />{k(over)} over the allowance</span>}
        </p>
        <div className={s.bar} role="meter" aria-label="Allowance taken by tool definitions" aria-valuemin={0} aria-valuemax={Math.max(budget, tokenTotal)} aria-valuenow={tokenTotal} aria-valuetext={`${tokenTotal.toLocaleString('en-US')} of ${budget.toLocaleString('en-US')} allowed tokens${over ? `, ${over.toLocaleString('en-US')} over` : ''}`}>
          {segments.map((seg) => {
            const at = servers.findIndex((x) => x.id === seg.id)
            return <motion.span key={seg.id} className={s.segment} style={{ '--n': at < 0 ? servers.length : at } as CSSProperties} data-dim={activeId !== null && activeId !== seg.id} data-over={over > 0} data-builtin={seg.id === 'builtin' || undefined} initial={false} animate={{ flexGrow: seg.tokens }} transition={reduced ? transitions.instant : transitions.collapse} />
          })}
          <motion.span className={s.rest} initial={false} animate={{ flexGrow: Math.max(0, budget - tokenTotal) }} transition={reduced ? transitions.instant : transitions.collapse} />
        </div>
        <AnimatePresence initial={false}>
          {undo && (
            <motion.p key="undo" className={s.undo} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
              Removed {undo.server.name}. <Button type="button" variant="ghost" size="xs" className={s.link} onClick={restore}><Undo2 aria-hidden="true" />Undo</Button>
            </motion.p>
          )}
        </AnimatePresence>
      </footer>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
