'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, animate, motion, useMotionValue, type MotionStyle } from 'motion/react'
import { AlertCircle, Camera, Check, ImagePlus, Minus, Plus } from 'lucide-react'
import { useCallback, useEffect, useId, useImperativeHandle, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type Ref } from 'react'
import { collapse, fade, shake, success, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { art } from '../../../utilities/art'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { Switch } from '../switch/switch'
import { InlineCounter } from '../../kit/kit'
import s from './avatar-uploader.module.css'

export type AvatarUploadError = { code: 'type' | 'size' | 'decode' | 'upload'; message: string }
export type AvatarUploaderHandle = { open: () => void; selectFile: (file: File) => void }
export type AvatarUploadContext = { report: (progress: number) => void; signal: AbortSignal; original: File }

const CROP = 184
const STAGE = 232
const typeNames: Record<string, string> = { 'image/png': 'PNG', 'image/jpeg': 'JPG', 'image/webp': 'WebP', 'image/gif': 'GIF', 'image/avif': 'AVIF' }

export interface AvatarUploaderProps {
  /** Person's name, used for the initials shown when there is no portrait and for labels. */
  name?: string
  /** Current portrait URL. Changing it replaces the portrait on show. */
  src?: string
  /** Receives the cropped square image. Call report with 0 to 1 as bytes go out. Resolve with the stored URL, or with nothing to keep the local crop. Reject to show the message. */
  onUpload?: (image: Blob, context: AvatarUploadContext) => Promise<string | void>
  /** Called after Remove. */
  onRemove?: () => void
  /** Called each time an error message is shown. */
  onError?: (error: AvatarUploadError) => void
  /** MIME types that are accepted. */
  accept?: string[]
  /** Largest file in bytes. Checked before the image is decoded. */
  maxSize?: number
  /** Side of the portrait in px while not cropping. */
  size?: number
  /** Side of the square image passed to onUpload, in px. */
  outputSize?: number
  /** Panel title and the group's accessible name. */
  label?: string
  /** Text for the Accepts row. Defaults to the accepted types and the size limit. */
  hint?: string
  /** Blocks picking, dropping and removing. */
  disabled?: boolean
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
  /** Handle with open() and selectFile(file). */
  ref?: Ref<AvatarUploaderHandle>
}

type Phase = 'idle' | 'crop' | 'uploading' | 'settling' | 'error'
type Pending = { file: File; url: string; nw: number; nh: number; img: HTMLImageElement }

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('')

/** Stand-in used when no onUpload is given. It reports steady progress and then resolves. */
function simulateUpload(_image: Blob, { report, signal }: AvatarUploadContext): Promise<void> {
  return new Promise((resolve) => {
    let p = 0
    const id = window.setInterval(() => {
      p = Math.min(1, p + 0.12)
      report(p)
      if (p >= 1) { window.clearInterval(id); resolve() }
    }, 120)
    signal.addEventListener('abort', () => { window.clearInterval(id); resolve() }, { once: true })
  })
}

/** Portrait uploader: pick or drop an image, frame it with drag and zoom, then a ring around the portrait fills while it uploads. */
export function AvatarUploader({
  name = 'Maya Chen', src = v2Avatar('Maya Chen', 192), onUpload, onRemove, onError, accept = ['image/png', 'image/jpeg', 'image/webp'], maxSize = 5 * 1024 * 1024, size = 112, outputSize = 512,
  label = 'Profile photo', hint, disabled, className, style, ref,
}: AvatarUploaderProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [photo, setPhoto] = useState<string | undefined>(src)
  const [seenSrc, setSeenSrc] = useState(src)
  if (src !== seenSrc) {
    setSeenSrc(src)
    setPhoto(src)
  }
  const [phase, setPhase] = useState<Phase>('idle')
  const [pending, setPending] = useState<Pending | null>(null)
  const [zoom, setZoom] = useState(1)
  const [dragging, setDragging] = useState(false)
  const [over, setOver] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [known, setKnown] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [live, setLive] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const uploadButton = useRef<HTMLButtonElement>(null)
  const cropArea = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const zoomRef = useRef(1)
  const raw = useRef({ x: 0, y: 0 })
  const points = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef(0)
  const controller = useRef<AbortController | null>(null)
  const last = useRef<{ blob: Blob; original: File; previewUrl: string } | null>(null)
  const urls = useRef<string[]>([])
  const later = useTimeout()
  const mx = useMotionValue(0)
  const my = useMotionValue(0)

  useEffect(() => () => {
    controller.current?.abort()
    urls.current.forEach((u) => URL.revokeObjectURL?.(u))
  }, [])

  const track = (url: string) => { urls.current.push(url); return url }
  const release = (url?: string | null) => {
    if (!url || !url.startsWith('blob:')) return
    URL.revokeObjectURL?.(url)
    urls.current = urls.current.filter((u) => u !== url)
  }

  const crop = phase === 'crop'
  const busy = phase === 'uploading' || phase === 'settling' || phase === 'error'
  const typesText = accept.map((t) => typeNames[t] ?? t.replace('image/', '').toUpperCase()).join(', ').replace(/, ([^,]*)$/, ' or $1')
  const limitMb = Math.round(maxSize / 1024 / 1024)
  const hintText = hint ?? `${typesText}, up to ${limitMb} MB`

  const fail = useCallback((code: AvatarUploadError['code'], message: string) => {
    setError(message)
    setNotice('')
    setLive(message)
    onError?.({ code, message })
  }, [onError])

  const selectFile = useCallback((file: File) => {
    if (disabled) return
    if (!accept.includes(file.type)) return fail('type', `That file is not a supported image. Use ${typesText}.`)
    if (file.size > maxSize) return fail('size', `That file is ${(file.size / 1024 / 1024).toFixed(1)} MB and the limit is ${limitMb} MB.`)
    if (typeof URL.createObjectURL !== 'function') return fail('decode', 'This browser cannot open that image.')
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      track(url)
      release(pending?.url)
      zoomRef.current = 1
      raw.current = { x: 0, y: 0 }
      mx.set(0)
      my.set(0)
      setZoom(1)
      setError('')
      setNotice('')
      setPending({ file, url, nw: img.naturalWidth || 1, nh: img.naturalHeight || 1, img })
      setPhase('crop')
      setLive('Position your photo. Drag to move and use the slider to zoom.')
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      fail('decode', 'That image could not be opened. Try another file.')
    }
    img.src = url
  }, [accept, disabled, fail, typesText, maxSize, limitMb, mx, my, pending?.url])

  useImperativeHandle(ref, () => ({ open: () => input.current?.click(), selectFile }), [selectFile])

  useEffect(() => {
    if (crop) cropArea.current?.focus({ preventScroll: true })
  }, [crop])

  // Geometry: the image is scaled so its short side fills the crop window at zoom 1.
  const base = pending ? CROP / Math.min(pending.nw, pending.nh) : 1
  const dispW = pending ? pending.nw * base * zoom : CROP
  const dispH = pending ? pending.nh * base * zoom : CROP
  const bounds = (z: number) => pending ? { x: Math.max(0, (pending.nw * base * z - CROP) / 2), y: Math.max(0, (pending.nh * base * z - CROP) / 2) } : { x: 0, y: 0 }
  const soft = (v: number, max: number) => (Math.abs(v) <= max ? v : Math.sign(v) * (max + Math.min(CROP / 4, (Math.abs(v) - max) * 0.35)))

  const place = (x: number, y: number, z: number, follow: boolean) => {
    const b = bounds(z)
    const target = { x: clamp(x, -b.x, b.x), y: clamp(y, -b.y, b.y) }
    if (follow) {
      raw.current = { x, y }
      mx.set(soft(x, b.x))
      my.set(soft(y, b.y))
      return
    }
    raw.current = target
    if (reduced) { mx.set(target.x); my.set(target.y) } else { void animate(mx, target.x, transitions.press); void animate(my, target.y, transitions.press) }
  }
  const zoomTo = (next: number, focus?: { x: number; y: number }) => {
    const z = clamp(next, 1, 3)
    const ratio = z / zoomRef.current
    const f = focus ?? { x: 0, y: 0 }
    const x = f.x - (f.x - raw.current.x) * ratio
    const y = f.y - (f.y - raw.current.y) * ratio
    zoomRef.current = z
    setZoom(z)
    place(x, y, z, false)
  }
  const center = () => {
    const r = stage.current?.getBoundingClientRect()
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: 0, y: 0 }
  }

  useEffect(() => {
    const el = stage.current
    if (!crop || !el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const c = center()
      zoomTo(zoomRef.current * Math.exp(-e.deltaY * 0.0015), { x: e.clientX - c.x, y: e.clientY - c.y })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    setDragging(true)
    if (points.current.size === 2) {
      const [a, b] = [...points.current.values()]
      pinch.current = Math.hypot(a.x - b.x, a.y - b.y)
    }
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const prev = points.current.get(e.pointerId)
    if (!prev) return
    const next = { x: e.clientX, y: e.clientY }
    points.current.set(e.pointerId, next)
    if (points.current.size === 1) {
      place(raw.current.x + next.x - prev.x, raw.current.y + next.y - prev.y, zoomRef.current, true)
    } else if (points.current.size === 2) {
      const [a, b] = [...points.current.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinch.current > 0) {
        const c = center()
        const z = clamp(zoomRef.current * (dist / pinch.current), 1, 3)
        const ratio = z / zoomRef.current
        const f = { x: (a.x + b.x) / 2 - c.x, y: (a.y + b.y) / 2 - c.y }
        zoomRef.current = z
        setZoom(z)
        place(f.x - (f.x - raw.current.x) * ratio, f.y - (f.y - raw.current.y) * ratio, z, true)
      }
      pinch.current = dist
    }
  }
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    points.current.delete(e.pointerId)
    if (points.current.size === 0) {
      setDragging(false)
      place(raw.current.x, raw.current.y, zoomRef.current, false)
    }
  }

  const cancelCrop = () => {
    release(pending?.url)
    setPending(null)
    setPhase('idle')
    setLive('Cropping cancelled')
  }
  const previous = useRef<Phase>('idle')
  useEffect(() => {
    if (previous.current === 'crop' && phase === 'idle') uploadButton.current?.focus({ preventScroll: true })
    previous.current = phase
  }, [phase])

  const cropBlob = async (p: Pending): Promise<Blob> => {
    const scale = base * zoomRef.current
    const sideSize = CROP / scale
    const cx = p.nw / 2 - raw.current.x / scale
    const cy = p.nh / 2 - raw.current.y / scale
    const canvas = document.createElement('canvas')
    canvas.width = outputSize
    canvas.height = outputSize
    const ctx = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent) ? null : canvas.getContext('2d')
    if (!ctx) return p.file
    ctx.drawImage(p.img, cx - sideSize / 2, cy - sideSize / 2, sideSize, sideSize, 0, 0, outputSize, outputSize)
    const type = p.file.type === 'image/png' ? 'image/png' : 'image/jpeg'
    return new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? p.file), type, 0.92))
  }

  const startUpload = async (blob: Blob, original: File, previewUrl: string) => {
    controller.current?.abort()
    const ctl = new AbortController()
    controller.current = ctl
    last.current = { blob, original, previewUrl }
    setPhase('uploading')
    setProgress(0)
    setKnown(false)
    setError('')
    setLive('Uploading photo')
    let milestone = 0
    try {
      const result = await (onUpload ?? simulateUpload)(blob, {
        original,
        signal: ctl.signal,
        report: (v) => {
          setKnown(true)
          setProgress(clamp(v, 0, 1))
          const step = Math.floor(clamp(v, 0, 1) * 4)
          if (step > milestone) { milestone = step; setLive(`Uploaded ${step * 25}%`) }
        },
      })
      if (ctl.signal.aborted) return
      setProgress(1)
      const next = typeof result === 'string' ? result : previewUrl
      setPhase('settling')
      setLive('Photo saved')
      later(() => {
        if (typeof result === 'string') release(previewUrl)
        setPhoto(next)
        setPreview(null)
        setPhase('idle')
        setNotice('Photo saved')
        later(() => setNotice(''), 2400)
      }, 620)
    } catch (e) {
      if (ctl.signal.aborted) return
      const message = e instanceof Error && e.message ? e.message : 'The upload did not finish. Your current photo is unchanged.'
      setPhase('error')
      fail('upload', message)
    }
  }

  const save = async () => {
    if (!pending) return
    const blob = await cropBlob(pending)
    const url = blob === pending.file ? pending.url : track(URL.createObjectURL?.(blob) ?? pending.url)
    setPreview(url)
    const original = pending.file
    setPending(null)
    if (url !== pending.url) release(pending.url)
    void startUpload(blob, original, url)
  }
  const discard = () => {
    controller.current?.abort()
    release(preview)
    setPreview(null)
    setPhase('idle')
    setError('')
  }
  const remove = () => {
    if (disabled) return
    setPhoto(undefined)
    setNotice('')
    setError('')
    setLive('Photo removed')
    onRemove?.()
  }

  const onCropKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = (e.shiftKey ? 0.1 : 0.02) * CROP
    const b = raw.current
    if (e.key === 'ArrowLeft') place(b.x - step, b.y, zoomRef.current, false)
    else if (e.key === 'ArrowRight') place(b.x + step, b.y, zoomRef.current, false)
    else if (e.key === 'ArrowUp') place(b.x, b.y - step, zoomRef.current, false)
    else if (e.key === 'ArrowDown') place(b.x, b.y + step, zoomRef.current, false)
    else if (e.key === '+' || e.key === '=') zoomTo(zoomRef.current + 0.2)
    else if (e.key === '-' || e.key === '_') zoomTo(zoomRef.current - 0.2)
    else if (e.key === '0') { zoomRef.current = 1; setZoom(1); place(0, 0, 1, false) }
    else if (e.key === 'Enter') void save()
    else if (e.key === 'Escape') cancelCrop()
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const stageSize = crop ? STAGE : size
  const windowSize = crop ? CROP : size
  const spring = reduced ? transitions.instant : transitions.spring
  const shown = busy ? preview ?? photo : photo
  const pct = Math.round(progress * 100)
  const picLabel = photo ? 'Change' : 'Add'
  const picStyle: MotionStyle = { x: mx, y: my, width: dispW, height: dispH, marginLeft: -dispW / 2, marginTop: -dispH / 2, left: '50%', top: '50%' }
  const sweeping = phase === 'uploading' && !known

  const showPercent = phase === 'uploading' && known
  return (
    <div
      data-house="" className={cx(s.root, className)} style={style} role="group" aria-label={label}
      onDragOver={(e) => { if (disabled || busy || crop) return; e.preventDefault(); setOver(true) }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false) }}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !busy && !crop) selectFile(f) }}
    >
      <input ref={input} type="file" className={s.file} accept={accept.join(',')} tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) selectFile(f) }} />
      <div className={s.body} data-crop={crop || undefined} data-over={over || undefined}>
        <motion.div className={s.portrait} animate={phase === 'error' && !reduced ? shake.animate : { x: 0 }} transition={shake.transition}>
          <motion.div ref={stage} className={cx(s.stage, crop && s.stageCrop)} initial={false} animate={{ width: stageSize, height: stageSize }} transition={spring}>
            {crop && pending && <motion.img className={cx(s.dim, dragging && s.dimLit)} src={pending.url} alt="" draggable={false} style={picStyle} />}
            <motion.div className={cx(s.window, crop && s.windowCrop, over && s.over)} initial={false} animate={{ width: windowSize, height: windowSize }} transition={spring}>
              {!crop && (
                <button type="button" className={s.portraitButton} disabled={disabled || busy} aria-label={`${picLabel} ${label.toLowerCase()}`} onClick={() => input.current?.click()}>
                  <motion.span className={s.imageWrap} initial={false} animate={{ scale: (busy || over) && !reduced ? 0.94 : 1 }} transition={reduced ? transitions.instant : transitions.press}>
                    {shown ? <img className={s.cover} src={shown} alt="" draggable={false} /> : <span className={s.initials}>{initialsOf(name)}</span>}
                  </motion.span>
                  {busy && <span className={s.scrim} />}
                  <span className={s.caption} aria-hidden="true"><ImagePlus size={iconSize.xl} aria-hidden="true" /></span>
                </button>
              )}
              {crop && pending && (
                <div
                  ref={cropArea} className={s.cropArea} role="group" tabIndex={0} aria-label="Crop area. Arrow keys move the image, plus and minus zoom, 0 resets, Enter keeps the crop, Escape cancels." onKeyDown={onCropKey}
                  onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
                >
                  <motion.img className={s.pic} src={pending.url} alt="" draggable={false} style={picStyle} />
                  <span className={cx(s.guides, dragging && s.guidesOn)} aria-hidden="true" />
                </div>
              )}
            </motion.div>
          </motion.div>
          {busy && (
            <svg className={s.ring} viewBox="0 0 100 100" aria-hidden="true" data-sweep={sweeping || undefined}>
              <circle className={s.ringTrack} cx="50" cy="50" r="48" />
              <motion.circle className={cx(s.ringFill, phase === 'settling' && s.ringDone, phase === 'error' && s.ringFailed)} cx="50" cy="50" r="48" initial={{ pathLength: 0 }} animate={{ pathLength: sweeping ? 0.25 : progress }} transition={spring} />
            </svg>
          )}
          {showPercent && <span className={s.percent} aria-hidden="true"><InlineCounter value={pct} suffix="%" /></span>}
          <AnimatePresence initial={false} mode="popLayout">
            {!crop && phase !== 'uploading' && (
              <motion.span key={phase} className={cx(s.badge, phase === 'settling' && s.badgeDone, phase === 'error' && s.badgeFailed)} aria-hidden="true" {...success} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : success.transition}>
                {phase === 'settling' ? <Check size={iconSize.md} /> : phase === 'error' ? <AlertCircle size={iconSize.md} /> : <Camera size={iconSize.md} />}
              </motion.span>
            )}
          </AnimatePresence>
        </motion.div>

        <div className={s.details}>
          <div>
            <h3 className={s.label}>{label}</h3>
            <p className={s.note}>{crop ? 'Drag to move. Scroll or pinch to zoom.' : over ? 'Drop to upload this photo.' : hintText}</p>
          </div>
          {crop && (
            <motion.div className={s.zoomRow} {...fade}>
              <Button variant="ghost" size="sm" iconOnly aria-label="Zoom out" onClick={() => zoomTo(zoom - 0.25)}><Minus size={iconSize.md} aria-hidden="true" /></Button>
              <input className={s.slider} type="range" min={1} max={3} step={0.01} value={zoom} aria-label="Zoom" aria-valuetext={`${Math.round(zoom * 100)}%`} style={{ '--zoom': (zoom - 1) / 2 } as CSSProperties} onChange={(e) => zoomTo(Number(e.target.value))} />
              <Button variant="ghost" size="sm" iconOnly aria-label="Zoom in" onClick={() => zoomTo(zoom + 0.25)}><Plus size={iconSize.md} aria-hidden="true" /></Button>
            </motion.div>
          )}
          <div className={s.actions}>
            {crop ? (
              <>
                <Button onClick={() => void save()}>Save photo</Button>
                <Button variant="ghost" onClick={cancelCrop}>Cancel</Button>
              </>
            ) : phase === 'error' ? (
              <>
                <Button onClick={() => last.current && void startUpload(last.current.blob, last.current.original, last.current.previewUrl)}>Try again</Button>
                <Button variant="ghost" onClick={discard}>Discard</Button>
              </>
            ) : phase === 'uploading' ? (
              <Button variant="secondary" onClick={discard}>Cancel upload</Button>
            ) : (
              <>
                <Button ref={uploadButton} variant="secondary" disabled={disabled || phase === 'settling'} onClick={() => input.current?.click()}>{photo ? 'Replace photo' : 'Add photo'}</Button>
                {photo && <Button variant="ghost" disabled={disabled || phase === 'settling'} onClick={remove}>Remove</Button>}
              </>
            )}
          </div>
          <AnimatePresence initial={false}>
            {(error || phase === 'uploading' || notice) && (
              <motion.div key="status" className={s.status} {...collapse} transition={reduced ? transitions.instant : collapse.transition}>
                {error ? (
                  <p className={s.error} role="alert"><AlertCircle size={iconSize.md} aria-hidden="true" /><span>{error}</span></p>
                ) : phase === 'uploading' ? (
                  <p className={s.note}>Uploading your photo</p>
                ) : (
                  <p className={cx(s.note, s.ok)}><Check size={iconSize.md} aria-hidden="true" />{notice}</p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <p className={s.visuallyHidden} role="status" aria-live="polite" id={`${uid}-live`}>{live}</p>
    </div>
  )
}

const samples = [
  { id: 'mountains', name: 'Mountains', src: art.mountains },
  { id: 'coast', name: 'Coast', src: art.coast },
  { id: 'studio', name: 'Studio lamp', src: art.lamp },
]

/** Sample pictures are drawn to a canvas and handed to the uploader as if they were picked from disk. */
async function sampleFile(sample: (typeof samples)[number]): Promise<File | null> {
  const img = new Image()
  img.src = sample.src
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 480
  canvas.getContext('2d')?.drawImage(img, 0, 0, 640, 480)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  return blob ? new File([blob], `${sample.id}.png`, { type: 'image/png' }) : null
}

/** A profile photo setting, with sample pictures to load and controls that trigger each error. Uploads are simulated. */
export function AvatarUploaderDemo() {
  const handle = useRef<AvatarUploaderHandle>(null)
  const [fail, setFail] = useState(false)
  const failRef = useRef(false)
  failRef.current = fail
  const pick = async (sample: (typeof samples)[number]) => {
    const file = await sampleFile(sample)
    if (file) handle.current?.selectFile(file)
  }
  const fake = (file: File, bytes?: number) => {
    if (bytes) Object.defineProperty(file, 'size', { value: bytes })
    handle.current?.selectFile(file)
  }
  const upload = async (_image: Blob, { report, signal }: AvatarUploadContext) => {
    for (const step of [0.12, 0.34, 0.55, 0.72, 0.88, 1]) {
      await new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, 320)
        signal.addEventListener('abort', () => { window.clearTimeout(id); resolve() }, { once: true })
      })
      if (signal.aborted) return
      report(step)
      if (failRef.current && step > 0.5) throw new Error('The connection dropped. Your current photo is unchanged.')
    }
  }
  return (
    <div className={s.demo} data-house="">
      <AvatarUploader ref={handle} onUpload={upload} />
      <section className={s.tryPanel} aria-label="Try it with sample files">
        <div className={s.tryRow}>
          <span className={s.key}>Sample photos</span>
          <div className={s.tryValue}>
            {samples.map((sample) => (
              <button key={sample.id} type="button" className={s.scene} aria-label={`Use sample: ${sample.name}`} onClick={() => void pick(sample)}><img src={sample.src} alt="" /></button>
            ))}
          </div>
        </div>
        <div className={s.tryRow}>
          <Button variant="secondary" size="sm" onClick={() => fake(new File(['x'], 'scan.jpg', { type: 'image/jpeg' }), 12 * 1024 * 1024)}>12 MB photo</Button>
          <Button variant="secondary" size="sm" onClick={() => fake(new File(['%PDF'], 'contract.pdf', { type: 'application/pdf' }))}>PDF file</Button>
          <Switch className={s.failSwitch} label="Fail the next upload" checked={fail} onCheckedChange={setFail} />
        </div>
      </section>
    </div>
  )
}
