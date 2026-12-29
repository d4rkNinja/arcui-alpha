'use client'
import { FileText, FlaskConical, FolderKanban, House, Inbox, MessageSquare, Route, Settings } from 'lucide-react'
import { useState } from 'react'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { AvatarGroup } from '../../components/data-display/avatar-group/avatar-group'
import { iconSize } from '../../design-system/tokens/tokens'
import { cx } from '../../utilities/cx'
import { AppShell, type NavItem } from './app-shell'
import { samplePage, sampleTeam } from './sidebar-rail-sample'
import styles from './sidebar-rail.module.css'

const icon = (Glyph: typeof House) => <Glyph size={iconSize.md} />

const items: NavItem[] = [
  { id: 'home', label: 'Home', icon: icon(House), content: samplePage('home') },
  { id: 'inbox', label: 'Inbox', icon: icon(Inbox), badge: 3, content: samplePage('inbox') },
  {
    id: 'projects', label: 'Projects', group: 'Work', icon: icon(FolderKanban), content: null,
    children: [
      { id: 'checkout', label: 'Checkout redesign', content: samplePage('checkout') },
      { id: 'billing', label: 'Billing migration', content: samplePage('billing') },
      { id: 'mobile', label: 'Mobile onboarding', content: samplePage('mobile') },
    ],
  },
  { id: 'roadmap', label: 'Roadmap', group: 'Work', icon: icon(Route), content: samplePage('roadmap') },
  { id: 'experiments', label: 'Experiments', group: 'Work', icon: icon(FlaskConical), content: samplePage('experiments') },
  { id: 'docs', label: 'Docs', group: 'Workspace', icon: icon(FileText), content: samplePage('docs') },
  { id: 'feedback', label: 'Feedback', group: 'Workspace', icon: icon(MessageSquare), content: samplePage('feedback') },
  { id: 'settings', label: 'Settings', group: 'Workspace', icon: icon(Settings), content: samplePage('settings') },
]

/** A product app shell whose sidebar folds to an icon rail (also with the [ key) and becomes a sheet on phones, with nested project pages and a breadcrumb. Sample data. */
export function SidebarRail({ className, defaultCollapsed = false, onCollapsedChange }: {
  /** Extra class on the root element. */
  className?: string
  /** Start with the sidebar folded to its icons. */
  defaultCollapsed?: boolean
  /** Called when the sidebar folds or unfolds, from the toggle or the [ key. */
  onCollapsedChange?: (collapsed: boolean) => void
}) {
  const [rail, setRail] = useState(defaultCollapsed)
  const change = (next: boolean) => { setRail(next); onCollapsedChange?.(next) }

  return (
    <div
      data-house=""
      onKeyDown={(e) => {
        if (e.key !== '[' || e.metaKey || e.ctrlKey || e.altKey) return
        // reuse-ok: this is a selector string that skips the [ shortcut inside fields, menus and dialogs
        if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]')) return
        e.preventDefault()
        change(!rail)
      }}
    >
      <AppShell
        brand="Northline"
        items={items}
        initial="checkout"
        rail={rail}
        onRailChange={change}
        height="full"
        breadcrumbs
        className={cx(styles.frame, className)}
        actions={<span className={styles.team}><AvatarGroup members={sampleTeam} max={3} size="sm" label="People on this project" expandable /></span>}
        footer={
          <div className={styles.account}>
            <Avatar name="Jordan Lee" size="sm" status="online" />
            <span className={styles.accountText}><span className={styles.accountName}>Jordan Lee</span><span className={styles.accountMail}>jordan@northline.example</span></span>
          </div>
        }
        railFooter={<Avatar name="Jordan Lee" size="sm" status="online" />}
      />
    </div>
  )
}
