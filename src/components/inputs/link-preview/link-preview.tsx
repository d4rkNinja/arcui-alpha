'use client'
import { AnimatePresence, motion, useDragControls } from 'motion/react'
import { ArrowUp, Bell, Bug, Check, ChevronUp, FileText, Globe, Landmark, Play, RotateCw, Ruler, Video, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { collapse, swap, transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { art } from '../../../utilities/art'
import s from './link-preview.module.css'

/** Which glyph stands in for a site: a document, an issue, a video, a venue, a design tool, audio or any other site. */
export type LinkIcon = 'doc' | 'issue' | 'video' | 'stay' | 'design' | 'music' | 'web'

/** What a link unfurls into. */
export interface LinkUnfurlPreview {
  url: string
  /** Site name shown beside the glyph. */
  site: string
  title: string
  description: string
  /** Image URL or data URI. Optional. */
  image?: string
  /** Generic site glyph. */
  icon?: LinkIcon
  /** Small badge over the image, such as a running time. */
  badge?: string
}

export interface LinkUnfurlMessage {
  text: string
  previews: LinkUnfurlPreview[]
}

export interface LinkPreviewProps {
  /** Accessible name of the message field. */
  label?: string
  /** Shown while the note is empty. */
  placeholder?: string
  /** Starting text of the note. */
  defaultValue?: string
  /** Links already pasted into the starting note, with their previews open. */
  defaultLinks?: LinkUnfurlPreview[]
  /** Sample links offered below the message. Pass an empty array to hide them. */
  samples?: LinkUnfurlPreview[]
  /** Fetches the preview for a pasted address. Return null when there is none. Without it samples resolve by address and other links get a plain preview after a short simulated fetch. */
  resolve?: (url: string, signal: AbortSignal) => Promise<LinkUnfurlPreview | null>
  /** Opens a preview as soon as it resolves. When false the link only gains its title and opens on click. */
  autoExpand?: boolean
  /** Opens and folds previews instantly without the morph. */
  paused?: boolean
  /** Accessible name of the send button. */
  sendLabel?: string
  /** Called on Enter or the post button. Return a promise to hold the composer while it is pending. */
  onSend?: (message: LinkUnfurlMessage) => void | Promise<unknown>
  /** Helper text under the composer. */
  hint?: string
  /** Class on the root element. */
  className?: string
}

const defaultSamples: LinkUnfurlPreview[] = [
  { url: 'https://docs.northwind.example/launch-plan', site: 'Northwind Docs', title: 'Q3 launch plan', description: 'Edited by Priya Shah \u00b7 6 sections', image: art.desk, icon: 'doc' },
  { url: 'https://relay.example/issues/482', site: 'Relay', title: 'Saved cards fail at checkout', description: 'Open \u00b7 High priority \u00b7 Daniel Kim', image: art.stone, icon: 'issue' },
  { url: 'https://clips.example/v/onboarding', site: 'Clips', title: 'Onboarding walkthrough', description: 'Recorded by Maya Chen', image: art.mountains, icon: 'video', badge: '4:12' },
]

interface LinkState {
  id: string
  url: string
  status: 'loading' | 'ready' | 'none'
  preview?: LinkUnfurlPreview
  open: boolean
}

const FETCH_MS = 1150

function plainPreview(url: string): LinkUnfurlPreview {
  let host = url
  try { host = new URL(url).hostname } catch { /* keep the raw address */ }
  return { url, site: host, title: host, description: url, icon: 'web' }
}

const siteIcons = { doc: FileText, issue: Bug, video: Video, stay: Landmark, design: Ruler, music: Bell, web: Globe }

function Favicon({ icon = 'web' }: { icon?: LinkIcon }) {
  const Icon = siteIcons[icon]
  return <span className={s.fav} data-icon={icon} aria-hidden="true"><Icon /></span>
}

function Chip({ link, onToggle }: { link: LinkState; onToggle: (id: string) => void }) {
  const text = link.preview?.title ?? (link.url.replace(/^https?:\/\//, ''))
  const failed = link.status === 'none'
  return (
    <button type="button" className={s.chip} data-loading={link.status === 'loading' || undefined} data-failed={failed || undefined} aria-expanded={link.status === 'ready' ? link.open : undefined} aria-label={`${text}, ${link.status === 'loading' ? 'loading preview' : link.status === 'ready' ? (link.open ? 'fold preview' : 'open preview') : 'no preview, try again'}`} onClick={() => onToggle(link.id)}>
      {failed ? <span className={s.fav} aria-hidden="true"><RotateCw /></span> : <Favicon icon={link.status === 'ready' ? link.preview?.icon : 'web'} />}
      {/* The address leaves before the page title shows, so the two are never read on top of each other. */}
      <span className={s.chipText}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={text} className={s.chipSwap} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.instant }} transition={{ ...transitions.enter, delay: transitions.instant.duration }}>{text}</motion.span>
        </AnimatePresence>
      </span>
    </button>
  )
}

function Card({ link, instant, onFold, onRemove }: { link: LinkState; instant: boolean; onFold: (id: string) => void; onRemove: (id: string) => void }) {
  const preview = link.preview
  const controls = useDragControls()
  const height = useRef<HTMLDivElement>(null)
  const closed = { height: 0, opacity: 0 }
  const open = { height: 'auto', opacity: 1 }
  const pace = instant ? transitions.instant : { height: transitions.collapse, opacity: { duration: duration.standard, ease: easing.enter } }
  const foldPace = instant ? transitions.instant : { height: transitions.collapse, opacity: { duration: duration.exit, ease: easing.exit } }
  return (
    <motion.li className={s.cardWrap} initial={instant ? false : closed} animate={{ ...open, transition: pace }} exit={{ ...closed, transition: foldPace }}>
      <motion.div
        ref={height}
        className={s.card}
        drag={preview ? 'y' : false}
        dragControls={controls}
        dragListener={false}
        dragSnapToOrigin
        dragElastic={0.18}
        dragConstraints={{ top: -64, bottom: 0 }}
        onDragEnd={(_, info) => {
          const h = height.current?.offsetHeight ?? 80
          if (info.offset.y < -h * 0.4 || info.velocity.y < -500) onFold(link.id)
        }}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {!preview ? (
            <motion.div key="loading" className={s.skeleton} aria-hidden="true" exit={{ opacity: 0 }} transition={instant ? transitions.instant : transitions.exit}>
              <span className={s.skeletonLines}><span /><span /><span /></span>
              <span className={s.skeletonImage} />
            </motion.div>
          ) : (
            <motion.div key="ready" className={s.cardBody} initial={instant ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={instant ? transitions.instant : transitions.enter}>
              <div className={s.cardHead} onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('button')) controls.start(e) }}>
                <Favicon icon={preview.icon} />
                <span className={s.site}>{preview.site}</span>
                <span className={s.cardActions}>
                  <button type="button" className={s.iconButton} aria-label={`Fold preview of ${preview.title}`} onClick={() => onFold(link.id)}><ChevronUp aria-hidden="true" /></button>
                  <button type="button" className={s.iconButton} aria-label={`Remove link ${preview.title}`} onClick={() => onRemove(link.id)}><X aria-hidden="true" /></button>
                </span>
              </div>
              {preview.image && (
                <motion.span className={s.image} initial={instant ? false : { scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={instant ? transitions.instant : transitions.spring} aria-hidden="true">
                  <img src={preview.image} alt="" />
                  {preview.badge && <span className={s.badge}><Play aria-hidden="true" />{preview.badge}</span>}
                </motion.span>
              )}
              <div className={s.cardText}>
                <a className={s.cardTitle} href={preview.url} target="_blank" rel="noreferrer">{preview.title}</a>
                <span className={s.cardDescription}>{preview.description}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.li>
  )
}

/** A message composer. A pasted link becomes an inline chip, shimmers while it loads and unfurls into a preview card under the text. */
export function LinkPreview({
  label = 'Message',
  placeholder = 'Write a message',
  defaultValue = 'Notes for Thursday\u2019s review ',
  defaultLinks,
  samples = defaultSamples,
  resolve,
  autoExpand = true,
  paused = false,
  sendLabel = 'Send message',
  onSend,
  hint = 'Paste a link. Nothing is sent.',
  className,
}: LinkPreviewProps) {
  const reducedPref = useReducedMotion()
  const instant = reducedPref || paused
  const uid = useId()
  const editor = useRef<HTMLDivElement>(null)
  const jobs = useRef(new Map<string, AbortController>())
  const counter = useRef(0)
  const seeded = useRef(false)
  const later = useTimeout()
  const [links, setLinks] = useState<LinkState[]>([])
  const [hosts, setHosts] = useState<Record<string, HTMLElement>>({})
  const [empty, setEmpty] = useState(true)
  const [announce, setAnnounce] = useState('')
  const [sending, setSending] = useState<'idle' | 'pending' | 'done'>('idle')
  const [error, setError] = useState('')
  const initialLinks = defaultLinks ?? samples.slice(0, 1)

  useEffect(() => {
    const running = jobs.current
    return () => {
      running.forEach((job) => job.abort())
      running.clear()
    }
  }, [])

  const refresh = useCallback(() => {
    const ed = editor.current
    if (!ed) return
    const ids = Array.from(ed.querySelectorAll<HTMLElement>('[data-link]')).map((el) => el.dataset.link as string)
    jobs.current.forEach((job, id) => {
      if (!ids.includes(id)) { job.abort(); jobs.current.delete(id) }
    })
    setLinks((prev) => {
      const next = ids.map((id) => prev.find((l) => l.id === id)).filter((l): l is LinkState => Boolean(l))
      return next.length === prev.length && next.every((l, i) => l === prev[i]) ? prev : next
    })
    setEmpty(!ed.textContent?.trim() && ids.length === 0)
  }, [])

  const resolveLink = useCallback((id: string, url: string) => {
    const ac = new AbortController()
    jobs.current.set(id, ac)
    const settle = (preview: LinkUnfurlPreview | null) => {
      if (ac.signal.aborted) return
      jobs.current.delete(id)
      setLinks((prev) => prev.map((l) => (l.id === id ? { ...l, status: preview ? 'ready' : 'none', preview: preview ?? undefined, open: Boolean(preview) && autoExpand } : l)))
      setAnnounce(preview ? `${preview.site}: ${preview.title}${autoExpand ? ', preview opened' : ''}` : 'This link has no preview. Select it to try again.')
    }
    if (resolve) {
      resolve(url, ac.signal).then(settle, () => settle(null))
    } else {
      const timer = window.setTimeout(() => settle(samples.find((x) => x.url === url) ?? plainPreview(url)), instant ? 0 : FETCH_MS)
      ac.signal.addEventListener('abort', () => window.clearTimeout(timer))
    }
  }, [autoExpand, resolve, samples, instant])

  const makeHost = useCallback((url: string, preview?: LinkUnfurlPreview) => {
    counter.current += 1
    const id = `l${counter.current}`
    const host = document.createElement('span')
    host.dataset.link = id
    host.dataset.url = url
    host.contentEditable = 'false'
    host.className = s.host
    setHosts((prev) => ({ ...prev, [id]: host }))
    setLinks((prev) => [...prev, { id, url, status: preview ? 'ready' : 'loading', preview, open: Boolean(preview) }])
    if (!preview) { setAnnounce('Link added, fetching its preview'); resolveLink(id, url) }
    return host
  }, [resolveLink])

  useLayoutEffect(() => {
    const ed = editor.current
    if (!ed || seeded.current) return
    seeded.current = true
    ed.append(document.createTextNode(defaultValue))
    initialLinks.forEach((preview) => {
      ed.append(makeHost(preview.url, preview))
      ed.append(document.createTextNode(' '))
    })
    refresh()
    // Runs once: the starting note is not controlled afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const insertAtCaret = (nodes: Node[]) => {
    const ed = editor.current
    if (!ed) return
    const sel = window.getSelection()
    let range = sel && sel.rangeCount && ed.contains(sel.anchorNode) ? sel.getRangeAt(0) : null
    if (!range) { range = document.createRange(); range.selectNodeContents(ed); range.collapse(false) }
    range.deleteContents()
    for (let i = nodes.length - 1; i >= 0; i -= 1) range.insertNode(nodes[i])
    range.setStartAfter(nodes[nodes.length - 1])
    range.collapse(true)
    sel?.removeAllRanges()
    sel?.addRange(range)
  }

  const convertTyped = () => {
    const ed = editor.current
    if (!ed) return
    const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT)
    const texts: Text[] = []
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (!(n.parentElement?.closest('[data-link]'))) texts.push(n as Text)
    for (const node of texts) {
      const match = /https?:\/\/\S+(?=\s)/.exec(node.data)
      if (!match || !URL.canParse(match[0])) continue
      const before = node.data.slice(0, match.index)
      const after = node.data.slice(match.index + match[0].length)
      const host = makeHost(match[0])
      const tail = document.createTextNode(after)
      const parent = node.parentNode as Node
      parent.insertBefore(document.createTextNode(before), node)
      parent.insertBefore(host, node)
      parent.insertBefore(tail, node)
      parent.removeChild(node)
      const sel = window.getSelection()
      if (sel && document.activeElement === ed) {
        const range = document.createRange()
        range.setStart(tail, Math.min(1, after.length))
        range.collapse(true)
        sel.removeAllRanges()
        sel.addRange(range)
      }
    }
  }

  const onInput = () => {
    setError('')
    convertTyped()
    refresh()
  }

  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault()
    const text = event.clipboardData.getData('text/plain')
    const url = text.trim()
    if (/^https?:\/\/\S+$/.test(url) && URL.canParse(url)) insertAtCaret([makeHost(url), document.createTextNode('\u00a0')])
    else insertAtCaret([document.createTextNode(text)])
    refresh()
  }

  const toggle = (id: string) => {
    const link = links.find((l) => l.id === id)
    if (!link) return
    if (link.status === 'none') {
      setLinks((prev) => prev.map((l) => (l.id === id ? { ...l, status: 'loading' } : l)))
      resolveLink(id, link.url)
      return
    }
    if (link.status !== 'ready') return
    setLinks((prev) => prev.map((l) => (l.id === id ? { ...l, open: !l.open } : l)))
    setAnnounce(link.open ? `Preview folded: ${link.preview?.title}` : `Preview opened: ${link.preview?.site}, ${link.preview?.title}`)
  }

  const fold = (id: string) => {
    setLinks((prev) => prev.map((l) => (l.id === id ? { ...l, open: false } : l)))
    setAnnounce('Preview folded')
  }

  const remove = (id: string) => {
    editor.current?.querySelector(`[data-link="${id}"]`)?.remove()
    refresh()
    setAnnounce('Link removed')
  }

  const message = (): LinkUnfurlMessage => {
    const ed = editor.current
    let text = ''
    ed?.childNodes.forEach((n) => {
      if (n instanceof HTMLElement && n.dataset.url) text += n.dataset.url
      else if (n instanceof HTMLElement && (n.tagName === 'BR' || n.tagName === 'DIV')) text += '\n' + (n.textContent ?? '')
      else text += (n.textContent ?? '').replace(/\u00a0/g, ' ')
    })
    return { text: text.trim(), previews: links.flatMap((l) => (l.preview ? [l.preview] : [])) }
  }

  const clear = () => {
    const ed = editor.current
    if (ed) ed.textContent = ''
    jobs.current.forEach((job) => job.abort())
    jobs.current.clear()
    setLinks([])
    setHosts({})
    setEmpty(true)
  }

  const send = async () => {
    if (sending === 'pending' || (empty && links.length === 0)) return
    setError('')
    const payload = message()
    setSending('pending')
    try {
      if (onSend) await onSend(payload)
      clear()
      setSending('done')
      setAnnounce('Message sent')
      later(() => setSending('idle'), 1400)
    } catch (e) {
      setSending('idle')
      setError(e instanceof Error ? e.message : 'The message could not be sent.')
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    if (event.altKey) {
      event.preventDefault()
      const sel = window.getSelection()
      let node: Node | null = sel?.anchorNode ?? null
      if (node && node.nodeType === Node.TEXT_NODE && sel && sel.anchorOffset === 0) node = node.previousSibling
      else if (node && node.nodeType === Node.TEXT_NODE) node = node.previousSibling && sel && (node.textContent ?? '').slice(0, sel.anchorOffset).trim() === '' ? node.previousSibling : null
      const host = node instanceof HTMLElement ? node.closest<HTMLElement>('[data-link]') : null
      if (host?.dataset.link) toggle(host.dataset.link)
      return
    }
    if (event.shiftKey) return
    event.preventDefault()
    void send()
  }

  const addSample = (sample: LinkUnfurlPreview) => {
    const existing = links.find((l) => l.url === sample.url)
    if (existing) { toggle(existing.id); return }
    const ed = editor.current
    if (!ed) return
    const range = document.createRange()
    range.selectNodeContents(ed)
    range.collapse(false)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
    const last = ed.lastChild
    const lead = last && last.nodeType === Node.TEXT_NODE && !/\s$/.test(last.textContent ?? '') ? [document.createTextNode(' ')] : []
    insertAtCaret([...lead, makeHost(sample.url), document.createTextNode('\u00a0')])
    refresh()
  }

  const visible = links.filter((l) => (l.status === 'loading' ? autoExpand : l.status === 'ready' && l.open && l.preview))
  const describeId = `${uid}-keys`
  const samplesId = `${uid}-samples`
  const disabled = empty && links.length === 0

  return (
    <div data-house className={[s.root, className].filter(Boolean).join(' ')}>
      <div className={s.composer} data-sending={sending !== 'idle' || undefined}>
        <div
          ref={editor}
          className={s.editor}
          role="textbox"
          aria-multiline="true"
          aria-label={label}
          aria-describedby={describeId}
          // What is being sent cannot be edited, or the clear after sending would take new typing with it.
          contentEditable={sending !== 'pending'}
          aria-busy={sending === 'pending' || undefined}
          suppressContentEditableWarning
          spellCheck
          data-empty={empty || undefined}
          data-placeholder={placeholder}
          tabIndex={0}
          onInput={onInput}
          onPaste={onPaste}
          onKeyDown={onKeyDown}
        />
        <span id={describeId} className={s.srOnly}>Enter sends the message. Shift and Enter adds a line. Alt and Enter opens or folds the preview of the link before the caret.</span>
        {links.map((l) => (hosts[l.id] ? createPortal(<Chip link={l} onToggle={toggle} />, hosts[l.id], l.id) : null))}
        <ul className={s.cards} aria-label="Link previews">
          <AnimatePresence initial={false}>
            {visible.map((l) => (
              <Card key={l.id} link={l} instant={instant} onFold={fold} onRemove={remove} />
            ))}
          </AnimatePresence>
        </ul>
        <div role="alert">
          <AnimatePresence initial={false}>
            {error && (
              <motion.div key="error" className={s.errorSlot} {...collapse} transition={instant ? transitions.instant : transitions.collapse}>
                <p className={s.error}>{error}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className={s.foot}>
          {samples.length > 0 && (
            <div className={s.samples} role="group" aria-labelledby={samplesId}>
              <span id={samplesId} className={s.samplesHead}>Try</span>
              {samples.map((sample) => {
                const present = links.some((l) => l.url === sample.url)
                return (
                  <button key={sample.url} type="button" className={s.sample} aria-pressed={present} aria-label={`${sample.site}: ${sample.title}`} title={sample.title} onClick={() => addSample(sample)}>
                    <Favicon icon={sample.icon} />
                    <span>{sample.site.split(' ').pop()}</span>
                  </button>
                )
              })}
            </div>
          )}
          <button type="button" className={s.send} data-state={sending} aria-label={sendLabel} disabled={disabled} onClick={() => void send()}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={sending} className={s.sendIcon} {...swap(1)} transition={instant ? transitions.instant : transitions.press}>
                {sending === 'done' ? <Check aria-hidden="true" /> : sending === 'pending' ? <span className={s.spin} aria-hidden="true" /> : <ArrowUp aria-hidden="true" />}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </div>
      {hint && <p className={s.hint}>{hint}</p>}
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </div>
  )
}

export default LinkPreview
