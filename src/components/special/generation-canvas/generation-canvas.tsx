'use client'
import { AnimatePresence, motion } from 'motion/react'
import {
  AlertCircle,
  Compass,
  Download,
  Layers,
  Maximize2,
  PenTool,
  Printer,
  RectangleHorizontal,
  RectangleVertical,
  Shuffle,
  Square,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { Switch } from '../../inputs/switch/switch'
import { DotField, type DotMode } from './dot-field'
import { ALL_SHEETS, SHEETS, SHORE_SHEETS } from './generation-canvas-art'
import styles from './generation-canvas.module.css'

/** A chip for a plate engine: the chosen one shows its name, the others collapse to their mark. */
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
  { id: 'contour-press', name: 'Contour Press', mark: <Layers size={iconSize.md} aria-hidden="true" /> },
  { id: 'hatchline', name: 'Hatchline', mark: <PenTool size={iconSize.md} aria-hidden="true" /> },
  { id: 'survey-ink', name: 'Survey Ink', mark: <Compass size={iconSize.md} aria-hidden="true" /> },
]
export const imageGenerationAspects: ImageGenerationAspect[] = [
  { id: '1:1', label: 'Square', width: 1024, height: 1024 },
  { id: '4:5', label: 'Folio', width: 1024, height: 1280 },
  { id: '16:9', label: 'Wide', width: 1344, height: 756 },
]
const aspectIcons: Record<string, LucideIcon> = { '1:1': Square, '4:5': RectangleVertical, '16:9': RectangleHorizontal }

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1000003, 7)
const SAMPLE_PROMPT = 'Harbour chart with depth soundings and a compass rose'
const SAMPLE_BATCH = [
  { src: SHEETS.harbour, secs: 4.7 },
  { src: SHEETS.coastline, secs: 5.1 },
  { src: SHEETS.trail, secs: 4.4 },
  { src: SHEETS.streets, secs: 5.6 },
]
const SAMPLE_SEED = 426122

/** The built in generator. It picks a sample map sheet that matches the prompt and reports progress for a few seconds. Nothing is sent anywhere. */
export function simulateImageGeneration(request: ImageGenerationRequest, context: ImageGenerationContext, failAt?: number): Promise<ImageGenerationImage> {
  const text = request.prompt.toLowerCase()
  const pool = /sea|harbo|coast|shore|bay|island|sounding|chart/.test(text) ? SHORE_SHEETS : ALL_SHEETS
  const base = hash(request.prompt + (request.variationOf?.id ?? ''))
  const src = pool[(base + request.index) % pool.length] ?? SHEETS.harbour
  const total = 3000 + request.index * 450
  return new Promise((resolve, reject) => {
    const start = performance.now()
    const stop = () => window.clearInterval(timer)
    const timer = window.setInterval(() => {
      const p = Math.min(1, (performance.now() - start) / total)
      context.onProgress(p, src)
      if (failAt === request.index && p >= 0.6) {
        stop()
        reject(new Error('The sample engine refused this proof'))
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
 * A map proofing studio. A brief panel on the left holds the prompt, the plate engine, the sheet format and the pull button, with a ledger of
 * four proofs beneath it. The proof sheet on the right forms on a dot matrix: a halftone wave breathes across the grid, the dots take the
 * colours of the coming sheet and then blur into the sharp image. Enlarge, Alter and Save sit in the sheet header. Results are sample
 * sheets unless you pass onGenerate.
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
  placeholder = 'Describe the map sheet you want',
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
    setLive(variationOf ? 'Pulling altered proofs' : 'Pulling 4 proofs')
    const generator = onGenerate ?? ((req: ImageGenerationRequest, ctx: ImageGenerationContext) => simulateImageGeneration(req, ctx, failRef.current))
    ;[0, 1, 2, 3].forEach((index) => {
      const started = performance.now()
      generator({ prompt: text, model, aspect, index, variationOf }, { signal: ac.signal, onProgress: (progress, preview) => patch(id, index, { progress, ...(preview ? { preview } : {}) }) })
        .then((img) => {
          patch(id, index, { status: 'done', progress: 1, image: img, secs: Math.round((performance.now() - started) / 100) / 10 })
          if (current.current === id && index === 0) onSelect?.(img)
          if (index === 3) setLive('Proofs ready')
        })
        .catch((error: unknown) => {
          if (ac.signal.aborted) return
          patch(id, index, { status: 'failed', error: error instanceof Error ? error.message : 'The proof could not be pulled' })
          setLive(`Proof ${index + 1} failed`)
        })
    })
  }

  const stop = () => {
    abort.current?.abort()
    setBatch((b) => ({ ...b, slots: b.slots.map((s) => (s.status === 'loading' ? { ...s, status: 'stopped' } : s)) }))
    setLive('Stopped. Finished proofs are kept')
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
      setLive(`Enlarged to ${img.width} by ${img.height}`)
    },
    [onSelect],
  )
  const upscale = () => {
    if (!image || upscaling || slot.upscaled) return
    setUp({ index: shown, t: 0, state: 'running' })
    setLive('Enlarging')
    if (onUpscale) {
      const ac = new AbortController()
      void onUpscale(image, { signal: ac.signal, onProgress: () => undefined })
        .then((img) => finishUpscale(shown, img))
        .catch(() => {
          setUp(null)
          setLive('Enlarging failed')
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
    setLive('Saved')
    later(() => setSaved(false), 1600)
  }

  const modeOf = (s: Slot): DotMode => (s.status === 'loading' ? 'loading' : s.status === 'done' ? 'done' : 'idle')
  const srcOf = (s: Slot) => s.image?.src ?? s.preview ?? ''
  const stageLabel = slot.status === 'done' ? (image?.alt ?? batch.prompt) : slot.status === 'loading' ? `Proof ${shown + 1}, drawing ${Math.round(slot.progress * 100)} percent` : `Proof ${shown + 1}, ${slot.status}`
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
    <section className={[styles.card, className].filter(Boolean).join(' ')} aria-label="Map proofing" data-house="" onKeyDown={onKey}>
      <div className={styles.grid}>
      <div className={styles.side}>
        <div className={styles.band}>
          <span className={styles.bandTitle}>Plate brief</span>
        </div>
        <form
          className={styles.bar}
          onSubmit={(event) => {
            event.preventDefault()
            if (running) stop()
            else generate()
          }}
        >
          <textarea
            className={styles.prompt}
            aria-label="Prompt"
            rows={3}
            value={prompt}
            placeholder={placeholder}
            onChange={(event) => {
              setPrompt(event.target.value)
              onPromptChange?.(event.target.value)
            }}
            onKeyDown={submitKey}
          />
          <div className={styles.field2}>
            <span className={styles.fieldName}>Plate engine</span>
            <Chips label="Plate engine" collapse value={modelId} onChange={setModelId} items={models.map((m) => ({ id: m.id, label: m.name, icon: <span className={styles.mark}>{m.mark}</span> }))} />
          </div>
          <div className={styles.field2}>
            <span className={styles.fieldName}>Sheet format</span>
            <Chips
              label="Sheet format"
              value={aspectId}
              onChange={setAspectId}
              items={aspectRatios.map((a) => {
                const Icon = aspectIcons[a.id] ?? Square
                return { id: a.id, label: a.label, icon: <Icon size={iconSize.sm} aria-hidden="true" /> }
              })}
            />
          </div>
          <motion.button type="submit" className={styles.generate} whileTap={reduced ? undefined : { scale: 0.97 }} transition={transitions.press} disabled={!running && !prompt.trim()}>
            {running ? <Square size={iconSize.sm} aria-hidden="true" /> : <Printer size={iconSize.md} aria-hidden="true" />}
            <Stacked labels={['Pull proofs', 'Stop']} active={running ? 1 : 0} />
          </motion.button>
        </form>
      </div>

      <div className={styles.sheet}>
        <div className={styles.band}>
          <span className={styles.bandTitle}>Proof sheet</span>
          <div role="group" aria-label="Sheet actions" className={styles.actions}>
            <button type="button" className={styles.action} aria-label={slot.upscaled ? 'Enlarged' : upscaling ? 'Enlarging' : 'Enlarge'} disabled={!image || running || slot.upscaled || upscaling} onClick={upscale}>
              <Maximize2 size={iconSize.md} aria-hidden="true" />
              <span className={styles.actionLabel}>
                <Stacked labels={['Enlarge', 'Enlarging', 'Enlarged']} active={slot.upscaled ? 2 : upscaling ? 1 : 0} />
              </span>
            </button>
            <button type="button" className={styles.action} aria-label="Alter" disabled={!image || running} onClick={vary}>
              <Shuffle size={iconSize.md} aria-hidden="true" />
              <span className={styles.actionLabel}>Alter</span>
            </button>
            <button type="button" className={styles.action} aria-label={saved ? 'Saved' : 'Save'} disabled={!image} onClick={download}>
              <Download size={iconSize.md} aria-hidden="true" />
              <span className={styles.actionLabel}>
                <Stacked labels={['Save', 'Saved']} active={saved ? 1 : 0} />
              </span>
            </button>
          </div>
        </div>
      <div className={styles.stageWrap}>
        <motion.div
          className={styles.stage}
          initial={false}
          animate={{ aspectRatio: stageRatio, maxWidth: 440 * stageRatio }}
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

      </div>

      <div className={styles.proofs}>
        <div className={styles.band}>
          <span className={styles.bandTitle}>Proofs</span>
        </div>
        <div role="radiogroup" aria-label="Proofs" className={styles.thumbs} onKeyDown={roving}>
          {batch.slots.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={i === shown}
              aria-label={`Proof ${i + 1}, ${s.status === 'done' ? 'ready' : s.status === 'loading' ? `drawing ${Math.round(s.progress * 100)} percent` : s.status}`}
              tabIndex={i === shown ? 0 : -1}
              className={styles.thumb}
              onClick={() => pick(i)}
            >
              <span className={styles.thumbArt}>
                <DotField src={srcOf(s)} progress={s.progress} mode={modeOf(s)} band={null} pitch={4} />
                {s.status === 'failed' && <AlertCircle size={iconSize.sm} className={styles.thumbIcon} aria-hidden="true" />}
                {s.status === 'stopped' && <Square size={iconSize.xs} className={styles.thumbIcon} aria-hidden="true" />}
              </span>
              <span className={styles.thumbName} aria-hidden="true">
                Proof {i + 1}
              </span>
              <span className={styles.thumbState} aria-hidden="true">
                {s.status === 'done' ? (s.upscaled ? 'Enlarged' : 'Ready') : s.status === 'loading' ? `${Math.round(s.progress * 100)}%` : s.status === 'failed' ? 'Failed' : 'Stopped'}
              </span>
            </button>
          ))}
        </div>
      </div>
      </div>
      <span className={styles.srOnly} role="status" aria-live="polite">
        {live}
      </span>
    </section>
  )
}

/** Preview: the proofing studio sits in an atlas print-room workspace, with the failure case available as an explicit demo control. */
export function GenerationCanvasDemo(props: GenerationCanvasProps) {
  const uid = useId()
  const [fail, setFail] = useState(false)
  const { className, failIndex, ...rest } = props
  return (
    <section className={styles.demo} data-house="" aria-labelledby={`${uid}-title`}>
      <header className={styles.demoBar}>
        <div className={styles.demoHeading}>
          <h3 id={`${uid}-title`} className={styles.demoTitle}>Atlas print room</h3>
          <p className={styles.demoSub}>Harbour edition · proofing desk</p>
        </div>
        <div className={styles.demoControl}>
          <Switch label="Fail one proof" checked={fail} onCheckedChange={setFail} />
        </div>
      </header>
      <GenerationCanvas {...rest} failIndex={fail ? 2 : failIndex} className={[className, styles.demoCanvas].filter(Boolean).join(' ')} />
      <p className={styles.sampleNote}>Sample sheets. Generation is simulated; saving downloads the selected sample sheet.</p>
    </section>
  )
}
