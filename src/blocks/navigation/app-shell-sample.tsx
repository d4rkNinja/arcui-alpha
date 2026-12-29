'use client'
import { Archive, BarChart3, Bell, FolderKanban, LayoutDashboard, Plus, Settings, Users } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../../components/data-display/avatar/avatar'
import type { Workspace } from '../../components/navigation/workspace-switcher/workspace-switcher'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { iconSize } from '../../design-system/tokens/tokens'
import { ShellSearch } from './app-shell-search'
import type { AppShellProps, NavItem } from './app-shell'
import css from './app-shell-sample.module.css'

type Project = { id: string; name: string; owner: string; due: string; status: 'On track' | 'At risk' | 'Done'; open: number; archived?: boolean }
type Deploy = { id: string; service: string; commit: string; by: string; when: string; took: string; status: 'Live' | 'Failed' }

const startProjects: Project[] = [
  { id: 'billing', name: 'Billing migration', owner: 'Mina Rahal', due: '14 June', status: 'On track', open: 8 },
  { id: 'mobile', name: 'Mobile onboarding', owner: 'Theo Watts', due: '21 June', status: 'At risk', open: 13 },
  { id: 'sso', name: 'Single sign-on', owner: 'June Park', due: '28 June', status: 'On track', open: 5 },
  { id: 'search', name: 'Search rewrite', owner: 'Ravi Menon', due: '5 July', status: 'On track', open: 11 },
  { id: 'audit', name: 'Audit log export', owner: 'Mina Rahal', due: '2 May', status: 'Done', open: 0, archived: true },
]

const deploys: Deploy[] = [
  { id: 'd1', service: 'Billing API', commit: 'a41f9c2', by: 'Mina Rahal', when: '12 min ago', took: '2m 14s', status: 'Live' },
  { id: 'd2', service: 'Web app', commit: '7be03d8', by: 'Theo Watts', when: '1 hour ago', took: '3m 02s', status: 'Live' },
  { id: 'd3', service: 'Email worker', commit: 'c09e51a', by: 'June Park', when: '3 hours ago', took: '48s', status: 'Failed' },
  { id: 'd4', service: 'Docs site', commit: '52d8f11', by: 'Ravi Menon', when: 'Yesterday', took: '1m 36s', status: 'Live' },
]

const reports = [
  { id: 'revenue', name: 'Revenue summary', period: 'May', lines: [['Invoiced', '$84,200'], ['Collected', '$65,800'], ['Outstanding', '$18,400']] },
  { id: 'delivery', name: 'Delivery review', period: 'May', lines: [['Tasks closed', '142'], ['Median cycle time', '3.4 days'], ['Reopened', '6']] },
  { id: 'capacity', name: 'Team capacity', period: 'June', lines: [['Planned hours', '1,280'], ['Booked hours', '1,096'], ['Unbooked', '184']] },
]

const members = [
  { name: 'Mina Rahal', email: 'mina@northline.example', role: 'Owner' },
  { name: 'Theo Watts', email: 'theo@northline.example', role: 'Admin' },
  { name: 'June Park', email: 'june@northline.example', role: 'Member' },
  { name: 'Ravi Menon', email: 'ravi@northline.example', role: 'Member' },
]

const workspaces: Workspace[] = [
  { id: 'studio', name: 'Northline Studio', plan: 'Team plan' },
  { id: 'labs', name: 'Northline Labs', plan: 'Free plan' },
  { id: 'personal', name: 'Personal', plan: 'Free plan' },
]

const tone = { 'On track': 'ok', 'At risk': 'warn', Done: 'muted', Live: 'ok', Failed: 'bad' } as const

function Status({ value }: { value: keyof typeof tone }) {
  return <span className={css.status} data-tone={tone[value]}><span aria-hidden="true" className={css.dot} />{value}</span>
}

function Section({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <section className={css.section} aria-label={title}>
      <div className={css.sectionHead}>
        <h3>{title}</h3>
        {detail && <p>{detail}</p>}
      </div>
      {children}
    </section>
  )
}

function Rows({ rows, selected, onOpen }: { rows: { id: string; lead?: ReactNode; title: string; detail: string; end: ReactNode }[]; selected?: string; onOpen?: (id: string) => void }) {
  return (
    <ul className={css.rows}>
      <GlideHighlight hover="[data-row]" className={css.glide} />
      {rows.map((row) => {
        const body = (
          <>
            {row.lead}
            <span className={css.text}><span className={css.name}>{row.title}</span><span className={css.meta}>{row.detail}</span></span>
            <span className={css.end}>{row.end}</span>
          </>
        )
        return (
          <li key={row.id}>
            {onOpen ? (
              // reuse-ok: a list row that opens its detail is one hit area with several pieces of text
              <button type="button" data-row="" className={css.row} aria-expanded={selected === row.id} onClick={() => onOpen(row.id)}>{body}</button>
            ) : <div data-row="" className={css.row}>{body}</div>}
          </li>
        )
      })}
    </ul>
  )
}

const Facts = ({ facts }: { facts: [string, ReactNode][] }) => (
  <dl className={css.facts}>
    {facts.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}
  </dl>
)

function Notifications() {
  const [unread, setUnread] = useState(true)
  return (
    <Button iconOnly variant="ghost" size="sm" aria-label={unread ? 'View notifications, 3 unread' : 'Notifications read'} onClick={() => setUnread(false)}>
      <span className={css.bell}><Bell size={iconSize.md} aria-hidden="true" />{unread && <span className={css.bellDot} aria-hidden="true" />}</span>
    </Button>
  )
}

/** Everything AppShell shows when it is given no pages: a small product workspace whose navigation, tabs, search and panel all work. */
export function useSampleShell(): AppShellProps {
  const [projects, setProjects] = useState(startProjects)
  const [page, setPage] = useState<string | undefined>(undefined)
  const [selected, setSelected] = useState<{ kind: 'project' | 'deploy' | 'report'; id: string } | null>(null)
  const active = projects.filter((p) => !p.archived)
  const archived = projects.filter((p) => p.archived)
  const opened = (kind: string) => (selected?.kind === kind ? selected.id : undefined)

  const addProject = () => {
    const n = projects.length - startProjects.length + 1
    const id = `new-${n}`
    setProjects((all) => [{ id, name: n > 1 ? `Untitled project ${n}` : 'Untitled project', owner: 'Mina Rahal', due: 'No date', status: 'On track', open: 0 }, ...all])
    setPage('projects')
    setSelected({ kind: 'project', id })
  }
  const newProject = <Button size="sm" onClick={addProject}><Plus size={iconSize.md} aria-hidden="true" /> New project</Button>

  const projectRows = (list: Project[]) => (
    <Rows
      selected={opened('project')}
      onOpen={(id) => setSelected({ kind: 'project', id })}
      rows={list.map((p) => ({ id: p.id, lead: <Avatar name={p.name} shape="square" size="sm" />, title: p.name, detail: `${p.owner}, due ${p.due}`, end: <Status value={p.status} /> }))}
    />
  )

  const items: NavItem[] = [
    {
      id: 'overview',
      label: 'Overview',
      icon: <LayoutDashboard size={iconSize.md} />,
      description: 'Sample data for Northline Studio, a product team of twelve.',
      actions: newProject,
      content: (
        <>
          <dl className={css.stats}>
            <div><dt>Active projects</dt><dd><AnimatedCounter value={active.length} /></dd></div>
            <div><dt>Deploys this week</dt><dd>14</dd></div>
            <div><dt>Open invoices</dt><dd>$18,400</dd></div>
          </dl>
          <Section title="Recent deploys">
            <Rows
              selected={opened('deploy')}
              onOpen={(id) => setSelected({ kind: 'deploy', id })}
              rows={deploys.map((d) => ({ id: d.id, title: d.service, detail: `${d.by}, ${d.when}`, end: <Status value={d.status} /> }))}
            />
          </Section>
        </>
      ),
    },
    {
      id: 'projects',
      label: 'Projects',
      icon: <FolderKanban size={iconSize.md} />,
      badge: active.length,
      actions: newProject,
      content: null,
      tabs: [
        { id: 'active', label: 'Active', count: active.length, content: <Section title="Current projects" detail="Choose a project to see its details.">{projectRows(active)}</Section> },
        { id: 'archived', label: 'Archived', count: archived.length, content: <Section title="Archived projects">{projectRows(archived)}</Section> },
      ],
    },
    {
      id: 'reports',
      label: 'Reports',
      icon: <BarChart3 size={iconSize.md} />,
      content: (
        <Section title="Studio reports" detail="Sample figures, refreshed on the first of the month.">
          <Rows selected={opened('report')} onOpen={(id) => setSelected({ kind: 'report', id })} rows={reports.map((r) => ({ id: r.id, title: r.name, detail: `${r.lines[0][0]} ${r.lines[0][1]}`, end: r.period }))} />
        </Section>
      ),
    },
    {
      id: 'members',
      label: 'Members',
      group: 'Manage',
      icon: <Users size={iconSize.md} />,
      content: (
        <Section title="People" detail="4 of 12 shown.">
          <Rows rows={members.map((m) => ({ id: m.email, lead: <Avatar name={m.name} size="sm" />, title: m.name, detail: m.email, end: m.role }))} />
        </Section>
      ),
    },
    {
      id: 'settings',
      label: 'Settings',
      group: 'Manage',
      icon: <Settings size={iconSize.md} />,
      content: (
        <Section title="Workspace">
          <Facts facts={[['Name', 'Northline Studio'], ['Region', 'London'], ['Plan', 'Team, 12 of 15 seats'], ['Sign in', 'Single sign-on required']]} />
        </Section>
      ),
    },
  ]

  const project = selected?.kind === 'project' ? projects.find((p) => p.id === selected.id) : undefined
  const deploy = selected?.kind === 'deploy' ? deploys.find((d) => d.id === selected.id) : undefined
  const report = selected?.kind === 'report' ? reports.find((r) => r.id === selected.id) : undefined

  const panel = project
    ? {
        id: project.id,
        title: project.name,
        description: `Owned by ${project.owner}`,
        content: <Facts facts={[['Status', <Status key="s" value={project.status} />], ['Due', project.due], ['Open tasks', project.open]]} />,
        footer: (
          <Button variant="secondary" size="sm" onClick={() => { setProjects((all) => all.map((p) => (p.id === project.id ? { ...p, archived: !p.archived } : p))); setSelected(null) }}>
            <Archive size={iconSize.md} aria-hidden="true" /> {project.archived ? 'Restore project' : 'Archive project'}
          </Button>
        ),
      }
    : deploy
      ? {
          id: deploy.id,
          title: deploy.service,
          description: `Deployed ${deploy.when.toLowerCase()} by ${deploy.by}`,
          content: <Facts facts={[['Status', <Status key="s" value={deploy.status} />], ['Branch', 'main'], ['Commit', <span key="c" className={css.mono}>{deploy.commit}</span>], ['Build time', deploy.took]]} />,
          footer: <CopyButton value={deploy.commit} label="Copy commit" size="md" />,
        }
      : report
        ? { id: report.id, title: report.name, description: `${report.period}, sample figures`, content: <Facts facts={report.lines.map(([a, b]) => [a, b])} /> }
        : null

  const commands = [
    ...items.map((i) => ({ id: i.id, label: i.label, group: 'Pages', icon: i.icon })),
    ...projects.map((p) => ({ id: `project:${p.id}`, label: p.name, group: 'Projects', description: `Owned by ${p.owner}` })),
  ]

  return {
    brand: 'Northline',
    items,
    page,
    onPageChange: setPage,
    workspaces,
    search: (
      <ShellSearch
        items={commands}
        onSelect={(item) => {
          const id = item.id.startsWith('project:') ? item.id.slice('project:'.length) : null
          setPage(id ? 'projects' : item.id)
          setSelected(id ? { kind: 'project', id } : null)
        }}
      />
    ),
    panel,
    onPanelClose: () => setSelected(null),
    actions: <Notifications />,
    footer: (
      <div className={css.account}>
        <Avatar name="Mina Rahal" size="sm" />
        <span className={css.text}><span className={css.name}>Mina Rahal</span><span className={css.meta}>mina@northline.example</span></span>
      </div>
    ),
  }
}
