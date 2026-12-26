'use client'
import { motion } from 'motion/react'
import { Camera } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { draw, transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { kit, Row, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Slider } from '../slider/slider'

/** Choose or drop a photo, zoom it inside the circle, and watch upload progress on a ring. */
export function AvatarUploader({ name = 'Your profile', maxMb = 4, onUpload }: { name?: string; maxMb?: number; onUpload?: (file: File, zoom: number) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<{ file: File; url: string } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const uploading = progress > 0 && progress < 100
  useInterval(() => setProgress((p) => Math.min(100, p + 20)), uploading ? 180 : null)
  useEffect(() => () => { if (file) URL.revokeObjectURL?.(file.url) }, [file])
  const take = (f?: File) => {
    if (!f) return
    if (!f.type.startsWith('image/')) return setError('Choose an image file.')
    if (f.size > maxMb * 1024 * 1024) return setError(`Keep the image under ${maxMb} MB.`)
    setError('')
    setProgress(0)
    setFile({ file: f, url: URL.createObjectURL?.(f) ?? '' })
  }
  const drop = (e: DragEvent) => { e.preventDefault(); take(e.dataTransfer.files[0]) }
  return (
    <Stack>
      <Row wrap>
        <motion.button type="button" className={kit.bare} onClick={() => input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={drop} whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} transition={transitions.press} aria-label={`Change photo for ${name}`} style={{ position: 'relative', width: 'var(--space-24)', height: 'var(--space-24)', flex: 'none' }}>
          <span style={{ position: 'absolute', inset: 'var(--space-1)', borderRadius: '50%', overflow: 'hidden', background: 'var(--surface-muted)', display: 'grid', placeItems: 'center' }}>
            {file ? <img src={file.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})` }} /> : <Camera size={24} aria-hidden="true" />}
          </span>
          <svg viewBox="0 0 36 36" aria-hidden="true" style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
            {progress > 0 && <motion.circle cx="18" cy="18" r="17" fill="none" stroke={progress === 100 ? 'var(--success)' : 'var(--accent)'} strokeWidth="1.5" {...draw} animate={{ pathLength: progress / 100 }} />}
          </svg>
        </motion.button>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => take(e.target.files?.[0])} />
        <span role="status" className={kit.muted}>{uploading ? `Uploading ${progress}%` : progress === 100 ? 'Photo saved' : file ? file.file.name : 'Click or drop an image'}</span>
      </Row>
      {error && <p className={kit.danger} role="alert">{error}</p>}
      {file && (
        <>
          <Slider label="Zoom" min={1} max={3} step={0.1} value={zoom} onValueChange={setZoom} format={(v) => `${v.toFixed(1)}x`} />
          <Button onClick={() => { setProgress(1); onUpload?.(file.file, zoom) }} disabled={uploading}>Save photo</Button>
        </>
      )}
    </Stack>
  )
}
