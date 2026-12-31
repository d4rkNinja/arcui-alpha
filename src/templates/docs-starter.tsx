'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { BookOpen, History, Package, Wrench } from 'lucide-react'
import { PageIntro, TemplateShell, type TemplateProps } from './template-shell'
import { DocsSidebar } from '../blocks/navigation/docs-sidebar'
import { Timeline, type TimelineEvent } from '../components/data-display/timeline/timeline'
import styles from './template-shell.module.css'

const release = <Package size={iconSize.sm} aria-hidden="true" />
const releases: TimelineEvent[] = [
  { id: '3.2', at: '2026-09-22T10:00:00Z', icon: release, title: 'Version 3.2: usage records accept batches', meta: 'Up to 500 records in one request', detail: <p>Send an array to the usage records endpoint. A record that fails is reported by its index and the rest are kept.</p> },
  { id: '3.1', at: '2026-08-04T09:00:00Z', icon: release, title: 'Version 3.1: signing secrets can be rolled', meta: 'The old secret keeps working for 24 hours', detail: <p>Roll a secret from the endpoint details. Events sent during a deploy still verify against the previous one.</p> },
  { id: '3.0.4', at: '2026-07-16T14:00:00Z', icon: <Wrench size={iconSize.sm} aria-hidden="true" />, title: 'Fix: list projects returned archived projects twice', meta: 'Affected pages after the first one' },
  { id: '3.0', at: '2026-06-18T08:00:00Z', icon: release, title: 'Version 3.0: cursor pagination replaces page numbers', meta: 'Breaking change', detail: <p>Pass the cursor from the last response to read the next page. Page numbers are no longer accepted.</p> },
]
const now = Date.parse('2026-09-24T12:00:00Z')

export function DocsStarter({ brand }: TemplateProps) {
  const name = brand?.name ?? 'Northline'
  return <TemplateShell layout="site" brand={{ name, ...brand }} pages={[
    { id: 'docs', label: 'Docs', icon: <BookOpen size={iconSize.md} />, ownHeading: true, flush: true, content: <DocsSidebar title={`${name} API`} className={styles.docs} /> },
    { id: 'changes', label: 'Changelog', icon: <History size={iconSize.md} />, ownHeading: true, content: <div className={styles.narrow}>
      <PageIntro title="Changelog" lead="What changed in each version of the API." />
      <Timeline events={releases} now={now} label="Releases" headingLevel={2} />
    </div> },
  ]} />
}
