'use client'
import { AlertCircle, Check, ChevronDown, Eye, Key as KeyRound, Pencil, Plus, Search, Server, Trash2, Undo2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { Switch } from '../../components/inputs/switch/switch'
import { BrandMark, Roll, Shimmer, type Brand } from '../ai/agent-approvals-marks'
import s from './mcp-servers.module.css'

export type McpStatus = 'connected' | 'needs-auth' | 'error' | 'connecting'
export type McpPermission = 'ask' | 'allow-reads'

export interface McpTool {
  id: string
  /** The name the model sees, set in the mono face. */
  name: string
  /** Read tools only fetch. Write tools change something. */
  access: 'read' | 'write'
  /** Tokens the tool's definition takes in context. */
  tokens: number
  enabled: boolean
}

export interface McpServer {
  id: string
  name: string
  brand?: Brand
  transport: 'remote' | 'local'
  endpoint?: string
  status: McpStatus
  /** Why the server is in error. */
  error?: string
  permission?: McpPermission
  tools: McpTool[]
}

export interface McpDirectoryEntry {
  id: string
  name: string
  brand?: Brand
  /** One line about what the server does. */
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
  { id: 'github', name: 'GitHub', brand: 'github', transport: 'remote', endpoint: 'https://api.githubcopilot.com/mcp/', status: 'connected', permission: 'allow-reads', tools: [tool('search_code', 'read', 420), tool('get_pull_request', 'read', 290), tool('list_issues', 'read', 400), tool('create_issue', 'write', 420), tool('create_pull_request', 'write', 640), tool('merge_pull_request', 'write', 360, false)] },
  { id: 'linear', name: 'Linear', brand: 'linear', transport: 'remote', endpoint: 'https://mcp.linear.app/mcp', status: 'connected', permission: 'ask', tools: [tool('list_issues', 'read', 320), tool('get_issue', 'read', 280), tool('search_issues', 'read', 400), tool('create_issue', 'write', 360, false), tool('update_issue', 'write', 420, false)] },
  { id: 'notion', name: 'Notion', brand: 'notion', transport: 'remote', endpoint: 'https://mcp.notion.com/mcp', status: 'needs-auth', tools: [] },
  { id: 'slack', name: 'Slack', brand: 'slack', transport: 'remote', endpoint: 'https://mcp.slack.com/mcp', status: 'connected', permission: 'allow-reads', tools: [tool('search_messages', 'read', 360), tool('read_channel', 'read', 300), tool('post_message', 'write', 340), tool('create_channel', 'write', 380, false)] },
  { id: 'sentry', name: 'Sentry', brand: 'sentry', transport: 'remote', endpoint: 'https://mcp.sentry.dev/mcp', status: 'error', error: 'The server closed the connection during tools/list.', tools: [] },
]

/** Servers offered by Add server. Names and descriptions are sample values. */
export const sampleDirectory: McpDirectoryEntry[] = [
  { id: 'stripe', name: 'Stripe', brand: 'stripe', description: 'Look up customers, invoices and refunds', transport: 'remote', endpoint: 'https://mcp.stripe.com', auth: 'oauth', tools: [tool('list_customers', 'read', 300), tool('get_invoice', 'read', 280), tool('create_refund', 'write', 420, false)] },
  { id: 'postgresql', name: 'PostgreSQL', brand: 'postgresql', description: 'Query a database you run yourself', transport: 'local', auth: 'none', tools: [tool('query', 'read', 360), tool('list_tables', 'read', 220), tool('execute', 'write', 480, false)] },
  { id: 'vercel', name: 'Vercel', brand: 'vercel', description: 'Read deployments and their logs', transport: 'remote', endpoint: 'https://mcp.vercel.com', auth: 'oauth', tools: [tool('list_deployments', 'read', 300), tool('get_logs', 'read', 340)] },
  { id: 'calendar', name: 'Google Calendar', brand: 'calendar', description: 'Read events and find free time', transport: 'remote', endpoint: 'https://mcp.calendar.example.com', auth: 'oauth', tools: [tool('list_events', 'read', 320), tool('find_time', 'read', 380), tool('create_event', 'write', 420, false)] },
]

const discovered = (name: string): McpTool[] => [tool(`list_${name.toLowerCase().replace(/\W+/g, '_')}`, 'read', 300), tool('get_item', 'read', 260), tool('update_item', 'write', 360, false)]
const k = (n: number) => (n < 1000 ? String(n) : `${(n / 1000).toFixed(1)}k`)
const kBudget = (n: number) => (n % 1000 === 0 ? `${n / 1000}k` : k(n))
const enabledOf = (server: McpServer) => (server.status === 'connected' ? server.tools.filter((t) => t.enabled) : [])
const costOf = (server: McpServer) => enabledOf(server).reduce((a, t) => a + t.tokens, 0)

type Sheet =
  | { step: 'directory' }
  | { step: 'authorize'; entry: McpDirectoryEntry; kind: McpConnectRequest['kind']; reconnectId?: string }
  | { step: 'discover'; entry: McpDirectoryEntry; kind: McpConnectRequest['kind']; reconnectId?: string; found: McpTool[]; total: number; finished: boolean }
  | { step: 'failed'; entry: McpDirectoryEntry; kind: McpConnectRequest['kind']; reconnectId?: string; message: string }

function Reveal({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} className={s.reveal} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

const statusInfo: Record<McpStatus, { label: string; icon: ReactNode }> = {
  connected: { label: 'Connected', icon: <Check aria-hidden="true" /> },
  'needs-auth': { label: 'Needs sign in', icon: <KeyRound aria-hidden="true" /> },
  error: { label: 'Error', icon: <AlertCircle aria-hidden="true" /> },
  connecting: { label: 'Connecting', icon: <span className={s.dotSpin} aria-hidden="true" /> },
}

export interface McpServersProps {
  /** The agent's servers. Only enabled tools of connected servers count toward context. */
  servers?: McpServer[]
  /** What Add server offers. Entries already in the list read Added. */
  directory?: McpDirectoryEntry[]
  /** Tokens of context you are willing to spend on tool definitions. Past it the bar rescales and the overflow turns amber. */
  budget?: number
  /** Always-on tools of the client itself, counted toward the context total. */
  builtin?: { tools: number; tokens: number }
  /** Heading of the card. */
  title?: string
  /** Your agent's name on the authorize screen. */
  clientName?: string
  /** The signed in person shown on the authorize screen. */
  account?: { name: string; email: string }
  /** Called when a tool is switched on or off. */
  onToggleTool?: (serverId: string, toolId: string, enabled: boolean) => void
  /** Called when a server connects. Resolve with the tools it reported, or nothing to use the directory's. Reject to show the error with Try again. */
  onConnect?: (request: McpConnectRequest) => void | McpTool[] | Promise<void | McpTool[]>
  /** Called once a removal's undo window closes. */
  onRemove?: (serverId: string) => void
  /** Called when a server's default for tool calls changes. */
  onPermissionChange?: (serverId: string, permission: McpPermission) => void
  /** Class on the root element. */
  className?: string
}

/** Configure MCP servers: see what the enabled tools cost in context, connect or pause a server and switch single tools on or off. Simulated with sample data. */
export function McpServers({ servers: initial = sampleServers, directory = sampleDirectory, budget = 8000, builtin = { tools: 7, tokens: 2200 }, title = 'MCP servers', clientName = 'Northwind agent', account = { name: 'Emma Collins', email: 'emma@northwind.dev' }, onToggleTool, onConnect, onRemove, onPermissionChange, className }: McpServersProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const root = useRef<HTMLElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const [servers, setServers] = useState(initial)
  const [open, setOpen] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [sheet, setSheet] = useState<Sheet | null>(null)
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
  const activeId = hover ?? open

  const patchServer = (id: string, p: Partial<McpServer>) => setServers((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const toggleTool = (server: McpServer, t: McpTool, enabled: boolean) => {
    patchServer(server.id, { tools: server.tools.map((x) => (x.id === t.id ? { ...x, enabled } : x)) })
    onToggleTool?.(server.id, t.id, enabled)
    setNote(`${t.name} ${enabled ? 'on' : 'off'}. ${k(tokenTotal + (enabled ? t.tokens : -t.tokens))} tokens of context.`)
  }

  const closeSheet = () => {
    ticket.current += 1
    setSheet(null)
    setQuery('')
    setUrl('')
    requestAnimationFrame(() => opener.current?.focus())
  }
  const openSheet = () => { setSheet({ step: 'directory' }); requestAnimationFrame(() => search.current?.focus()) }

  const finishConnect = useCallback((entry: McpDirectoryEntry, reconnectId: string | undefined, tools: McpTool[]) => {
    if (reconnectId) {
      setServers((l) => l.map((x) => (x.id === reconnectId ? { ...x, status: 'connected', error: undefined, tools, permission: x.permission ?? 'ask' } : x)))
      setNote(`${entry.name} connected with ${tools.length} tools.`)
    } else {
      const id = `${entry.id}-${seq.current++}`
      setServers((l) => [{ id, name: entry.name, brand: entry.brand, transport: entry.transport, endpoint: entry.endpoint, status: 'connected', permission: 'ask', tools }, ...l])
      setFresh(id)
      later(() => setFresh((f) => (f === id ? null : f)), 1600)
      setNote(`${entry.name} added with ${tools.length} tools. The preview simulates the connection.`)
    }
    ticket.current += 1
    setSheet(null)
    setQuery('')
    setUrl('')
    requestAnimationFrame(() => opener.current?.focus())
  }, [later])

  const discover = async (entry: McpDirectoryEntry, kind: McpConnectRequest['kind'], reconnectId?: string) => {
    const mine = ++ticket.current
    setSheet({ step: 'discover', entry, kind, reconnectId, found: [], total: 0, finished: false })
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
      setSheet({ step: 'failed', entry, kind, reconnectId, message: e instanceof Error ? e.message : 'The server did not answer.' })
      return
    }
    if (mine !== ticket.current) return
    setSheet({ step: 'discover', entry, kind, reconnectId, found: [], total: tools.length, finished: false })
    tools.forEach((_, i) => later(() => { if (mine === ticket.current) setSheet((cur) => (cur && cur.step === 'discover' ? { ...cur, found: tools.slice(0, i + 1) } : cur)) }, (i + 1) * 380))
    later(() => { if (mine === ticket.current) setSheet((cur) => (cur && cur.step === 'discover' ? { ...cur, finished: true } : cur)) }, (tools.length + 1) * 380)
    later(() => { if (mine === ticket.current) finishConnect(entry, reconnectId, tools) }, (tools.length + 2) * 380 + 300)
  }

  const pick = (entry: McpDirectoryEntry) => {
    if (servers.some((x) => x.id === entry.id || x.name === entry.name)) return
    if (entry.auth === 'oauth') setSheet({ step: 'authorize', entry, kind: 'directory' })
    else void discover(entry, 'directory')
  }
  const validUrl = /^https:\/\/[^\s/]+\.[^\s/]+/.test(url.trim())
  const connectUrl = () => {
    if (!validUrl) return
    const host = new URL(url.trim()).hostname.replace(/^(mcp|www|api)\./, '').split('.')[0]
    void discover({ id: `url-${host}`, name: host.charAt(0).toUpperCase() + host.slice(1), description: url.trim(), transport: 'remote', endpoint: url.trim(), auth: 'none', tools: discovered(host) }, 'url')
  }

  const signIn = (server: McpServer) => {
    setSheet({ step: 'authorize', kind: 'reconnect', reconnectId: server.id, entry: { id: server.id, name: server.name, brand: server.brand, description: '', transport: server.transport, endpoint: server.endpoint, auth: 'oauth', tools: server.tools.length ? server.tools : discovered(server.name) } })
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
      patchServer(server.id, { status: 'error', error: e instanceof Error ? e.message : 'The server did not answer.' })
      setNote(`${server.name} is still in error.`)
    }
  }

  const remove = (server: McpServer) => {
    const index = servers.findIndex((x) => x.id === server.id)
    if (undo) onRemove?.(undo.server.id)
    setServers((l) => l.filter((x) => x.id !== server.id))
    setUndo({ server, index })
    setOpen(null)
    setNote(`Removed ${server.name}. Press Control Z to undo.`)
    window.clearTimeout(undoTimer.current)
    undoTimer.current = window.setTimeout(() => { onRemove?.(server.id); setUndo(null) }, 6000)
  }
  const restore = () => {
    if (!undo) return
    window.clearTimeout(undoTimer.current)
    const { server, index } = undo
    setServers((l) => [...l.slice(0, index), server, ...l.slice(index)])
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
    if (sheet && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSheet() }
    if (sheet && e.key === 'Tab') {
      const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-sheet] button:not(:disabled), [data-sheet] input:not(:disabled)'))
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
  }

  const entries = directory.filter((d) => `${d.name} ${d.description}`.toLowerCase().includes(query.trim().toLowerCase()))
  const entryKey = (e: KeyboardEvent<HTMLElement>) => {
    const list = Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[data-entry]:not(:disabled)') ?? [])
    const at = list.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); (list[at + 1] ?? list[0])?.focus() }
    if (e.key === 'ArrowUp') { e.preventDefault(); if (at <= 0) search.current?.focus(); else list[at - 1]?.focus() }
  }

  return (
    <section ref={root} className={cx(s.root, className)} data-sheet={Boolean(sheet)} aria-labelledby={`${uid}-title`} onKeyDown={onRootKey}>
      <div className={s.main} inert={Boolean(sheet)}>
        <header className={s.header}>
          <Server className={s.headIcon} aria-hidden="true" />
          <h3 id={`${uid}-title`} className={s.heading}>{title}</h3>
          <span className={s.spacer} />
          <button ref={opener} type="button" className={s.addButton} onClick={openSheet}><Plus aria-hidden="true" />Add server</button>
        </header>
        <div className={s.summary}>
          <p className={s.summaryLine}>
            <strong><Roll value={toolTotal} /></strong> tools <span aria-hidden="true">·</span> <strong><Roll value={k(tokenTotal)} /></strong> tokens of context
            {over > 0 && <span className={s.over}><AlertCircle aria-hidden="true" />{k(over)} over budget</span>}
          </p>
          <span className={s.budget}>{kBudget(budget)} budget</span>
        </div>
        <div className={s.bar} role="meter" aria-label="Context used by tool definitions" aria-valuemin={0} aria-valuemax={Math.max(budget, tokenTotal)} aria-valuenow={tokenTotal} aria-valuetext={`${tokenTotal.toLocaleString('en-US')} of ${budget.toLocaleString('en-US')} budgeted tokens${over ? `, ${over.toLocaleString('en-US')} over` : ''}`}>
          {segments.map((seg) => (
            <motion.span key={seg.id} className={s.segment} data-dim={activeId !== null && activeId !== seg.id} data-over={over > 0} initial={false} animate={{ flexGrow: seg.tokens }} transition={reduced ? transitions.instant : transitions.collapse} />
          ))}
          <motion.span className={s.rest} initial={false} animate={{ flexGrow: Math.max(0, budget - tokenTotal) }} transition={reduced ? transitions.instant : transitions.collapse} />
        </div>

        <ul className={s.list}>
          <AnimatePresence initial={false}>
            {servers.map((server) => {
              const isOpen = open === server.id
              const on = enabledOf(server)
              const cost = costOf(server)
              const st = statusInfo[server.status]
              const action = server.status === 'needs-auth' ? 'Sign in' : server.status === 'error' ? 'Retry' : null
              return (
                <motion.li key={server.id} className={s.item} data-open={isOpen} data-fresh={fresh === server.id} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse} onPointerEnter={() => setHover(server.id)} onPointerLeave={() => setHover(null)}>
                  <div className={s.head}>
                    <button type="button" data-toggle={server.id} className={s.toggle} aria-expanded={isOpen} aria-controls={`${uid}-${server.id}`} onClick={() => setOpen(isOpen ? null : server.id)} onKeyDown={(e) => rowKey(e, server.id)} onFocus={() => setHover(server.id)} onBlur={() => setHover(null)}>
                      <span className={s.mark}><BrandMark brand={server.brand ?? 'mcp'} size="lg" /></span>
                      <span className={s.info}>
                        <span className={s.name}>{server.name}</span>
                        <span className={s.statusLine}>
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span key={server.status} className={s.status} data-status={server.status} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>{st.icon}{server.status === 'connecting' ? <Shimmer>Connecting</Shimmer> : st.label}</motion.span>
                          </AnimatePresence>
                          <span className={s.transport}><span aria-hidden="true">·</span> {server.transport === 'remote' ? 'Remote' : 'Local'}</span>
                        </span>
                      </span>
                      {server.status === 'connected' && (
                        <>
                          <span className={s.count}><Roll value={on.length} /> of {server.tools.length}<span className={s.toolsWord}> tools</span></span>
                          <span className={s.cost}><Roll value={k(cost)} /><span className={s.srOnly}> tokens</span></span>
                        </>
                      )}
                      {!action && <ChevronDown className={s.chev} data-open={isOpen} aria-hidden="true" />}
                    </button>
                    {action && (
                      <>
                        <button type="button" className={s.action} disabled={server.status === 'connecting'} onClick={() => (server.status === 'needs-auth' ? signIn(server) : void retry(server))}>
                          {server.status === 'needs-auth' && <KeyRound aria-hidden="true" />}{action}
                        </button>
                        <button type="button" className={s.chevButton} aria-label={`${isOpen ? 'Hide' : 'Show'} details for ${server.name}`} aria-expanded={isOpen} aria-controls={`${uid}-${server.id}`} onClick={() => setOpen(isOpen ? null : server.id)}><ChevronDown className={s.chev} data-open={isOpen} aria-hidden="true" /></button>
                      </>
                    )}
                  </div>
                  <Reveal open={isOpen} id={`${uid}-${server.id}`}>
                    <div className={s.detail}>
                      {server.status === 'connected' ? (
                        <>
                          <ul className={s.tools} aria-label={`${server.name} tools`}>
                            {server.tools.map((t) => (
                              <li key={t.id} className={s.tool} data-off={!t.enabled}>
                                <label className={s.toolName} htmlFor={`${uid}-${server.id}-${t.id}`}>{t.name}</label>
                                <span className={s.access} data-access={t.access}>{t.access === 'read' ? <Eye aria-hidden="true" /> : <Pencil aria-hidden="true" />}<span className={s.accessWord}>{t.access === 'read' ? 'Read' : 'Write'}</span></span>
                                <span className={s.tokens}>{t.tokens}</span>
                                <Switch id={`${uid}-${server.id}-${t.id}`} aria-label={`${t.name}, ${t.access}, ${t.tokens} tokens`} checked={t.enabled} onCheckedChange={(v) => toggleTool(server, t, v)} />
                              </li>
                            ))}
                          </ul>
                          <div className={s.settings}>
                            <span className={s.settingLabel} id={`${uid}-${server.id}-perm`}>Tool calls</span>
                            <div className={s.perm} role="radiogroup" aria-labelledby={`${uid}-${server.id}-perm`}>
                              {(['ask', 'allow-reads'] as McpPermission[]).map((p) => (
                                <button key={p} type="button" role="radio" aria-checked={(server.permission ?? 'ask') === p} tabIndex={(server.permission ?? 'ask') === p ? 0 : -1} className={s.permOption}
                                  onClick={() => { patchServer(server.id, { permission: p }); onPermissionChange?.(server.id, p) }}
                                  onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const next: McpPermission = p === 'ask' ? 'allow-reads' : 'ask'; patchServer(server.id, { permission: next }); onPermissionChange?.(server.id, next); e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')[next === 'ask' ? 0 : 1]?.focus() } }}>
                                  {p === 'ask' ? 'Ask every time' : 'Always allow reads'}
                                </button>
                              ))}
                            </div>
                            <span className={s.endpoint}>{server.endpoint}</span>
                            <button type="button" className={s.remove} onClick={() => remove(server)}><Trash2 aria-hidden="true" />Remove</button>
                          </div>
                        </>
                      ) : (
                        <div className={s.settings}>
                          <p className={s.problem}>{server.status === 'needs-auth' ? 'Sign in to load this server\u2019s tools.' : server.error ?? 'The server did not answer.'}</p>
                          <span className={s.endpoint}>{server.endpoint}</span>
                          <button type="button" className={s.remove} onClick={() => remove(server)}><Trash2 aria-hidden="true" />Remove</button>
                        </div>
                      )}
                    </div>
                  </Reveal>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
        <AnimatePresence initial={false}>
          {undo && (
            <motion.p key="undo" className={s.undo} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
              Removed {undo.server.name}. <button type="button" className={s.link} onClick={restore}><Undo2 aria-hidden="true" />Undo</button>
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="scrim" className={s.scrim} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter} onClick={closeSheet} aria-hidden="true" />
            <motion.div key="sheet" data-sheet="true" className={s.sheet} role="dialog" aria-modal="true" aria-labelledby={`${uid}-sheet`} initial={reduced ? false : { y: '100%' }} animate={{ y: 0 }} exit={reduced ? { opacity: 0 } : { y: '100%' }} transition={reduced ? transitions.instant : transitions.spring}>
              <div className={s.sheetHead}>
                <h4 id={`${uid}-sheet`} className={s.sheetTitle}>{sheet.step === 'directory' ? 'Add server' : sheet.entry.name}</h4>
                <button type="button" className={s.close} aria-label="Close" onClick={closeSheet}><X aria-hidden="true" /></button>
              </div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={sheet.step} className={s.sheetBody} initial={reduced ? false : { opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                  {sheet.step === 'directory' && (
                    <>
                      <label className={s.searchField}>
                        <Search aria-hidden="true" />
                        <span className={s.srOnly}>Search servers</span>
                        <input ref={search} type="search" placeholder="Search servers" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); root.current?.querySelector<HTMLButtonElement>('[data-entry]:not(:disabled)')?.focus() } }} />
                      </label>
                      <ul className={s.entries} onKeyDown={entryKey}>
                        {entries.map((d) => {
                          const added = servers.some((x) => x.id === d.id || x.name === d.name)
                          return (
                            <li key={d.id}>
                              <button type="button" data-entry className={s.entry} disabled={added} onClick={() => pick(d)}>
                                <BrandMark brand={d.brand ?? 'mcp'} size="lg" />
                                <span className={s.entryText}><span className={s.name}>{d.name}</span><span className={s.entryDesc}>{d.description}</span></span>
                                <span className={s.entryTag}>{added ? 'Added' : d.transport === 'remote' ? 'Remote' : 'Local'}</span>
                              </button>
                            </li>
                          )
                        })}
                        {!entries.length && <li className={s.entryDesc}>No server matches.</li>}
                      </ul>
                      <form className={s.urlForm} onSubmit={(e) => { e.preventDefault(); connectUrl() }}>
                        <label className={s.urlLabel} htmlFor={`${uid}-url`}>Or add a custom URL</label>
                        <div className={s.urlRow}>
                          <input id={`${uid}-url`} className={s.urlInput} placeholder="https://mcp.example.com/mcp" value={url} onChange={(e) => setUrl(e.target.value)} aria-invalid={url.length > 0 && !validUrl} />
                          <button type="submit" className={s.primary} disabled={!validUrl}>Connect</button>
                        </div>
                      </form>
                    </>
                  )}
                  {sheet.step === 'authorize' && (
                    <div className={s.authorize}>
                      <BrandMark brand={sheet.entry.brand ?? 'mcp'} size="lg" />
                      <p className={s.authTitle}>{clientName} wants to connect to {sheet.entry.name}</p>
                      <p className={s.entryDesc}>Signed in as {account.name}, {account.email}. It will be able to use the tools you leave switched on.</p>
                      <p className={s.simulated}>This is a simulated screen. No account is contacted.</p>
                      <div className={s.authActions}>
                        <button type="button" className={s.ghost} onClick={closeSheet}>Cancel</button>
                        <button type="button" className={s.primary} autoFocus onClick={() => void discover(sheet.entry, sheet.kind, sheet.reconnectId)}>Authorize</button>
                      </div>
                    </div>
                  )}
                  {sheet.step === 'discover' && (
                    <div className={s.discover} aria-live="polite">
                      <p className={s.authTitle}>{sheet.finished ? `Found ${sheet.total} tools` : <Shimmer>Discovering tools</Shimmer>}</p>
                      <ul className={s.found}>
                        {sheet.found.map((t) => (
                          <motion.li key={t.id} className={s.foundItem} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}><Check aria-hidden="true" /><span className={s.mono}>{t.name}</span><span className={s.entryDesc}>{t.access === 'read' ? 'Read' : 'Write'}</span></motion.li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {sheet.step === 'failed' && (
                    <div className={s.authorize}>
                      <AlertCircle className={s.failIcon} aria-hidden="true" />
                      <p className={s.authTitle}>Could not connect to {sheet.entry.name}</p>
                      <p className={s.entryDesc} role="alert">{sheet.message}</p>
                      <div className={s.authActions}>
                        <button type="button" className={s.ghost} onClick={closeSheet}>Cancel</button>
                        <button type="button" className={s.primary} autoFocus onClick={() => void discover(sheet.entry, sheet.kind, sheet.reconnectId)}>Try again</button>
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
