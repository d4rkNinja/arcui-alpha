'use client'
import { FolderOpen } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { UploadQueue, type UploadQueueItem } from './upload-queue'
import s from './upload-queue.module.css'

const pressKit: UploadQueueItem[] = [
  { id: 'kit-1', name: 'Spring lookbook.pdf', size: 4_800_000, progress: 0.42, status: 'uploading' },
  { id: 'kit-2', name: 'Lighthouse at dusk.mp4', size: 48_000_000, progress: 0.18, status: 'paused' },
  { id: 'kit-3', name: 'Masthead logo.png', size: 380_000, progress: 1, status: 'done' },
  { id: 'kit-4', name: 'Print archive.zip', size: 9_100_000, progress: 0.61, status: 'error' },
]

/** The reference state: the queue filling a shared drive folder, with files in every state so pause, resume, retry and remove are all one click away. */
export function UploadQueueDemo() {
  return (
    <div className={s.demo} data-house="">
      <div className={s.demoHead}>
        <h3 className={s.demoTitle}><FolderOpen size={iconSize.md} aria-hidden="true" />Press kit</h3>
        <span className={s.demoPath}>Shared drive · Lantern launch</span>
      </div>
      <UploadQueue title="Uploads" defaultItems={pressKit} />
      <p className={s.muted}>Sample files. Uploads are simulated in the browser, and files you add never leave the device.</p>
    </div>
  )
}
