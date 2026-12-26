'use client'
import { LayoutGroup, motion } from 'motion/react'
import { FileText, Trash2, Upload } from 'lucide-react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useInterval } from '../../hooks/use-timers'
import { AnimatedList, kit, Meter, Panel, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { InlineEdit } from '../../components/inputs/inline-edit/inline-edit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { UsageMeter } from '../../components/feedback/usage-meter/usage-meter'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'

export type ManagedFile = { id: string; name: string; folder: string; mb: number; progress: number }
const sample: ManagedFile[] = [
  { id: 'brief', name: 'Project brief.pdf', folder: 'Documents', mb: 2, progress: 100 },
  { id: 'budget', name: 'Budget.csv', folder: 'Documents', mb: 1, progress: 100 },
  { id: 'hero', name: 'Hero render.png', folder: 'Media', mb: 38, progress: 100 },
  { id: 'demo', name: 'Demo reel.mp4', folder: 'Media', mb: 120, progress: 100 },
]

/** Folders, search, list or grid view, upload progress, in place rename, delete with undo and storage use. */
export function FileManager({ initial = sample, limitMb = 500, onUpload }: { initial?: ManagedFile[]; limitMb?: number; onUpload?: (files: File[]) => void }) {
  const [files, setFiles] = useState(initial)
  const [folder, setFolder] = useState('Documents')
  const [view, setView] = useState('list')
  const [query, setQuery] = useState('')
  const [removed, setRemoved] = useState<ManagedFile | null>(null)
  const [error, setError] = useState('')
  const folders = [...new Set([...initial.map((f) => f.folder), ...files.map((f) => f.folder)])]
  useInterval(() => setFiles((list) => list.map((f) => (f.progress < 100 ? { ...f, progress: Math.min(100, f.progress + 25) } : f))), files.some((f) => f.progress < 100) ? 300 : null)

  const shown = files.filter((f) => f.folder === folder && f.name.toLowerCase().includes(query.toLowerCase()))
  const used = (name: string) => files.filter((f) => f.folder === name).reduce((sum, f) => sum + f.mb, 0)

  const upload = (list: File[]) => {
    const total = files.reduce((sum, f) => sum + f.mb, 0)
    const next = list.map((f, i) => ({ id: `${f.name}-${files.length + i}`, name: f.name, folder, mb: Math.max(1, Math.round(f.size / 1048576)), progress: 0 }))
    if (total + next.reduce((sum, f) => sum + f.mb, 0) > limitMb) return setError('Not enough storage for that upload.')
    setError('')
    setFiles([...files, ...next])
    onUpload?.(list)
  }

  return (
    <Panel title="Files">
      <Row wrap>
        <SegmentedControl label="Folder" value={folder} onValueChange={setFolder} options={folders.map((f) => ({ value: f, label: f }))} />
        <SegmentedControl label="View" value={view} onValueChange={setView} options={[{ value: 'list', label: 'List' }, { value: 'grid', label: 'Grid' }]} />
      </Row>
      <Row wrap>
        <input className={`${kit.input} ${kit.grow}`} type="search" aria-label="Search files" placeholder="Search files" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className={kit.choice} style={{ width: 'auto' }}>
          <Upload size={16} aria-hidden="true" /> Upload
          <input type="file" multiple className={kit.srOnly} onChange={(e) => { upload([...(e.target.files ?? [])]); e.target.value = '' }} />
        </label>
      </Row>
      {error && <p role="alert" className={kit.danger}>{error}</p>}
      <LayoutGroup>
        <AnimatedList items={shown} getKey={(f) => f.id} label={`${folder} files`} className={view === 'grid' ? kit.grid : undefined}>
          {(file) => (
            <motion.div layout transition={transitions.layout} className={kit.item} style={view === 'grid' ? { flexDirection: 'column', alignItems: 'stretch' } : { flexWrap: 'wrap' }}>
              <FileText size={view === 'grid' ? 32 : 16} aria-hidden="true" />
              <span className={kit.grow}>
                <InlineEdit label={`Rename ${file.name}`} value={file.name} onSave={(name) => setFiles((list) => list.map((f) => (f.id === file.id ? { ...f, name } : f)))} />
                {file.progress < 100 ? <Meter label={`Uploading ${file.name}`} value={file.progress} /> : <span className={`${kit.muted} ${kit.small}`}>{file.mb} MB</span>}
              </span>
              <Button size="sm" iconOnly variant="ghost" aria-label={`Delete ${file.name}`} onClick={() => { setFiles(files.filter((f) => f.id !== file.id)); setRemoved(file) }}>
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            </motion.div>
          )}
        </AnimatedList>
      </LayoutGroup>
      {!shown.length && <EmptyState title="No files here" description={query ? 'Try a different search.' : 'Upload a file to fill this folder.'} />}
      {removed && (
        <Row between>
          <span role="status">Deleted {removed.name}</span>
          <Button size="sm" variant="secondary" onClick={() => { setFiles([...files, removed]); setRemoved(null) }}>Undo</Button>
        </Row>
      )}
      <UsageMeter label="Storage (MB)" limit={limitMb} segments={folders.map((f) => ({ id: f, label: f, value: used(f) }))} />
    </Panel>
  )
}
