'use client'
import { AnimatePresence, motion } from 'motion/react'
import {
  AlertCircle,
  Check,
  Download,
  Maximize2,
  PenTool,
  RectangleHorizontal,
  RectangleVertical,
  Shuffle,
  Sparkles,
  Square,
  Zap,
  Layers,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import { Switch } from '../../inputs/switch/switch'
import { DotField, type DotMode } from './dot-field'
import { sampleArt } from './generation-canvas-art'
import styles from './generation-canvas.module.css'

/** A chip for a model: the chosen one shows its name, the others collapse to their mark. */
export interface ImageGenerationModel {
  id: string
  name: string
  mark?: ReactNode
}
/** An output shape. Width and height are the pixels a generation returns. */
export interface ImageGenerationAspect {
  id: string
  label: string
  width: number
  height: number
}
/** One finished image. */
export interface ImageGenerationImage {
  id: string
  src: string
  alt: string
  width: number
  height: number
}
/** What a generator is asked to produce. One request is made per variation. */
export interface ImageGenerationRequest {
  prompt: string
  model: ImageGenerationModel
  aspect: ImageGenerationAspect
  index: number
  variationOf?: ImageGenerationImage
}
export interface ImageGenerationContext {
  signal: AbortSignal
  onProgress(progress: number, preview?: string): void
}

export const imageGenerationModels: ImageGenerationModel[] = [
  { id: 'standard', name: 'Standard', mark: <Layers size={iconSize.sm} aria-hidden="true" /> },
  { id: 'fast', name: 'Fast', mark: <Zap size={iconSize.sm} aria-hidden="true" /> },
  { id: 'sketch', name: 'Sketch', mark: <PenTool size={iconSize.sm} aria-hidden="true" /> },
]
export const imageGenerationAspects: ImageGenerationAspect[] = [
  { id: '1:1', label: 'Square', width: 1024, height: 1024 },
  { id: '4:5', label: 'Portrait', width: 1024, height: 1280 },
  { id: '16:9', label: 'Wide', width: 1344, height: 756 },
]
const aspectIcons: Record<string, LucideIcon> = { '1:1': Square, '4:5': RectangleVertical, '16:9': RectangleHorizontal }

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1000003, 7)
const SAMPLE_PROMPT = 'Red sailboat on deep water at golden hour'
const SAMPLE_BATCH = [4.7, 5.1, 4.4, 5.6].map((secs, i) => ({ src: sampleArt[i]!, secs }))
const SAMPLE_SEED = 426122

/** The built in generator. It picks a sample picture that matches the prompt and reports progress for a few seconds. Nothing is sent anywhere. */
export function simulateImageGeneration(request: ImageGenerationRequest, context: ImageGenerationContext, failAt?: number): Promise<ImageGenerationImage> {
  const text = request.prompt.toLowerCase()
  const pool = /boat|sail|sea|harbo|coast|water|ocean/.test(text) ? sampleArt.slice(0, 4) : sampleArt
  const base = hash(request.prompt + (request.variationOf?.id ?? ''))
  const src = pool[(base + request.index) % pool.length]!
  const total = 3000 + request.index * 450
  return new Promise((resolve, reject) => {
    const start = performance.now()
    const stop = () => window.clearInterval(timer)
    const timer = window.setInterval(() => {
      const p = Math.min(1, (performance.now() - start) / total)
      context.onProgress(p, src)
      if (failAt === request.index && p >= 0.6) {
        stop()
        reject(new Error('This image could not be finished'))
      } else if (p >= 1) {
        stop()
        resolve({ id: `sim-${base}-${request.index}`, src, alt: request.prompt, width: request.aspect.width, height: request.aspect.height })
      }
    }, 80)
    context.signal.addEventListener('abort', () => {
      stop()
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })
}

type SlotStatus = 'loading' | 'done' | 'failed' | 'stopped'
interface Slot {
  id: string
  status: SlotStatus
  progress: number
  preview?: string
  image?: ImageGenerationImage
  error?: string
  seed: number
  secs: number
  upscaled?: boolean
}
interface Batch {
  id: number
  prompt: string
  aspect: ImageGenerationAspect
  slots: Slot[]
}

export interface GenerationCanvasProps {
  /** Starting prompt. */
  defaultPrompt?: string
  /** Same as defaultPrompt, kept for older call sites. */
  initialPrompt?: string
  /** Fires as the person types. */
  onPromptChange?: (prompt: string) => void
  /** Models offered as chips. The chosen chip shows its name, the others collapse to their mark. */
  models?: ImageGenerationModel[]
  /** Output shapes offered as chips. */
  aspectRatios?: ImageGenerationAspect[]
  /** Produces one image. Called once per variation, in parallel. Defaults to the built in simulation. */
  onGenerate?: (request: ImageGenerationRequest, context: ImageGenerationContext) => Promise<ImageGenerationImage>
  /** Upscales the image on the canvas. Return the new image with its width and height. */
  onUpscale?: (image: ImageGenerationImage, context: ImageGenerationContext) => Promise<ImageGenerationImage>
  /** Replaces the built in download. */
  onDownload?: (image: ImageGenerationImage) => void
  /** Fires with the image on the canvas, and with null when a new batch starts. */
  onSelect?: (image: ImageGenerationImage | null) => void
  /** Index of the variation the built in simulation fails, for demos. Leave undefined for none. */
  failIndex?: number
  /** Prompt placeholder. */
  placeholder?: string
  /** Class on the card. */
  className?: string
}

function Stacked({ labels, active }: { labels: string[]; active: number }) {
  return (
    <span className={styles.stacked}>
      {labels.map((label, i) => (
        <span key={label} className={styles.stackedItem} data-on={i === active || undefined} aria-hidden={i !== active}>
          {label}
        </span>
      ))}
    </span>
  )
}

function DotSpinner() {
  const ring = [0, 1, 2, 5, 8, 7, 6, 3]
  return (
    <span className={styles.spinner} aria-hidden="true">
      {Array.from({ length: 9 }, (_, cell) => (
        <span key={cell} style={{ '--i': ring.indexOf(cell) } as CSSProperties} data-centre={cell === 4 || undefined} />
      ))}
    </span>
  )
}

interface ChipItem {
  id: string
  label: string
  icon: ReactNode
}
function Chips({ items, value, onChange, label, collapse }: { items: ChipItem[]; value: string; onChange: (id: string) => void; label: string; collapse?: boolean }) {
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const at = items.findIndex((item) => item.id === value)
    const next = items[(at + step + items.length) % items.length]
    if (!next) return
    onChange(next.id)
    const host = event.currentTarget
    requestAnimationFrame(() => host.querySelector<HTMLElement>(`[data-id="${CSS.escape(next.id)}"]`)?.focus())
  }
  return (
    <div role="radiogroup" aria-label={label} className={styles.chips} onKeyDown={move}>
      {items.map((item) => {
        const on = item.id === value
        return (
          <button key={item.id} type="button" role="radio" aria-checked={on} aria-label={item.label} title={item.label} data-id={item.id} data-collapse={collapse || undefined} tabIndex={on ? 0 : -1} className={styles.chip} onClick={() => onChange(item.id)}>
            {item.icon}
            <span className={styles.chipLabel} data-open={!collapse || on || undefined} aria-hidden="true">
              <span>{item.label}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

const makeSample = (aspect: ImageGenerationAspect): Batch => ({
  id: 0,
  prompt: SAMPLE_PROMPT,
  aspect,
  slots: SAMPLE_BATCH.map((entry, i) => ({
    id: `sample-${i}`,
    status: 'done',
    progress: 1,
    seed: SAMPLE_SEED + i * 7919,
    secs: entry.secs,
    image: { id: `sample-${i}`, src: entry.src, alt: SAMPLE_PROMPT, width: aspect.width, height: aspect.height },
  })),
})

/**
 * A text to image studio: one large picture, four variations with upscale, vary and download, and a prompt bar with model and shape.
 * Each picture forms on a dot matrix, a halftone wave that takes the colours of the coming image and sharpens into it.
 * Results are drawn samples unless you pass onGenerate.
 */
export function GenerationCanvas({
  defaultPrompt,
  initialPrompt,
  onPromptChange,
  models = imageGenerationModels,
  aspectRatios = imageGenerationAspects,
  onGenerate,
  onUpscale,
  onDownload,
  onSelect,
  failIndex,
  placeholder = 'Describe the image you want',
  className,
}: GenerationCanvasProps) {
  const reduced = useReducedMotion()
  const startPrompt = defaultPrompt ?? initialPrompt ?? SAMPLE_PROMPT
  const [prompt, setPrompt] = useState(startPrompt)
  const [modelId, setModelId] = useState(models[0]?.id ?? '')
  const [aspectId, setAspectId] = useState(aspectRatios[0]?.id ?? '')
  const firstAspect = aspectRatios[0] ?? imageGenerationAspects[0]!
  const [batch, setBatch] = useState<Batch>(() => makeSample(firstAspect))
  const [generated, setGenerated] = useState(false)
  const [shown, setShown] = useState(0)
  const [up, setUp] = useState<{ index: number; t: number; state: 'running' | 'done' } | null>(null)
  const [saved, setSaved] = useState(false)
  const [live, setLive] = useState('')
  const abort = useRef<AbortController | null>(null)
  const current = useRef(0)
  const counter = useRef(0)
  const failRef = useRef(failIndex)
  const later = useTimeout()

  useEffect(() => {
    failRef.current = failIndex
  }, [failIndex])
  useEffect(() => () => abort.current?.abort(), [])

  const running = batch.slots.some((slot) => slot.status === 'loading')
  const slot = batch.slots[shown] ?? batch.slots[0]!
  const image = slot.image
  const selectedAspect = aspectRatios.find((a) => a.id === aspectId) ?? firstAspect
  const shape = generated ? batch.aspect : selectedAspect
  const model = models.find((m) => m.id === modelId) ?? models[0]
  const upscaling = up?.state === 'running' && up.index === shown

  const patch = useCallback((batchId: number, index: number, change: Partial<Slot>) => {
    setBatch((b) => (b.id !== batchId ? b : { ...b, slots: b.slots.map((s, i) => (i === index && s.status === 'loading' ? { ...s, ...change } : s)) }))
  }, [])

  const generate = (variationOf?: ImageGenerationImage) => {
    const text = prompt.trim()
    if (!text || !model) return
    abort.current?.abort()
    const ac = new AbortController()
    abort.current = ac
    const id = ++counter.current
    current.current = id
    const aspect = selectedAspect
    const seed = hash(text + id + (variationOf?.id ?? '')) * 7 + 1000
    setBatch({ id, prompt: text, aspect, slots: [0, 1, 2, 3].map((i) => ({ id: `${id}-${i}`, status: 'loading', progress: 0, seed: seed + i * 7919, secs: 0 })) })
    setGenerated(true)
    setShown(0)
    setUp(null)
    onSelect?.(null)
    setLive(variationOf ? 'Generating 4 variations' : 'Generating 4 images')
    const generator = onGenerate ?? ((req: ImageGenerationRequest, ctx: ImageGenerationContext) => simulateImageGeneration(req, ctx, failRef.current))
    ;[0, 1, 2, 3].forEach((index) => {
      const started = performance.now()
      generator({ prompt: text, model, aspect, index, variationOf }, { signal: ac.signal, onProgress: (progress, preview) => patch(id, index, { progress, ...(preview ? { preview } : {}) }) })
        .then((img) => {
          patch(id, index, { status: 'done', progress: 1, image: img, secs: Math.round((performance.now() - started) / 100) / 10 })
          if (current.current === id && index === 0) onSelect?.(img)
          if (index === 3) setLive('Images ready')
        })
        .catch((error: unknown) => {
          if (ac.signal.aborted) return
          patch(id, index, { status: 'failed', error: error instanceof Error ? error.message : 'This image could not be generated' })
          setLive(`Image ${index + 1} failed`)
        })
    })
  }

  const stop = () => {
    abort.current?.abort()
    setBatch((b) => ({ ...b, slots: b.slots.map((s) => (s.status === 'loading' ? { ...s, status: 'stopped' } : s)) }))
    setLive('Stopped. Finished images are kept')
  }

  const pick = (index: number) => {
    setShown(index)
    const next = batch.slots[index]
    if (next?.image) onSelect?.(next.image)
  }
  const roving = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (shown + step + batch.slots.length) % batch.slots.length
    pick(next)
    const host = event.currentTarget
    requestAnimationFrame(() => host.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus())
  }

  const finishUpscale = useCallback(
    (index: number, img: ImageGenerationImage) => {
      setBatch((b) => ({ ...b, slots: b.slots.map((s, i) => (i === index ? { ...s, image: img, upscaled: true } : s)) }))
      setUp({ index, t: 1, state: 'done' })
      onSelect?.(img)
      setLive(`Upscaled to ${img.width} by ${img.height}`)
    },
    [onSelect],
  )
  const upscale = () => {
    if (!image || upscaling || slot.upscaled) return
    setUp({ index: shown, t: 0, state: 'running' })
    setLive('Upscaling')
    if (onUpscale) {
      const ac = new AbortController()
      void onUpscale(image, { signal: ac.signal, onProgress: () => undefined })
        .then((img) => finishUpscale(shown, img))
        .catch(() => {
          setUp(null)
          setLive('Upscaling failed')
        })
    }
  }
  useInterval(() => setUp((u) => (u && u.state === 'running' ? { ...u, t: Math.min(onUpscale ? 0.92 : 1, u.t + 0.025) } : u)), up?.state === 'running' ? 40 : null)
  useEffect(() => {
    if (up?.state === 'running' && up.t >= 1 && !onUpscale) {
      const target = batch.slots[up.index]?.image
      if (target) finishUpscale(up.index, { ...target, width: target.width * 2, height: target.height * 2 })
    }
  }, [up, onUpscale, batch.slots, finishUpscale])

  const vary = () => generate(image)
  const download = () => {
    if (!image) return
    if (onDownload) onDownload(image)
    else {
      const link = document.createElement('a')
      link.href = image.src
      const slug = batch.prompt.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'image'
      link.download = `${slug}-${shown + 1}-${image.width}x${image.height}.${image.src.startsWith('data:image/svg') ? 'svg' : 'png'}`
      link.click()
    }
    setSaved(true)
    setLive('Downloaded')
    later(() => setSaved(false), 1600)
  }

  const modeOf = (s: Slot): DotMode => (s.status === 'loading' ? 'loading' : s.status === 'done' ? 'done' : 'idle')
  const srcOf = (s: Slot) => s.image?.src ?? s.preview ?? ''
  const stageLabel = slot.status === 'done' ? (image?.alt ?? batch.prompt) : slot.status === 'loading' ? `Image ${shown + 1}, generating ${Math.round(slot.progress * 100)} percent` : `Image ${shown + 1}, ${slot.status}`
  const ratio = (image?.width ?? shape.width) / (image?.height ?? shape.height)
  const stageShape = generated ? batch.aspect : selectedAspect
  const stageRatio = slot.upscaled ? ratio : stageShape.width / stageShape.height
  const slotDims = image ?? stageShape
  const band = upscaling && !reduced ? (up?.t ?? 0) : null

  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape' && running) {
      event.preventDefault()
      stop()
    }
  }
  const submitKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      if (!running) generate()
    }
  }

  return (
    <section className={[styles.card, className].filter(Boolean).join(' ')} aria-label="Image generation" data-house="" onKeyDown={onKey}>
      <div className={styles.stageWrap}>
        <motion.div
          className={styles.stage}
          initial={false}
          animate={{ aspectRatio: stageRatio, maxWidth: 480 * stageRatio }}
          transition={reduced ? transitions.instant : transitions.layout}
        >
          <AnimatePresence initial={false}>
            <motion.div
              key={slot.id}
              className={styles.layer}
              role="img"
              aria-label={stageLabel}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? duration.instant : duration.standard, ease: easing.standard }}
            >
              <DotField src={srcOf(slot)} progress={slot.progress} mode={modeOf(slot)} band={slot.status === 'done' ? band : null} pitch={8} />
            </motion.div>
          </AnimatePresence>
          <span className={`${styles.pill} ${styles.sizePill}`}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={`${slotDims.width}x${slotDims.height}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.standard, ease: easing.standard }}>
                {slotDims.width} × {slotDims.height}
              </motion.span>
            </AnimatePresence>
          </span>
          <span className={`${styles.pill} ${styles.statusPill}`}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={slot.status} className={styles.statusInner} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.standard, ease: easing.standard }}>
                {slot.status === 'loading' && (
                  <>
                    <DotSpinner />
                    <span className={styles.num}>{Math.round(slot.progress * 100)}%</span>
                  </>
                )}
                {slot.status === 'failed' && (
                  <>
                    <AlertCircle size={iconSize.xs} className={styles.danger} aria-hidden="true" />
                    <span>Failed</span>
                    <span className={styles.errorText}>{slot.error}</span>
                  </>
                )}
                {slot.status === 'stopped' && (
                  <>
                    <Square size={iconSize.xs} aria-hidden="true" />
                    <span>Stopped</span>
                  </>
                )}
                {slot.status === 'done' && (
                  <span>
                    seed {slot.seed} · {slot.secs}s
                  </span>
                )}
              </motion.span>
            </AnimatePresence>
          </span>
        </motion.div>
      </div>

      <div className={styles.filmstrip}>
        <div role="radiogroup" aria-label="Variations" className={styles.thumbs} onKeyDown={roving}>
          <ElasticIndicator selector='[aria-checked="true"]' className={styles.thumbRing} />
          {batch.slots.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={i === shown}
              aria-label={`Image ${i + 1}, ${s.status === 'done' ? (s.upscaled ? 'upscaled' : 'ready') : s.status === 'loading' ? `generating ${Math.round(s.progress * 100)} percent` : s.status}`}
              tabIndex={i === shown ? 0 : -1}
              className={styles.thumb}
              onClick={() => pick(i)}
            >
              <span className={styles.thumbArt}>
                <DotField src={srcOf(s)} progress={s.progress} mode={modeOf(s)} band={null} pitch={4} />
                {s.status === 'failed' && <AlertCircle size={iconSize.sm} className={`${styles.thumbIcon} ${styles.danger}`} aria-hidden="true" />}
                {s.status === 'stopped' && <Square size={iconSize.xs} className={styles.thumbIcon} aria-hidden="true" />}
              </span>
            </button>
          ))}
        </div>
        <div role="group" aria-label="Image actions" className={styles.actions}>
          <button type="button" className={styles.action} aria-label={slot.upscaled ? 'Upscaled' : upscaling ? 'Upscaling' : 'Upscale'} title="Upscale" disabled={!image || running || slot.upscaled || upscaling} onClick={upscale}>
            {slot.upscaled ? <Check size={iconSize.md} aria-hidden="true" /> : <Maximize2 size={iconSize.md} aria-hidden="true" />}
          </button>
          <button type="button" className={styles.action} aria-label="Vary" title="Vary" disabled={!image || running} onClick={vary}>
            <Shuffle size={iconSize.md} aria-hidden="true" />
          </button>
          <button type="button" className={styles.action} aria-label={saved ? 'Saved' : 'Download'} title="Download" disabled={!image} onClick={download}>
            {saved ? <Check size={iconSize.md} aria-hidden="true" /> : <Download size={iconSize.md} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <form
        className={styles.composer}
        onSubmit={(event) => {
          event.preventDefault()
          if (running) stop()
          else generate()
        }}
      >
        <textarea
          className={styles.prompt}
          aria-label="Prompt"
          rows={2}
          value={prompt}
          placeholder={placeholder}
          onChange={(event) => {
            setPrompt(event.target.value)
            onPromptChange?.(event.target.value)
          }}
          onKeyDown={submitKey}
        />
        <div className={styles.toolbar}>
          <Chips label="Model" collapse value={modelId} onChange={setModelId} items={models.map((m) => ({ id: m.id, label: m.name, icon: <span className={styles.mark}>{m.mark}</span> }))} />
          <Chips
            label="Shape"
            value={aspectId}
            onChange={setAspectId}
            items={aspectRatios.map((a) => {
              const Icon = aspectIcons[a.id] ?? Square
              return { id: a.id, label: a.id, icon: <Icon size={iconSize.sm} aria-hidden="true" /> }
            })}
          />
          <Button type="submit" variant={running ? 'soft' : 'primary'} className={styles.generate} disabled={!running && !prompt.trim()}>
            {running ? <Square size={iconSize.sm} aria-hidden="true" /> : <Sparkles size={iconSize.sm} aria-hidden="true" />}
            <Stacked labels={['Generate', 'Stop']} active={running ? 1 : 0} />
            {running && <span className={styles.num} aria-hidden="true">{batch.slots.filter((s) => s.status === 'done').length}/{batch.slots.length}</span>}
          </Button>
        </div>
      </form>
      <span className={styles.srOnly} role="status" aria-live="polite">
        {live}
      </span>
    </section>
  )
}

/** Preview: the studio with a switch that makes one image fail. */
export function GenerationCanvasDemo(props: GenerationCanvasProps) {
  const [fail, setFail] = useState(false)
  const { failIndex, ...rest } = props
  return (
    <div className={styles.demo} data-house="">
      <GenerationCanvas {...rest} failIndex={fail ? 2 : failIndex} />
      <div className={styles.demoControl}>
        <Switch label="Fail one image" checked={fail} onCheckedChange={setFail} />
      </div>
      <p className={styles.sampleNote}>Simulated generation with drawn sample pictures.</p>
    </div>
  )
}
