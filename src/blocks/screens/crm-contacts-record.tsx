'use client'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, Copy, Mail, Phone, Star, StickyNote } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/disclosure/tabs/tabs'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { Input } from '../../components/inputs/input/input'
import { Select } from '../../components/inputs/select/select'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { collapse } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { stages, statuses, type CrmContact, type CrmEntry, type CrmStage, type CrmStatus } from './crm-contacts-data'
import s from './crm-contacts.module.css'

export const money = (value: number) => `$${value.toLocaleString('en-US')}`
export const shortDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

const kinds: Record<CrmEntry['kind'], { icon: typeof Mail; name: string }> = {
  call: { icon: Phone, name: 'Call' },
  email: { icon: Mail, name: 'Email' },
  meeting: { icon: CalendarDays, name: 'Meeting' },
  note: { icon: StickyNote, name: 'Note' },
}

/** One person's record: properties that save as they change, then their timeline, deals and tasks. */
export function ContactRecord({ contact, owners, today, currentUser, onChange, onNotice }: {
  contact: CrmContact
  owners: string[]
  today: string
  currentUser: string
  onChange: (patch: Partial<CrmContact>) => void
  onNotice: (message: string) => void
}) {
  const [note, setNote] = useState('')
  const [task, setTask] = useState('')
  const [tab, setTab] = useState('activity')

  const log = (kind: CrmEntry['kind'], text: string) =>
    onChange({ activity: [{ id: `n${contact.activity.length}-${kind}`, kind, who: currentUser, text, date: today }, ...contact.activity] })

  const addNote = (event: FormEvent) => {
    event.preventDefault()
    if (!note.trim()) return
    log('note', note.trim())
    setNote('')
  }
  const addTask = (event: FormEvent) => {
    event.preventDefault()
    if (!task.trim()) return
    onChange({ tasks: [...contact.tasks, { id: `k${contact.id}-${contact.tasks.length}`, title: task.trim(), due: today, done: false }] })
    setTask('')
  }

  return (
    <div className={s.record}>
      <div className={s.identity}>
        <Avatar name={contact.name} src={v2Avatar(contact.name)} size="lg" />
        <p><strong>{contact.role || 'No role yet'}</strong><span>{contact.company}</span></p>
      </div>
      <div className={s.quick}>
        <Button size="sm" variant="secondary" onClick={() => { void navigator.clipboard?.writeText(contact.email).catch(() => {}); onNotice(`Copied ${contact.email}`) }}>
          <Copy size={iconSize.sm} aria-hidden="true" /> Copy email
        </Button>
        <Button size="sm" variant="secondary" onClick={() => { log('call', 'Logged a call.'); setTab('activity'); onNotice(`Call logged for ${contact.name}`) }}>
          <Phone size={iconSize.sm} aria-hidden="true" /> Log call
        </Button>
        <Button size="sm" variant="secondary" aria-pressed={!!contact.favorite} onClick={() => onChange({ favorite: !contact.favorite })}>
          <Star size={iconSize.sm} aria-hidden="true" fill={contact.favorite ? 'currentColor' : 'none'} /> Favorite
        </Button>
      </div>

      <div className={s.fields}>
        <Select label="Status" value={contact.status} onValueChange={(v) => onChange({ status: v as CrmStatus })} options={statuses.map((v) => ({ value: v, label: v }))} />
        <Select label="Owner" value={contact.owner} onValueChange={(v) => onChange({ owner: v })} options={owners.map((v) => ({ value: v, label: v }))} />
      </div>
      <Input label="Email" type="email" value={contact.email} onChange={(e) => onChange({ email: e.target.value })} />
      <Input label="Phone" type="tel" value={contact.phone} onChange={(e) => onChange({ phone: e.target.value })} />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList variant="line" aria-label="Record sections">
          <TabsTrigger value="activity" count={contact.activity.length}>Activity</TabsTrigger>
          <TabsTrigger value="deals" count={contact.deals.length}>Deals</TabsTrigger>
          <TabsTrigger value="tasks" count={contact.tasks.filter((t) => !t.done).length}>Tasks</TabsTrigger>
        </TabsList>

        <TabsContent value="activity" className={s.tabBody}>
          <form className={s.stack} onSubmit={addNote}>
            <Textarea label="Note" placeholder="What happened?" rows={2} autoResize value={note} onChange={(e) => setNote(e.target.value)} />
            <Button type="submit" size="sm" variant="secondary" disabled={!note.trim()}>Add note</Button>
          </form>
          {contact.activity.length === 0 && <p className={s.quiet}>Nothing logged yet.</p>}
          <ol className={s.timeline}>
            <AnimatePresence initial={false}>
              {contact.activity.map((entry) => {
                const Kind = kinds[entry.kind]
                return (
                  <motion.li key={entry.id} {...collapse}>
                    <Kind.icon size={iconSize.md} aria-hidden="true" />
                    <div>
                      <p>{entry.text}</p>
                      <small>{Kind.name} by {entry.who}, {entry.date === today ? 'today' : shortDay(entry.date)}</small>
                    </div>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ol>
        </TabsContent>

        <TabsContent value="deals" className={s.tabBody}>
          {contact.deals.length === 0 && <p className={s.quiet}>No deals yet.</p>}
          <ul className={s.list}>
            {contact.deals.map((deal) => (
              <li key={deal.id} className={s.deal}>
                <p><strong>{deal.name}</strong><span>{money(deal.value)}</span></p>
                <Select label={`Stage of ${deal.name}`} variant="inline" value={deal.stage} options={stages.map((v) => ({ value: v, label: v }))}
                  onValueChange={(v) => onChange({ deals: contact.deals.map((d) => (d.id === deal.id ? { ...d, stage: v as CrmStage } : d)) })} />
              </li>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="tasks" className={s.tabBody}>
          <form className={s.inline} onSubmit={addTask}>
            <Input label="New task" value={task} onChange={(e) => setTask(e.target.value)} />
            <Button type="submit" size="sm" variant="secondary" disabled={!task.trim()}>Add</Button>
          </form>
          {contact.tasks.length === 0 && <p className={s.quiet}>No tasks for {contact.name.split(' ')[0]}.</p>}
          <ul className={s.list}>
            <AnimatePresence initial={false}>
              {contact.tasks.map((t) => (
                <motion.li key={t.id} {...collapse}>
                  <Checkbox label={t.title} description={`Due ${t.due === today ? 'today' : shortDay(t.due)}`} checked={t.done}
                    onCheckedChange={(v) => onChange({ tasks: contact.tasks.map((x) => (x.id === t.id ? { ...x, done: v === true } : x)) })} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </TabsContent>
      </Tabs>
    </div>
  )
}
