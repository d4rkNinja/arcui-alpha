'use client'
import { CircleDot, GitBranch, Mail, MessagesSquare, Phone, Plus, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { Accordion } from '../../components/disclosure/accordion/accordion'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/disclosure/tabs/tabs'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { DropdownMenu } from '../../components/overlays/dropdown-menu/dropdown-menu'
import { iconSize } from '../../design-system/tokens/tokens'
import type { SupportConversationRecord } from './support-conversation-data'
import styles from './support-conversation-context.module.css'

export const sampleTags = ['API', 'Auth', 'Billing', 'Bug', 'Deploys', 'Domains', 'Feature request', 'Security']

export type SupportContextProps = {
  conversation: SupportConversationRecord
  onPatch: (values: Partial<SupportConversationRecord>) => void
  /** A change worth a toast with Undo. */
  onChange: (values: Partial<SupportConversationRecord>, title: string, event?: string) => void
  /** Leaves out the name block when something else already shows it. */
  compact?: boolean
}

function Resync({ name, detail, icon }: { name: string; detail: string; icon: React.ReactNode }) {
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const run = () => {
    setStatus('loading')
    timer.current = setTimeout(() => {
      setStatus('success')
      timer.current = setTimeout(() => setStatus('idle'), 2200)
    }, 1100)
  }
  return (
    <li>
      <span className={styles.icon} aria-hidden="true">{icon}</span>
      <span className={styles.stack}><span>{name}</span><span className={styles.muted}>{status === 'success' ? 'Synced just now, simulated' : detail}</span></span>
      <Button variant="secondary" size="sm" status={status} successLabel="Synced" aria-label={`Resync ${name}`} onClick={run}><RefreshCw size={iconSize.sm} aria-hidden="true" /> Resync</Button>
    </li>
  )
}

/** Who the customer is: contact, billing, connected apps, tags, the linked issue, past conversations and a private note. */
export function SupportContext({ conversation: c, onPatch, onChange, compact = false }: SupportContextProps) {
  const who = c.customer
  const activity = [...c.messages].reverse().map((m) => ({
    id: m.id,
    time: m.time,
    text: m.kind === 'event' ? m.text : m.kind === 'note' ? `${m.author} added a note` : `${m.author} ${m.kind === 'reply' ? 'replied' : 'wrote'}`,
  }))
  return (
    <div className={styles.context}>
      {!compact && (
        <div className={styles.who}>
          <Avatar name={who.name} size="lg" status={who.online ? 'online' : undefined} />
          <div className={styles.stack}>
            <h3>{who.name}</h3>
            <span className={styles.muted}>{who.title}, {who.company}</span>
          </div>
        </div>
      )}
      <p className={styles.presence} data-online={who.online ? true : undefined}>{who.online ?? 'Offline'} <span>{who.place}</span></p>
      <Tabs defaultValue="profile">
        <TabsList aria-label="Customer views">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>
        <TabsContent value="profile" className={styles.panel}>
          <ul className={styles.list}>
            <li><span className={styles.icon} aria-hidden="true"><Mail size={iconSize.sm} /></span><span className={styles.value}>{who.email}</span><CopyButton iconOnly variant="plain" value={who.email} label="Copy email" /></li>
            <li><span className={styles.icon} aria-hidden="true"><Phone size={iconSize.sm} /></span><span className={styles.value}>{who.phone}</span><CopyButton iconOnly variant="plain" value={who.phone} label="Copy phone number" /></li>
          </ul>
          <section>
            <h4>Billing</h4>
            <dl className={styles.facts}>
              <div><dt>Plan</dt><dd>{who.plan}<span className={styles.muted}>{who.price}</span></dd></div>
              <div><dt>Seats</dt><dd>{who.seats}</dd></div>
              <div><dt>Customer since</dt><dd>{who.since}</dd></div>
            </dl>
          </section>
          <section>
            <h4>Tags</h4>
            <div className={styles.tags}>
              {c.tags.map((tag) => <Badge key={tag} onRemove={() => onPatch({ tags: c.tags.filter((t) => t !== tag) })} removeLabel={`Remove tag ${tag}`}>{tag}</Badge>)}
              <DropdownMenu label="Add tag" icon={<Plus size={iconSize.sm} aria-hidden="true" />} items={sampleTags.map((tag) => ({ label: tag, checked: c.tags.includes(tag), onSelect: () => onPatch({ tags: c.tags.includes(tag) ? c.tags.filter((t) => t !== tag) : [...c.tags, tag] }) }))} />
            </div>
          </section>
          <section>
            <h4>Connected apps</h4>
            <ul className={styles.list} key={c.id}>
              <Resync name="GitHub" detail={`${who.company.toLowerCase().replace(/\W+/g, '-')}/platform`} icon={<GitBranch size={iconSize.md} />} />
              <Resync name="Slack" detail="#deploys, synced 2h ago" icon={<MessagesSquare size={iconSize.md} />} />
            </ul>
          </section>
          <section>
            <h4>Linked issue</h4>
            {c.issue ? (
              <div className={styles.issue}>
                <span className={styles.icon} aria-hidden="true"><CircleDot size={iconSize.md} /></span>
                <span className={styles.stack}><span><span className={styles.muted}>{c.issue.key}</span> {c.issue.title}</span><span className={styles.muted}>{c.issue.detail}</span></span>
                <Button variant="ghost" size="sm" onClick={() => onChange({ issue: undefined }, `Unlinked ${c.issue!.key}`)}>Unlink</Button>
              </div>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => onChange({ issue: { key: 'NL-497', title: c.subject, detail: 'Just filed, unassigned' } }, 'Filed NL-497 and linked it')}><Plus size={iconSize.sm} aria-hidden="true" /> Create issue</Button>
            )}
          </section>
          <section>
            <h4>Previous conversations</h4>
            {c.history.length
              ? <Accordion key={c.id} multiple defaultOpen={-1} items={c.history.map((h) => ({ title: h.title, meta: h.date, content: h.summary }))} />
              : <p className={styles.muted}>This is their first conversation.</p>}
          </section>
          <Textarea key={c.id} label="Private note" autoResize rows={2} value={c.note} placeholder="Anything the next person should know" description="Saved as you type" onChange={(e) => onPatch({ note: e.target.value })} />
        </TabsContent>
        <TabsContent value="activity" className={styles.panel}>
          <ol className={styles.activity}>
            {activity.map((a) => <li key={a.id}><span>{a.text}</span><span className={styles.muted}>{a.time}</span></li>)}
          </ol>
        </TabsContent>
      </Tabs>
    </div>
  )
}
