'use client'
import { useState } from 'react'
import { art } from '../../../utilities/art'
import SegmentedControl from '../segmented-control/segmented-control'
import { FileDropzone, type FileDropzoneUpload } from './file-dropzone'
import styles from './file-dropzone-demo.module.css'

/** A simulated upload that reports five steps and stops when the row is removed. */
const upload: FileDropzoneUpload = (_item, { onProgress, signal }) => new Promise<void>((resolve, reject) => {
  let done = 0
  const timer = setInterval(() => {
    done += 20
    onProgress(done)
    if (done >= 100) { clearInterval(timer); resolve() }
  }, 180)
  signal.addEventListener('abort', () => { clearInterval(timer); reject(new Error('Cancelled')) })
})

/** Ticket attachments with a finished, a failed and a previewed file, and the whole control locked on demand. */
export function FileDropzoneDemo() {
  const [state, setState] = useState('open')
  const closed = state === 'closed'
  return (
    <div className={styles.scene}>
      <FileDropzone
        label={closed ? 'Attachments are closed' : 'Attach to this ticket'}
        description={closed ? 'Reopen the ticket to add files' : 'Drop, paste or browse'}
        note="Images, PDF or video, up to 10 MB each"
        accept="image/*,video/*,.pdf"
        maxSize={10 * 1024 * 1024}
        disabled={closed}
        showSummary
        onUpload={upload}
        defaultItems={[
          { id: 'a', name: 'checkout-error.png', size: 640_000, status: 'uploaded', preview: art.coast },
          { id: 'b', name: 'invoice-0482.pdf', size: 212_000, status: 'uploaded' },
          { id: 'c', name: 'screen-recording.mp4', size: 7_340_000, status: 'failed', error: 'Upload timed out', retryable: true },
        ]}
      />
      <SegmentedControl label="Ticket state" value={state} onValueChange={setState} options={[{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }]} />
      <p className={styles.note}>Sample upload. Files never leave this page.</p>
    </div>
  )
}
