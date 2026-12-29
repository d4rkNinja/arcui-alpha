'use client'
import { AnimatePresence, motion } from 'motion/react'
import { BookOpen, Check, CheckCheck, Clock, FileText, Lock, Paperclip, SendHorizontal, X, Zap } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Dialog, DialogContent } from '../../components/overlays/dialog/dialog'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { collapse, enter, fade } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { firstName, sampleArticles, sampleReplies, type SupportAttachment, type SupportConversationRecord, type SupportMessage } from './support-conversation-data'
import type { OutgoingReply } from './support-conversation-state'
import styles from './support-conversation-thread.module.css'

/** A drawn stand-in for a customer screenshot, so it follows the theme and needs no image file. */
function Shot({ kind, label }: { kind: NonNullable<SupportAttachment['shot']>; label: string }) {
  const rows = kind === 'deliveries'
    ? [['09:02:11', 'deploy.succeeded', '200'], ['09:02:12', 'deploy.succeeded', '200'], ['08:47:40', 'deploy.succeeded', '200'], ['08:47:41', 'deploy.succeeded', '200']]
    : [['Team plan, 16 seats', 'Oct 2026', '$320.00'], ['VAT 15%', '', '$48.00'], ['VAT number', '', 'missing'], ['Total due', '', '$368.00']]
  return (
    <svg className={styles.shot} viewBox="0 0 320 180" role="img" aria-label={label}>
      <rect width="320" height="180" className={styles.shotBack} />
      <text x="16" y="28" className={styles.shotTitle}>{kind === 'deliveries' ? 'Webhook deliveries' : 'Invoice NL-2026-1043'}</text>
      {rows.map((row, i) => (
        <g key={i} transform={`translate(0 ${46 + i * 32})`}>
          <rect x="12" width="296" height="26" rx="6" className={kind === 'deliveries' ? (i % 2 ? styles.shotMark : styles.shotRow) : i === 2 ? styles.shotMark : styles.shotRow} />
          <text x="22" y="17">{row[0]}</text>
          <text x="150" y="17">{row[1]}</text>
          <text x="298" y="17" textAnchor="end">{row[2]}</text>
        </g>
      ))}
    </svg>
  )
}

function Attachment({ file, onOpen }: { file: SupportAttachment; onOpen: (file: SupportAttachment) => void }) {
  if (file.shot || file.url) {
    return (
      // reuse-ok: the thumbnail itself is the control that opens the picture
      <button type="button" className={styles.thumb} onClick={() => onOpen(file)}>
        <span aria-hidden="true">{file.url ? <img src={file.url} alt="" /> : <Shot kind={file.shot!} label={file.name} />}</span>
        <span className={styles.thumbName}><span className={styles.srOnly}>Open </span>{file.name} <span>{file.size}</span></span>
      </button>
    )
  }
  return <span className={styles.file}><FileText size={iconSize.md} aria-hidden="true" /><span>{file.name}</span><span className={styles.meta}>{file.size}</span></span>
}

const states = { sending: { label: 'Sending', icon: Clock }, sent: { label: 'Sent', icon: Check }, seen: { label: 'Seen', icon: CheckCheck } }

function Message({ message: m, agent, onOpen }: { message: SupportMessage; agent: string; onOpen: (file: SupportAttachment) => void }) {
  if (m.kind === 'event') return <p className={styles.event}><span>{m.text}</span> <span className={styles.meta}>{m.time}</span></p>
  const mine = m.kind === 'reply'
  const state = m.state && states[m.state]
  return (
    <div className={styles.message} data-kind={m.kind}>
      {!mine && <Avatar name={m.author ?? ''} size="sm" aria-hidden="true" />}
      <div className={styles.body}>
        <p className={styles.byline}>
          <span className={styles.author}>{m.author === agent ? 'You' : m.author}</span>
          {m.kind === 'note' && <span className={styles.noteTag}><Lock size={iconSize.xs} aria-hidden="true" />Internal note</span>}
          <span className={styles.meta}>{m.time}</span>
        </p>
        {m.text && <p className={styles.bubble}>{m.text.split(/(@\w+)/).map((part, i) => (part.startsWith('@') ? <span key={i} className={styles.mention}>{part}</span> : part))}</p>}
        {m.file && <Attachment file={m.file} onOpen={onOpen} />}
        {m.article && <span className={styles.file}><BookOpen size={iconSize.md} aria-hidden="true" /><span>{m.article}</span></span>}
        {state && <p className={styles.state}><state.icon size={iconSize.sm} aria-hidden="true" />{state.label}</p>}
      </div>
    </div>
  )
}

export type SupportThreadProps = {
  conversation: SupportConversationRecord
  agent: string
  typing: boolean
}

/** The messages, notes and events of one conversation. It follows new messages and jumps straight to the end on a switch. */
export function SupportThread({ conversation, agent, typing }: SupportThreadProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const seen = useRef<{ id: string; count: number }>({ id: '', count: 0 })
  const reduced = useReducedMotion()
  const [open, setOpen] = useState<SupportAttachment | null>(null)
  const count = conversation.messages.length

  useLayoutEffect(() => {
    const node = scroller.current
    if (!node) return
    const same = seen.current.id === conversation.id
    node.scrollTo?.({ top: node.scrollHeight, behavior: same && !reduced ? 'smooth' : 'auto' })
    seen.current = { id: conversation.id, count }
  }, [conversation.id, count, typing, reduced])

  return (
    <div ref={scroller} className={styles.scroller} tabIndex={0} role="group" aria-label={`Messages with ${conversation.customer.name}`}>
      <ol key={conversation.id} className={styles.thread}>
        <AnimatePresence initial={false}>
          {conversation.messages.map((m) => <motion.li key={m.id} {...enter}><Message message={m} agent={agent} onOpen={setOpen} /></motion.li>)}
          {typing && (
            <motion.li key="typing" {...fade}>
              <div className={styles.typing} role="status">
                <span className={styles.dots} aria-hidden="true"><span /><span /><span /></span>
                {firstName(conversation.customer.name)} is typing
              </div>
            </motion.li>
          )}
        </AnimatePresence>
      </ol>
      <Dialog open={Boolean(open)} onOpenChange={(next) => !next && setOpen(null)}>
        {open && (
          <DialogContent title={open.name} description={open.size} size="lg">
            {open.url ? <img className={styles.full} src={open.url} alt={open.name} /> : <Shot kind={open.shot!} label={open.name} />}
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}

export type SupportDraft = { text: string; note: boolean; files: File[]; article?: string }
export const emptyDraft: SupportDraft = { text: '', note: false, files: [] }

export type SupportComposerProps = {
  customer: string
  draft: SupportDraft
  onDraft: (draft: SupportDraft) => void
  onSend: (reply: OutgoingReply) => void
}

/** Reply or internal note, with saved replies on "/", help articles and files. */
export function SupportComposer({ customer, draft, onDraft, onSend }: SupportComposerProps) {
  const [picker, setPicker] = useState<'replies' | 'articles' | null>(null)
  const [active, setActive] = useState(0)
  const field = useRef<HTMLTextAreaElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const id = useId()
  const name = firstName(customer)

  const slash = draft.text.startsWith('/') ? draft.text.slice(1).toLowerCase() : null
  const mode = slash !== null ? 'replies' : picker
  const options = mode === 'replies'
    ? sampleReplies.filter((r) => !slash || r.label.toLowerCase().includes(slash)).map((r) => ({ id: r.id, label: r.label, hint: r.text.replace('{name}', name) }))
    : mode === 'articles' ? sampleArticles.map((a) => ({ id: a, label: a, hint: '' })) : []
  const chosen = Math.min(active, options.length - 1)
  const ready = slash === null && (draft.text.trim() !== '' || draft.files.length > 0 || Boolean(draft.article))

  const pick = (option: (typeof options)[number]) => {
    if (mode === 'replies') onDraft({ ...draft, text: option.hint })
    else onDraft({ ...draft, article: option.id })
    setPicker(null)
    field.current?.focus()
  }
  const toggle = (next: 'replies' | 'articles') => { setActive(0); setPicker((p) => (p === next ? null : next)); field.current?.focus() }
  const submit = () => {
    if (!ready) return
    onSend({ ...draft, text: draft.text.trim() })
    onDraft({ ...emptyDraft, note: draft.note })
    setPicker(null)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (mode && options.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); return setActive((chosen + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length) }
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); return pick(options[chosen]) }
    }
    if (e.key === 'Escape' && mode) { e.preventDefault(); e.stopPropagation(); setPicker(null); if (slash !== null) onDraft({ ...draft, text: '' }); return }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() }
  }

  return (
    <form className={styles.composer} data-note={draft.note || undefined} onSubmit={(e) => { e.preventDefault(); submit() }}>
      <AnimatePresence initial={false}>
        {mode && (
          <motion.div key="picker" className={styles.pickerWrap} {...collapse}>
            {options.length ? (
              <ul className={styles.picker} role="listbox" id={`${id}-list`} aria-label={mode === 'replies' ? 'Saved replies' : 'Help articles'}>
                {options.map((o, i) => (
                  <li key={o.id} id={`${id}-${i}`} role="option" aria-selected={i === chosen} onPointerEnter={() => setActive(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(o)}>
                    <span>{o.label}</span>
                    {o.hint && <span className={styles.hint}>{o.hint}</span>}
                  </li>
                ))}
              </ul>
            ) : <p className={styles.noMatch}>No saved reply matches “{slash}”.</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <div className={styles.modes}>
        <SegmentedControl label="Message type" options={[{ value: 'reply', label: 'Reply' }, { value: 'note', label: 'Note' }]} value={draft.note ? 'note' : 'reply'} onValueChange={(v) => onDraft({ ...draft, note: v === 'note' })} />
        {draft.note && <span className={styles.meta}>Only your team sees notes</span>}
      </div>
      {/* reuse-ok: the composer field has no chrome of its own; the card around it is the field */}
      <textarea
        ref={field}
        className={styles.field}
        rows={2}
        value={draft.text}
        aria-label={draft.note ? 'Internal note' : `Reply to ${name}`}
        placeholder={draft.note ? 'Add a note for your team' : `Reply to ${name}, or type / for saved replies`}
        aria-haspopup="listbox"
        aria-controls={mode ? `${id}-list` : undefined}
        aria-activedescendant={mode && options.length ? `${id}-${chosen}` : undefined}
        onChange={(e) => { setActive(0); onDraft({ ...draft, text: e.target.value }) }}
        onKeyDown={onKeyDown}
        onBlur={() => setPicker(null)}
      />
      {(draft.files.length > 0 || draft.article) && (
        <ul className={styles.pending} aria-label="Attached">
          {draft.files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              <Paperclip size={iconSize.sm} aria-hidden="true" /><span>{f.name}</span>
              <Button iconOnly variant="ghost" size="xs" aria-label={`Remove ${f.name}`} onClick={() => onDraft({ ...draft, files: draft.files.filter((_, at) => at !== i) })}><X size={iconSize.xs} aria-hidden="true" /></Button>
            </li>
          ))}
          {draft.article && (
            <li>
              <BookOpen size={iconSize.sm} aria-hidden="true" /><span>{draft.article}</span>
              <Button iconOnly variant="ghost" size="xs" aria-label={`Remove ${draft.article}`} onClick={() => onDraft({ ...draft, article: undefined })}><X size={iconSize.xs} aria-hidden="true" /></Button>
            </li>
          )}
        </ul>
      )}
      <div className={styles.tools}>
        <Button variant="ghost" size="sm" aria-pressed={mode === 'replies'} onPointerDown={(e) => e.preventDefault()} onClick={() => toggle('replies')}><Zap size={iconSize.sm} aria-hidden="true" /><span className={styles.toolLabel}>Saved replies</span></Button>
        <Button variant="ghost" size="sm" aria-pressed={mode === 'articles'} onPointerDown={(e) => e.preventDefault()} onClick={() => toggle('articles')}><BookOpen size={iconSize.sm} aria-hidden="true" /><span className={styles.toolLabel}>Article</span></Button>
        <Button variant="ghost" size="sm" iconOnly aria-label="Attach files" onClick={() => files.current?.click()}><Paperclip size={iconSize.md} aria-hidden="true" /></Button>
        {/* reuse-ok: a hidden picker behind the paperclip; the conversation itself is the drop target */}
        <input ref={files} type="file" multiple hidden onChange={(e) => { onDraft({ ...draft, files: [...draft.files, ...Array.from(e.target.files ?? [])] }); e.target.value = '' }} />
        <span className={styles.send}>
          <Button type="submit" size="sm" disabled={!ready}>{draft.note ? 'Add note' : 'Send'} <SendHorizontal size={iconSize.sm} aria-hidden="true" /></Button>
        </span>
      </div>
    </form>
  )
}
