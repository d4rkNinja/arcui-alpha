'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AlertCircle, Check, ChevronDown, Eye, KeyRound, LoaderCircle, Pencil, Plus, Search, Trash2, Undo2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { collapse, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { Switch } from '../../components/inputs/switch/switch'
import type { Brand } from '../ai/agent-approvals-marks'
import { connectorArt, skeinEmpty, type ConnectorArt } from './mcp-servers-art'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { InputGroup, InputGroupAddon, InputGroupInput } from '../../components/inputs/input-group/input-group'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import { InlineCounter } from '../../components/kit/kit'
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

/** Five sample servers: three connected, one that needs sign in and one in error. */
export const sampleServers: McpServer[] = [
  { id: 'code-host', name: 'Code host', art: 'code', transport: 'remote', endpoint: 'https://mcp.northwind.example/code', status: 'connected', permission: 'allow-reads', tools: [tool('search_code', 'read', 420), tool('get_file', 'read', 310), tool('list_pull_requests', 'read', 380), tool('create_pull_request', 'write', 640), tool('merge_pull_request', 'write', 360, false)] },
  { id: 'issue-tracker', name: 'Issue tracker', art: 'tickets', transport: 'remote', endpoint: 'https://mcp.northwind.example/issues', status: 'connected', permission: 'ask', tools: [tool('search_issues', 'read', 400), tool('get_issue', 'read', 290), tool('create_issue', 'write', 520), tool('close_issue', 'write', 240, false)] },
  { id: 'team-wiki', name: 'Team wiki', art: 'wiki', transport: 'remote', endpoint: 'https://mcp.northwind.example/wiki', status: 'needs-auth', tools: [] },
  { id: 'team-chat', name: 'Team chat', art: 'chat', transport: 'remote', endpoint: 'https://mcp.northwind.example/chat', status: 'connected', permission: 'allow-reads', tools: [tool('search_messages', 'read', 380), tool('read_thread', 'read', 280), tool('post_message', 'write', 390)] },
  { id: 'error-monitor', name: 'Error monitor', art: 'monitor', transport: 'remote', endpoint: 'https://mcp.northwind.example/errors', status: 'error', error: 'The server closed the connection while listing tools.', tools: [] },
]

/** Servers offered by Add server. Names and descriptions are sample values. */
export const sampleDirectory: McpDirectoryEntry[] = [
  { id: 'calendar', name: 'Calendar', art: 'calendar', description: 'Read and book meetings', transport: 'remote', endpoint: 'https://mcp.northwind.example/calendar', auth: 'oauth', tools: [tool('list_events', 'read', 300), tool('find_free_time', 'read', 280), tool('create_event', 'write', 420, false)] },
  { id: 'database', name: 'Database', art: 'database', description: 'Query a database on this computer', transport: 'local', auth: 'none', tools: [tool('run_query', 'read', 360), tool('list_tables', 'read', 220), tool('update_rows', 'write', 480, false)] },
  { id: 'payments', name: 'Payments', art: 'generic', description: 'Look up invoices and refunds', transport: 'remote', endpoint: 'https://mcp.northwind.example/payments', auth: 'oauth', tools: [tool('search_invoices', 'read', 340), tool('get_customer', 'read', 300), tool('issue_refund', 'write', 420, false)] },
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
  return <span className={s.mark} aria-hidden="true" dangerouslySetInnerHTML={{ __html: connectorArt[art ?? 'generic'] }} />
}

const statusLabel: Record<McpStatus, string> = { connected: 'Connected', 'needs-auth': 'Needs sign in', error: 'Error', connecting: 'Connecting' }

function Status({ status }: { status: McpStatus }) {
  const Icon = status === 'connected' ? Check : status === 'needs-auth' ? KeyRound : status === 'error' ? AlertCircle : LoaderCircle
  return (
    <span className={s.status} data-status={status}>
      <Icon size={iconSize.sm} className={status === 'connecting' ? s.spin : undefined} aria-hidden="true" />
      {statusLabel[status]}
    </span>
  )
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

/** Manage the MCP servers that give an agent its tools: what they cost in context, connecting, and switching single tools on or off. Simulated with sample data. */
export function McpServers({ servers: initial = sampleServers, directory = sampleDirectory, budget = 8000, builtin = { tools: 5, tokens: 1400 }, title = 'MCP servers', clientName = 'Northwind agent', account = { name: 'Sam Rivera', email: 'sam@northwind.example' }, onToggleTool, onConnect, onRemove, onPermissionChange, className }: McpServersProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const [servers, setServers] = useState(initial)
  const [sel, setSel] = useState<string | null>(null)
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
  const activeId = panel ? null : hover ?? sel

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
    setSel((open) => (open === id ? null : id))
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
      setPanel({ step: 'failed', entry, kind, reconnectId, message: e instanceof Error ? e.message : 'The server did not answer.' })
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
    root.current?.querySelector<HTMLButtonElement>(`[data-toggle="${server.id}"]`)?.focus()
    let tools = server.tools.length ? server.tools : discovered(server.name)
    try {
      if (onConnect) { const got = await onConnect({ kind: 'retry', serverId: server.id, name: server.name, transport: server.transport, endpoint: server.endpoint }); if (got) tools = got }
      else await new Promise<void>((resolve) => later(resolve, 1100))
      patchServer(server.id, { status: 'connected', error: undefined, tools, permission: server.permission ?? 'ask' })
      setNote(`${server.name} connected with ${tools.length} tools.`)
    } catch (e) {
      patchServer(server.id, { status: 'error', error: e instanceof Error ? e.message : 'The server did not answer.' })
      setNote(`${server.name} is still not responding.`)
    }
  }

  const remove = (server: McpServer) => {
    const index = servers.findIndex((x) => x.id === server.id)
    const rest = servers.filter((x) => x.id !== server.id)
    if (undo) onRemove?.(undo.server.id)
    setServers(rest)
    setUndo({ server, index })
    setSel(null)
    // The removed row takes focus with it, so hand it to a neighbour.
    requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>(`[data-toggle="${rest[Math.min(index, rest.length - 1)]?.id}"]`)?.focus())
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
    // The Undo button leaves with the notice, so focus goes to the restored row.
    requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>(`[data-toggle="${server.id}"]`)?.focus())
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

  const still = reduced ? transitions.instant : undefined
  const grow = { ...collapse, transition: still ?? collapse.transition }

  const detail = (server: McpServer) => {
    const perm = server.permission ?? 'ask'
    const setPerm = (p: McpPermission) => { patchServer(server.id, { permission: p }); onPermissionChange?.(server.id, p) }
    return (
      <div className={s.detail}>
        {server.status === 'connected' ? (
          <>
            <ul className={s.tools} aria-label={`${server.name} tools`}>
              {server.tools.map((t) => (
                <li key={t.id} className={s.tool} data-off={!t.enabled || undefined}>
                  <label className={s.toolName} htmlFor={`${uid}-${server.id}-${t.id}`}>{t.name}</label>
                  <span className={s.access} data-access={t.access}>{t.access === 'read' ? <Eye size={iconSize.sm} aria-hidden="true" /> : <Pencil size={iconSize.sm} aria-hidden="true" />}<span className={s.accessWord}>{t.access === 'read' ? 'Read' : 'Write'}</span></span>
                  <span className={s.tokens}>{t.tokens}</span>
                  <Switch id={`${uid}-${server.id}-${t.id}`} aria-label={`${t.name}, ${t.access}, ${t.tokens} tokens`} checked={t.enabled} onCheckedChange={(v) => toggleTool(server, t, v)} />
                </li>
              ))}
            </ul>
            <div className={s.permRow}>
              <span className={s.permLabel} aria-hidden="true">Tool calls</span>
              <SegmentedControl label="Tool calls" value={perm} onValueChange={(v) => setPerm(v as McpPermission)} options={[{ value: 'ask', label: 'Always ask' }, { value: 'allow-reads', label: 'Allow reads' }]} />
            </div>
          </>
        ) : (
          <p className={s.problem}>{server.status === 'needs-auth' ? 'Sign in to load the tools this server offers.' : server.status === 'connecting' ? 'Waiting for the server to answer.' : server.error ?? 'The server did not answer.'}</p>
        )}
        <div className={s.detailFoot}>
          <span className={s.endpoint}>{server.endpoint ?? 'Runs on this computer'}</span>
          <Button type="button" variant="ghost" size="sm" className={s.remove} onClick={() => remove(server)}><Trash2 size={iconSize.md} aria-hidden="true" />Remove</Button>
        </div>
      </div>
    )
  }

  const adding = (p: Panel) => (
    <div className={s.panel} role="group" aria-labelledby={`${uid}-panel`}>
      <div className={s.panelHead}>
        {p.step !== 'directory' && <Mark art={p.entry.art} />}
        <h4 className={s.panelTitle} id={`${uid}-panel`}>{p.step === 'directory' ? 'Add a server' : p.entry.name}</h4>
        <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Close" onClick={() => closePanel()}><X size={iconSize.md} aria-hidden="true" /></Button>
      </div>
      {p.step === 'directory' && (
        <>
          <InputGroup>
            <InputGroupAddon><Search size={iconSize.md} aria-hidden="true" /></InputGroupAddon>
            <InputGroupInput ref={search} autoFocus type="search" aria-label="Search servers" placeholder="Search servers" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); root.current?.querySelector<HTMLButtonElement>('[data-entry]:not(:disabled)')?.focus() } }} />
          </InputGroup>
          <ul className={s.entries} onKeyDown={entryKey}>
            <GlideHighlight hover="[data-glide-row]" className={s.glide} />
            {entries.map((d) => {
              const added = servers.some((x) => x.id === d.id || x.name === d.name)
              return (
                <li key={d.id}>
                  {/* reuse-ok: the whole directory row (mark, name, description, tag) is one hit area */}
                  <button type="button" data-entry data-glide-row="" className={s.entry} disabled={added} onClick={() => pick(d)}>
                    <Mark art={d.art} />
                    <span className={s.info}><span className={s.name}>{d.name}</span><span className={s.quiet}>{d.description}</span></span>
                    <span className={s.quiet}>{added ? 'Added' : d.transport === 'remote' ? 'Remote' : 'Local'}</span>
                  </button>
                </li>
              )
            })}
            {!entries.length && <li className={s.quiet}>No server matches that search.</li>}
          </ul>
          <form className={s.urlForm} onSubmit={(e) => { e.preventDefault(); connectUrl() }}>
            <div className={s.urlField}>
              <Input id={`${uid}-url`} label="Or paste a server address" placeholder="https://mcp.example.com" value={url} onChange={(e) => setUrl(e.target.value)} aria-invalid={url.length > 0 && !validUrl} />
            </div>
            <Button variant="primary" type="submit" className={s.connect} disabled={!validUrl}>Connect</Button>
          </form>
        </>
      )}
      {p.step === 'authorize' && (
        <>
          <p className={s.stepTitle}>{clientName} wants to connect to {p.entry.name}</p>
          <p className={s.quiet}>Signed in as {account.name} ({account.email}). The agent can use only the tools you leave switched on. This step is simulated and no account is contacted.</p>
          <div className={s.stepActions}>
            <Button type="button" variant="primary" autoFocus onClick={() => void discover(p.entry, p.kind, p.reconnectId)}>Allow access</Button>
            <Button type="button" variant="ghost" onClick={() => closePanel()}>Cancel</Button>
          </div>
        </>
      )}
      {p.step === 'discover' && (
        <div aria-live="polite">
          <p className={s.stepTitle}>{p.finished ? `Found ${p.total} tools` : <TextShimmer>Discovering tools</TextShimmer>}</p>
          <ul className={s.found}>
            {p.found.map((t) => (
              <motion.li key={t.id} className={s.foundItem} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={still ?? transitions.enter}><Check size={iconSize.md} className={s.ok} aria-hidden="true" /><span className={s.toolName}>{t.name}</span><span className={s.quiet}>{t.access === 'read' ? 'Read' : 'Write'}</span></motion.li>
            ))}
          </ul>
        </div>
      )}
      {p.step === 'failed' && (
        <>
          <p className={s.stepTitle}><AlertCircle size={iconSize.md} className={s.failIcon} aria-hidden="true" />Could not connect to {p.entry.name}</p>
          <p className={s.quiet} role="alert">{p.message}</p>
          <div className={s.stepActions}>
            <Button type="button" variant="primary" autoFocus onClick={() => void discover(p.entry, p.kind, p.reconnectId)}>Try again</Button>
            <Button type="button" variant="ghost" onClick={() => closePanel()}>Cancel</Button>
          </div>
        </>
      )}
    </div>
  )

  return (
    <section ref={root} data-house className={cx(s.root, className)} aria-labelledby={`${uid}-title`} onKeyDown={onRootKey}>
      <header className={s.head}>
        <h3 id={`${uid}-title`} className={s.heading}>{title}</h3>
        <Button variant="secondary" ref={opener} type="button" aria-expanded={Boolean(panel)} onClick={() => (panel ? closePanel() : openPanel())}><Plus size={iconSize.md} className={s.plus} data-open={panel ? true : undefined} aria-hidden="true" />Add server</Button>
      </header>

      <div className={s.context}>
        <p className={s.summary}>
          <span><strong><InlineCounter value={toolTotal} label="" /></strong> tools</span>
          <span><strong><InlineCounter value={tokenTotal / 1000} decimals={1} suffix="k" label="" /></strong> tokens of context</span>
          <span className={s.budget} data-over={over > 0 || undefined}>{over > 0 ? <><AlertCircle size={iconSize.sm} aria-hidden="true" />{k(over)} over the {kBudget(budget)} budget</> : `${kBudget(budget)} budget`}</span>
        </p>
        <div className={s.bar} role="meter" aria-label="Context taken by tool definitions" aria-valuemin={0} aria-valuemax={Math.max(budget, tokenTotal)} aria-valuenow={tokenTotal} aria-valuetext={`${tokenTotal.toLocaleString('en-US')} of ${budget.toLocaleString('en-US')} budgeted tokens${over ? `, ${over.toLocaleString('en-US')} over` : ''}`}>
          {segments.map((seg) => <motion.span key={seg.id} className={s.segment} data-dim={(activeId !== null && activeId !== seg.id && segments.some((x) => x.id === activeId)) || undefined} data-active={activeId === seg.id || undefined} data-over={over > 0 || undefined} data-builtin={seg.id === 'builtin' || undefined} title={seg.id === 'builtin' ? 'Built-in tools' : servers.find((x) => x.id === seg.id)?.name} initial={false} animate={{ flexGrow: seg.tokens }} transition={still ?? transitions.collapse} />)}
          <motion.span className={s.rest} initial={false} animate={{ flexGrow: Math.max(0, budget - tokenTotal) }} transition={still ?? transitions.collapse} />
        </div>
      </div>

      <AnimatePresence initial={false} mode="popLayout">
        {panel ? (
          <motion.div key={`add-${panel.step}`} initial={reduced ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: transitions.instant }} transition={still ?? transitions.enter}>
            {adding(panel)}
          </motion.div>
        ) : (
          <motion.ul key="list" className={s.list} aria-label="Servers" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.instant }} transition={still ?? transitions.enter}>
            <AnimatePresence initial={false}>
              {servers.map((server) => {
                const isOpen = sel === server.id
                const on = enabledOf(server).length
                return (
                  <motion.li key={server.id} className={s.item} data-fresh={fresh === server.id || undefined} {...grow} onPointerEnter={() => setHover(server.id)} onPointerLeave={() => setHover(null)}>
                    <div className={s.row}>
                      <Mark art={server.art} />
                      <span className={s.info}>
                        {/* reuse-ok: the server name stretches over its row and opens the tools */}
                        <button type="button" data-toggle={server.id} className={s.open} aria-expanded={isOpen} aria-controls={`${uid}-${server.id}`} onClick={() => choose(server.id)} onKeyDown={(e) => rowKey(e, server.id)} onFocus={() => setHover(server.id)} onBlur={() => setHover(null)}>{server.name}</button>
                        <span className={s.sub}><Status status={server.status} /><span className={s.quiet}>{server.transport === 'remote' ? 'Remote' : 'Local'}</span></span>
                      </span>
                      {server.status === 'connected' && (
                        <span className={s.cost}>
                          <span className={s.count}><InlineCounter value={on} label="" /> of {server.tools.length}<span className={s.sr}> tools on</span></span>
                          <strong><InlineCounter value={costOf(server) / 1000} decimals={1} suffix="k" label="" /><span className={s.sr}> tokens</span></strong>
                        </span>
                      )}
                      {server.status === 'needs-auth' && <Button type="button" variant="secondary" size="sm" className={s.fix} onClick={() => signIn(server)}><KeyRound size={iconSize.md} aria-hidden="true" />Sign in</Button>}
                      {(server.status === 'error' || server.status === 'connecting') && <Button type="button" variant="secondary" size="sm" className={s.fix} loading={server.status === 'connecting'} onClick={() => void retry(server)}>Retry</Button>}
                      <ChevronDown size={iconSize.md} className={s.chevron} data-open={isOpen || undefined} aria-hidden="true" />
                    </div>
                    <AnimatePresence initial={false}>
                      {isOpen && <motion.div key="detail" id={`${uid}-${server.id}`} className={s.reveal} {...grow}>{detail(server)}</motion.div>}
                    </AnimatePresence>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </motion.ul>
        )}
      </AnimatePresence>

      {!servers.length && !panel && (
        <div className={s.empty}>
          <span className={s.emptyArt} aria-hidden="true" dangerouslySetInnerHTML={{ __html: skeinEmpty }} />
          <p>No servers yet. Add one to give the agent tools.</p>
        </div>
      )}
      <AnimatePresence initial={false}>
        {undo && (
          <motion.p key="undo" className={s.undo} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: transitions.instant }} transition={still ?? transitions.enter}>
            Removed {undo.server.name}. <Button type="button" variant="ghost" size="sm" onClick={restore}><Undo2 size={iconSize.md} aria-hidden="true" />Undo</Button>
          </motion.p>
        )}
      </AnimatePresence>
      <span className={s.sr} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
