'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Building2, Copy, Handshake, ListChecks, Plus, Snowflake, Star, Trash2, UserRound, UsersRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { FilterMenu, FilterToolbar, type FilterChip } from '../../components/data-display/filter-toolbar/filter-toolbar'
import { SortableDataTable, type DataColumn } from '../../components/data-display/sortable-data-table/sortable-data-table'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import Toast from '../../components/feedback/toast/toast'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { Input } from '../../components/inputs/input/input'
import { SearchField } from '../../components/inputs/search-field/search-field'
import { Select } from '../../components/inputs/select/select'
import { DropdownMenu } from '../../components/overlays/dropdown-menu/dropdown-menu'
import { Announce, useReturnFocus } from '../../components/kit/kit'
import { collapse } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { AppShell, type NavItem } from '../navigation/app-shell'
import { sampleContacts, sampleOwners, stages, statusTone, statuses, type CrmContact, type CrmDeal, type CrmStage, type CrmStatus, type CrmTask } from './crm-contacts-data'
import { ContactRecord, money, shortDay } from './crm-contacts-record'
import s from './crm-contacts.module.css'

export type { CrmContact, CrmDeal, CrmTask, CrmEntry, CrmStatus, CrmStage, CrmKind } from './crm-contacts-data'

const open = (deal: CrmDeal) => deal.stage !== 'Won' && deal.stage !== 'Lost'
const pipeline = (list: CrmContact[]) => list.reduce((sum, c) => sum + c.deals.filter(open).reduce((a, d) => a + d.value, 0), 0)
const lastTouch = (c: CrmContact) => c.activity.reduce((latest, e) => (e.date > latest ? e.date : latest), '')
const daysBefore = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)

export type CrmContactsProps = {
  /** Workspace name at the top of the sidebar. */
  workspace?: string
  /** People with their deals, tasks and timeline. */
  defaultContacts?: CrmContact[]
  /** People a record can belong to. */
  owners?: string[]
  /** The signed in person. Used by My contacts and new timeline entries. */
  currentUser?: string
  /** The day, as an ISO date, that tasks and last contact are measured against. */
  today?: string
  /** Shows placeholder rows while records load, or a retry when loading failed. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when someone asks to load again. */
  onRetry?: () => void
  /** Called with every record after a change, so the app can save it. */
  onContactsChange?: (contacts: CrmContact[]) => void
}

type Draft = { name: string; email: string; company: string; role: string }
const blank: Draft = { name: '', email: '', company: '', role: '' }

/** A CRM screen: a sortable people table with saved views, filters and bulk actions, an editable record panel, and company, deal and task pages built from the same records. */
export function CrmContacts({
  workspace = 'Northline', defaultContacts = sampleContacts, owners = sampleOwners, currentUser = 'Ava Mitchell', today = '2026-03-10',
  status = 'ready', onRetry, onContactsChange,
}: CrmContactsProps) {
  const [contacts, setContacts] = useState(defaultContacts)
  const [page, setPage] = useState('people')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterChip[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [tried, setTried] = useState(false)
  const [toast, setToast] = useState<{ id: number; title: string; undo?: CrmContact[] } | null>(null)
  const [note, setNote] = useState('')
  const [retried, setRetried] = useState(false)
  const load = retried ? 'ready' : status

  const commit = (next: CrmContact[]) => {
    setContacts(next)
    onContactsChange?.(next)
    // An older Undo would also revert this change, so it is withdrawn.
    setToast((t) => (t?.undo ? { ...t, undo: undefined } : t))
  }
  const tell = (title: string, undo?: CrmContact[]) => { setToast((t) => ({ id: (t?.id ?? 0) + 1, title, undo })); setNote(title) }
  const patch = (id: string, change: Partial<CrmContact>) => commit(contacts.map((c) => (c.id === id ? { ...c, ...change } : c)))
  const back = useReturnFocus()
  const view = (id: string) => { back.remember(); setOpenId(id); setDraft(null) }
  const closePanel = () => { setOpenId(null); setDraft(null); setTried(false); back.restore() }
  const goTo = (next: string) => { setPage(next); setSelected([]); closePanel() }
  const clearFilters = () => { setQuery(''); setFilters([]) }

  const cold = (c: CrmContact) => c.status !== 'Churned' && lastTouch(c) < daysBefore(today, 14)
  const inView = (id: string) => contacts.filter((c) =>
    id === 'mine' ? c.owner === currentUser : id === 'favorites' ? c.favorite : id === 'cold' ? cold(c) : true)
  const needle = query.trim().toLowerCase()
  const shown = inView(page).filter((c) =>
    (!needle || `${c.name} ${c.company} ${c.email} ${c.role}`.toLowerCase().includes(needle)) &&
    filters.every((f) => (f.id === 'status' ? c.status : f.id === 'owner' ? c.owner : c.company) === f.value))
  // Selection only ever means rows that are on screen, so a filter never hides what a bulk action will change.
  const picked = selected.filter((id) => shown.some((c) => c.id === id))
  const record = contacts.find((c) => c.id === openId)

  const bulk = (keys: string[], change: Partial<CrmContact> | null, said: string) => {
    commit(change ? contacts.map((c) => (keys.includes(c.id) ? { ...c, ...change } : c)) : contacts.filter((c) => !keys.includes(c.id)))
    if (!change) { setSelected([]); if (openId && keys.includes(openId)) closePanel() }
    tell(`${said} ${keys.length} ${keys.length === 1 ? 'person' : 'people'}`, contacts)
  }

  const copyCsv = () => {
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`
    const csv = [['Name', 'Company', 'Email', 'Status', 'Owner'], ...shown.map((c) => [c.name, c.company, c.email, c.status, c.owner])].map((r) => r.map(cell).join(',')).join('\n')
    void navigator.clipboard?.writeText(csv).catch(() => {})
    tell(`Copied ${shown.length} rows as CSV`)
  }

  const errors = draft && {
    name: draft.name.trim() ? undefined : 'Enter a name.',
    email: /^\S+@\S+\.\S+$/.test(draft.email) ? undefined : 'Enter an email address, such as sam@company.com.',
  }
  const create = (event: FormEvent) => {
    event.preventDefault()
    setTried(true)
    if (!draft || errors?.name || errors?.email) return
    const id = `new-${contacts.length + 1}-${draft.email}`
    commit([{
      id, name: draft.name.trim(), email: draft.email.trim(), company: draft.company.trim() || 'No company', role: draft.role.trim(), phone: '',
      status: 'Lead', owner: currentUser, deals: [], tasks: [], activity: [{ id: 'created', kind: 'note', who: currentUser, text: 'Added to contacts.', date: today }],
    }, ...contacts])
    setQuery('')
    setFilters([])
    setTried(false)
    view(id)
    tell(`Added ${draft.name.trim()}`)
  }

  type Row = { id: string; name: string; company: string; status: CrmStatus; owner: string; value: number; last: string; contact: CrmContact }
  const columns: DataColumn<Row>[] = [
    {
      key: 'name', label: 'Person', width: '28%',
      render: (_, row) => (
        <span className={s.person}>
          <Avatar name={row.name} src={v2Avatar(row.name)} size="sm" />
          <span className={s.personText}>
            {/* reuse-ok: the name is the table's open control and reads as text, not as a button */}
            <button type="button" className={s.name} aria-current={openId === row.id || undefined} onClick={() => view(row.id)}>{row.name}</button>
            <small>{row.contact.role}</small>
          </span>
          {row.contact.favorite && <Star size={iconSize.sm} fill="currentColor" className={s.star} aria-label="Favorite" />}
        </span>
      ),
    },
    { key: 'company', label: 'Company' },
    { key: 'status', label: 'Status', render: (_, row) => <Badge tone={statusTone[row.status]} dot>{row.status}</Badge> },
    { key: 'owner', label: 'Owner' },
    { key: 'value', label: 'Open deals', numeric: true, render: (_, row) => (row.value ? money(row.value) : <span className={s.quiet}>None</span>) },
    { key: 'last', label: 'Last contact', render: (_, row) => <span className={s.last} data-cold={cold(row.contact) || undefined}>{shortDay(row.last)}{cold(row.contact) && ', going cold'}</span> },
  ]
  const rows: Row[] = shown.map((c) => ({ id: c.id, name: c.name, company: c.company, status: c.status, owner: c.owner, value: pipeline([c]), last: lastTouch(c), contact: c }))

  const failed = (
    <div className={s.page}>
      <EmptyState title="Contacts did not load" description="Nothing was lost. Check the connection and try again."
        action={<Button variant="secondary" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>} />
    </div>
  )

  const filtering = needle !== '' || filters.length > 0
  const people = (title: string, hint: string) => (
    <div className={s.page}>
      <div className={s.toolbar}>
        <div className={s.search}><SearchField label="Search people" placeholder="Search people" shortcut="/" value={query} onValueChange={setQuery} /></div>
        <FilterMenu label="Filter" align="start" active={filters}
          fields={[
            { id: 'status', label: 'Status', options: [...statuses] },
            { id: 'owner', label: 'Owner', options: owners },
          ]}
          onSelect={(chip) => setFilters((f) => [...f.filter((x) => x.id !== chip.id), chip])} />
      </div>
      <AnimatePresence initial={false}>
        {filters.length > 0 && (
          <motion.div key="chips" {...collapse}>
            <div className={s.chips}>
              <FilterToolbar variant="plain" label="Applied filters" filters={filters} onRemove={(id) => setFilters((f) => f.filter((x) => x.id !== id))} onClearAll={clearFilters} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {load === 'ready' && rows.length === 0 ? (
        filtering
          ? <EmptyState title="No people match" description="Try another word or remove a filter." action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>} />
          : <EmptyState title="Nobody here yet" description={hint} action={<Button variant="secondary" onClick={() => goTo('people')}>See everyone</Button>} />
      ) : (
        <SortableDataTable<Row>
          caption={title}
          title={title}
          description={`${money(pipeline(shown))} open pipeline`}
          itemName={{ one: 'person', other: 'people' }}
          rows={rows}
          columns={columns}
          rowKey="id"
          selectable
          selectedKeys={picked}
          onSelectionChange={setSelected}
          loading={load === 'loading'}
          bulkActions={(keys) => (
            <>
              <DropdownMenu label="Status" items={statuses.map((v) => ({ label: v, onSelect: () => bulk(keys, { status: v }, `Marked ${v.toLowerCase()}:`) }))} />
              <DropdownMenu label="Owner" items={owners.map((v) => ({ label: v, onSelect: () => bulk(keys, { owner: v }, `Assigned ${v.split(' ')[0]} to`) }))} />
              <Button size="sm" variant="ghost" onClick={() => bulk(keys, null, 'Deleted')}><Trash2 size={iconSize.sm} aria-hidden="true" /> Delete</Button>
            </>
          )}
        />
      )}
    </div>
  )

  type Company = { id: string; name: string; people: number; value: number; owner: string }
  const companies: Company[] = [...new Set(contacts.map((c) => c.company))].map((name) => {
    const list = contacts.filter((c) => c.company === name)
    return { id: name, name, people: list.length, value: pipeline(list), owner: list[0]!.owner }
  })
  const companyPage = (
    <div className={s.page}>
      <SortableDataTable<Company>
        caption="Companies"
        title="Accounts"
        itemName={{ one: 'company', other: 'companies' }}
        rows={companies}
        rowKey="id"
        loading={load === 'loading'}
        emptyMessage="Add a person to create the first company."
        defaultSort={{ key: 'value', direction: 'desc' }}
        columns={[
          {
            key: 'name', label: 'Company', width: '32%',
            render: (_, row) => (
              <span className={s.person}>
                <Avatar name={row.name} shape="square" size="sm" />
                {/* reuse-ok: the company name links to its people */}
                <button type="button" className={s.name} onClick={() => { goTo('people'); setQuery(''); setFilters([{ id: 'company', label: 'Company', value: row.name }]) }}>{row.name}</button>
              </span>
            ),
          },
          { key: 'people', label: 'People', numeric: true },
          { key: 'owner', label: 'Owner' },
          { key: 'value', label: 'Open deals', numeric: true, render: (_, row) => (row.value ? money(row.value) : <span className={s.quiet}>None</span>) },
        ]}
      />
    </div>
  )

  type DealRow = { id: string; name: string; person: string; stage: CrmStage; value: number; contact: CrmContact }
  const deals: DealRow[] = contacts.flatMap((c) => c.deals.map((d) => ({ id: `${c.id}-${d.id}`, name: d.name, person: c.name, stage: d.stage, value: d.value, contact: c })))
  const setStage = (row: DealRow, stage: CrmStage) => {
    commit(contacts.map((c) => (c.id === row.contact.id ? { ...c, deals: c.deals.map((d) => (`${c.id}-${d.id}` === row.id ? { ...d, stage } : d)) } : c)))
    tell(`Moved ${row.name} to ${stage}`, contacts)
  }
  const total = pipeline(contacts)
  const won = deals.filter((d) => d.stage === 'Won').reduce((a, d) => a + d.value, 0)
  const dealPage = (
    <div className={s.page}>
      <dl className={s.totals}>
        <div><dt>Open pipeline</dt><dd><AnimatedCounter value={total} prefix="$" /></dd></div>
        <div><dt>Won</dt><dd><AnimatedCounter value={won} prefix="$" /></dd></div>
      </dl>
      <SortableDataTable<DealRow>
        caption="Deals"
        title="All deals"
        itemName={{ one: 'deal', other: 'deals' }}
        rows={deals}
        rowKey="id"
        loading={load === 'loading'}
        emptyMessage="No deals yet."
        defaultSort={{ key: 'value', direction: 'desc' }}
        columns={[
          { key: 'name', label: 'Deal', width: '30%' },
          {
            key: 'person', label: 'Contact',
            // reuse-ok: the contact name opens the record and reads as text
            render: (_, row) => <button type="button" className={s.name} onClick={() => view(row.contact.id)}>{row.person}</button>,
          },
          {
            key: 'stage', label: 'Stage',
            render: (_, row) => <Select label={`Stage of ${row.name}`} variant="inline" value={row.stage} onValueChange={(v) => setStage(row, v as CrmStage)} options={stages.map((v) => ({ value: v, label: v }))} />,
          },
          { key: 'value', label: 'Value', numeric: true, render: (_, row) => money(row.value) },
        ]}
      />
    </div>
  )

  const tasks = contacts.flatMap((c) => c.tasks.map((t) => ({ ...t, contact: c })))
  const groups: [string, typeof tasks][] = [
    ['Overdue', tasks.filter((t) => !t.done && t.due < today)],
    ['Today', tasks.filter((t) => !t.done && t.due === today)],
    ['Upcoming', tasks.filter((t) => !t.done && t.due > today)],
    ['Done', tasks.filter((t) => t.done)],
  ]
  const toggle = (contact: CrmContact, task: CrmTask, done: boolean) => {
    commit(contacts.map((c) => (c.id === contact.id ? { ...c, tasks: c.tasks.map((t) => (t.id === task.id ? { ...t, done } : t)) } : c)))
    tell(done ? `Done: ${task.title}` : `Reopened: ${task.title}`, contacts)
  }
  const taskPage = (
    <div className={s.page}>
      {tasks.length === 0 && <EmptyState title="No tasks yet" description="Add one from a person's record." action={<Button variant="secondary" onClick={() => goTo('people')}>See people</Button>} />}
      <div className={s.tasks}>
        {groups.filter(([, list]) => list.length).map(([name, list]) => (
          <section key={name} aria-label={name}>
            <h3 className={s.groupTitle} data-late={name === 'Overdue' || undefined}>{name} <span>{list.length}</span></h3>
            <ul className={s.taskList}>
              <AnimatePresence initial={false}>
                {list.map((t) => (
                  <motion.li key={`${t.contact.id}-${t.id}`} {...collapse}>
                    <div className={s.task}>
                      <Checkbox label={t.title} description={`Due ${t.due === today ? 'today' : shortDay(t.due)}`} checked={t.done} onCheckedChange={(v) => toggle(t.contact, t, v === true)} />
                      <Button size="sm" variant="ghost" onClick={() => view(t.contact.id)}>{t.contact.name}</Button>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </section>
        ))}
      </div>
    </div>
  )

  // Copy CSV takes the people on screen, so only the people views offer it.
  const actions = (csv: boolean) => (
    <div className={s.actions}>
      {csv && <Button size="sm" variant="ghost" onClick={copyCsv}><Copy size={iconSize.sm} aria-hidden="true" /> Copy CSV</Button>}
      <Button size="sm" variant="primary" onClick={() => { back.remember(); setOpenId(null); setTried(false); setDraft(blank) }}><Plus size={iconSize.sm} aria-hidden="true" /> New person</Button>
    </div>
  )
  const item = (id: string, label: string, group: string, icon: NavItem['icon'], content: NavItem['content'], badge?: number): NavItem =>
    ({ id, label, group, icon, badge, content: load === 'error' ? failed : content, actions: actions(!['companies', 'deals', 'tasks'].includes(id)) })
  const items: NavItem[] = [
    item('people', 'People', 'Records', <UsersRound size={iconSize.md} />, people('Everyone', 'Add your first person to get started.'), contacts.length),
    item('companies', 'Companies', 'Records', <Building2 size={iconSize.md} />, companyPage, companies.length),
    item('deals', 'Deals', 'Records', <Handshake size={iconSize.md} />, dealPage, deals.filter((d) => d.stage !== 'Won' && d.stage !== 'Lost').length),
    item('tasks', 'Tasks', 'Records', <ListChecks size={iconSize.md} />, taskPage, tasks.filter((t) => !t.done).length),
    item('mine', 'My contacts', 'Saved views', <UserRound size={iconSize.md} />, people('My contacts', 'People you own show up here.'), inView('mine').length),
    item('favorites', 'Favorites', 'Saved views', <Star size={iconSize.md} />, people('Favorites', 'Mark a person as a favorite from their record.'), inView('favorites').length),
    item('cold', 'Going cold', 'Saved views', <Snowflake size={iconSize.md} />, people('Going cold', 'Everyone has been contacted in the last two weeks.'), inView('cold').length),
  ]

  const panel = draft ? {
    id: 'new',
    title: 'New person',
    description: 'Saved in this page only',
    content: (
      <form id="crm-new-person" className={s.record} onSubmit={create} noValidate>
        <Input label="Name" autoFocus value={draft.name} error={tried ? errors?.name : undefined} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        <Input label="Email" type="email" value={draft.email} error={tried ? errors?.email : undefined} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
        <Input label="Company" value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })} />
        <Input label="Role" value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} />
      </form>
    ),
    footer: (
      <div className={s.panelFoot}>
        <Button size="sm" variant="ghost" onClick={closePanel}>Cancel</Button>
        <Button size="sm" variant="primary" type="submit" form="crm-new-person">Add person</Button>
      </div>
    ),
  } : record ? {
    id: record.id,
    title: record.name,
    description: `Owned by ${record.owner}`,
    content: <ContactRecord key={record.id} contact={record} owners={owners} today={today} currentUser={currentUser} onChange={(change) => patch(record.id, change)} onNotice={tell} />,
  } : null

  return (
    <>
      <AppShell
        brand={workspace}
        height="full"
        items={items}
        page={page}
        onPageChange={goTo}
        footer={
          <p className={s.account}>
            <Avatar name={currentUser} src={v2Avatar(currentUser)} size="sm" />
            <span>{currentUser}<small>Sample records</small></span>
          </p>
        }
        panel={panel}
        onPanelClose={closePanel}
      />
      {toast && (
        <div className={s.toast}>
          <Toast key={toast.id} title={toast.title} duration={6000} onOpenChange={(o) => { if (!o) setToast(null) }}
            action={toast.undo ? { label: 'Undo', onClick: () => { commit(toast.undo!); setNote('Undone') } } : undefined} />
        </div>
      )}
      <Announce>{note}</Announce>
    </>
  )
}
