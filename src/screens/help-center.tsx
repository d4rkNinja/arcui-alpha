'use client'
import { Library, ChartColumn, Eye } from 'lucide-react'
import { Reorder } from 'motion/react'
import { useState } from 'react'
import { Screen, nav } from './screen-kit'
import { kit, Panel, Pill, Row } from '../components/kit/kit'
import { Button } from '../components/actions/button/button'
import { Textarea } from '../components/inputs/textarea/textarea'
import { SupportWidget } from '../blocks/support/support-widget'
import { RecordTable } from '../components/data-display/record-table/record-table'

function Library_() {
  const [articles, setArticles] = useState(['Reset your password', 'Invite your team', 'Export data'])
  const [open, setOpen] = useState(articles[0])
  const [bodies, setBodies] = useState<Record<string, string>>({})
  const [published, setPublished] = useState<string[]>([])
  return (
    <div className={kit.split} style={{ ['--split-b' as string]: '2fr' }}>
      <Panel title="Articles">
        <Reorder.Group axis="y" values={articles} onReorder={setArticles} className={kit.list}>
          {articles.map((a) => <Reorder.Item key={a} value={a} className={kit.item} style={{ cursor: 'grab' }}><button type="button" className={`${kit.bare} ${kit.grow}`} aria-current={open === a} onClick={() => setOpen(a)}>{a}</button></Reorder.Item>)}
        </Reorder.Group>
      </Panel>
      <Panel title={open} actions={<Pill tone={published.includes(open) ? 'success' : 'warning'}>{published.includes(open) ? 'Published' : 'Draft'}</Pill>}>
        <Textarea label="Article body" value={bodies[open] ?? `How to ${open.toLowerCase()}.`} onChange={(e) => { setBodies({ ...bodies, [open]: e.target.value }); setPublished(published.filter((p) => p !== open)) }} />
        <Row><Button disabled={published.includes(open)} onClick={() => setPublished([...published, open])}>Publish</Button></Row>
      </Panel>
    </div>
  )
}

/** Article library with editing and publishing, search insights and a preview of the public widget. */
export function HelpCenter() {
  return <Screen brand="Help center" items={[
    nav('library', 'Library', <Library size={16} />, <Library_ />),
    nav('insights', 'Insights', <ChartColumn size={16} />, <Panel title="Searches with no result"><RecordTable label="Searches" rows={[{ id: '1', query: 'refund policy', count: 24 }, { id: '2', query: 'sso setup', count: 11 }]} columns={[{ key: 'query', label: 'Query' }, { key: 'count', label: 'Times' }]} /></Panel>),
    nav('preview', 'Preview', <Eye size={16} />, <SupportWidget />),
  ]} />
}
