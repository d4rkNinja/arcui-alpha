'use client'
import { UploadQueue } from './upload-queue'
import s from './upload-queue.module.css'

/** The queue with a file in every state, so pause, resume, retry and remove are all one click away. */
export function UploadQueueDemo() {
  return (
    <div className={s.demo}>
      <UploadQueue maxSize={100_000_000} />
      <p className={s.note}>Sample files up to 100 MB. Uploads are simulated and files you add stay on this device.</p>
    </div>
  )
}
