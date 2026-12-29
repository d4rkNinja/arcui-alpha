'use client'
import { useEffect, useRef, useState } from 'react'
import { firstName, type SupportConversationRecord, type SupportMessage } from './support-conversation-data'

export type OutgoingReply = { text: string; note: boolean; files: File[]; article?: string }
export type DeskToast = { id: number; title: string; undo?: () => void }

/** A clock that only moves when something happens, so the sample stays believable and the first render never varies. */
const clock = (step: number) => `10:${String(2 + (step % 56)).padStart(2, '0')}`
const size = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`)

/** Local helpdesk state: conversations, sending with a simulated customer, and changes that can be undone. */
export function useSupportDesk(initial: SupportConversationRecord[], agent: string, hooks: { onChange?: (list: SupportConversationRecord[]) => void; onSend?: (id: string, reply: OutgoingReply) => void } = {}) {
  const [list, setList] = useState(initial)
  const [typing, setTyping] = useState<string[]>([])
  const [toast, setToast] = useState<DeskToast | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const step = useRef(0)
  const answered = useRef(new Set<string>())
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const report = useRef(hooks.onChange)
  const first = useRef(true)

  useEffect(() => { report.current = hooks.onChange })
  useEffect(() => {
    if (first.current) { first.current = false; return }
    report.current?.(list)
  }, [list])
  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])

  const later = (ms: number, run: () => void) => { timers.current.push(setTimeout(run, ms)) }
  const patch = (id: string, change: (c: SupportConversationRecord) => Partial<SupportConversationRecord>) =>
    setList((all) => all.map((c) => (c.id === id ? { ...c, ...change(c) } : c)))
  const message = (m: Omit<SupportMessage, 'id' | 'time'>): SupportMessage => {
    step.current += 1
    return { ...m, id: `new-${step.current}`, time: clock(step.current) }
  }

  /** Applies a change to some conversations, records it in their timeline and offers to undo it. */
  const change = (ids: string[], values: Partial<SupportConversationRecord>, title: string, event?: string) => {
    const before = list.filter((c) => ids.includes(c.id))
    const entry = event ? message({ kind: 'event', text: event }) : null
    setList((all) => all.map((c) => (ids.includes(c.id) ? { ...c, ...values, messages: entry ? [...c.messages, { ...entry, id: `${entry.id}-${c.id}` }] : c.messages } : c)))
    step.current += 1
    setToast({
      id: step.current,
      title,
      undo: () => {
        // Only the changed fields go back, so anything sent in the meantime stays.
        setList((all) => all.map((c) => {
          const was = before.find((b) => b.id === c.id)
          if (!was) return c
          const restored = Object.fromEntries(Object.keys(values).map((key) => [key, was[key as keyof SupportConversationRecord]]))
          return { ...c, ...restored, messages: entry ? c.messages.filter((m) => m.id !== `${entry.id}-${c.id}`) : c.messages }
        }))
        setAnnouncement('Change undone')
      },
    })
  }

  const send = (id: string, reply: OutgoingReply) => {
    const target = list.find((c) => c.id === id)
    if (!target) return
    const [file] = reply.files
    const sent = message({
      kind: reply.note ? 'note' : 'reply',
      author: agent,
      text: reply.text,
      article: reply.article,
      file: file && { name: reply.files.length > 1 ? `${file.name} and ${reply.files.length - 1} more` : file.name, size: size(file.size), url: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined },
      state: reply.note ? undefined : 'sending',
    })
    patch(id, (c) => ({ messages: [...c.messages, sent], unread: false, ...(reply.note ? {} : { due: null }) }))
    hooks.onSend?.(id, reply)
    setAnnouncement(reply.note ? 'Note added' : `Reply sent to ${target.customer.name}`)
    if (reply.note) return
    const mark = (state: SupportMessage['state']) => patch(id, (c) => ({ messages: c.messages.map((m) => (m.id === sent.id ? { ...m, state } : m)) }))
    later(600, () => mark('sent'))
    if (!target.answer || answered.current.has(id)) return
    answered.current.add(id)
    later(1500, () => { mark('seen'); setTyping((t) => [...t, id]) })
    later(3600, () => {
      setTyping((t) => t.filter((x) => x !== id))
      const answer = message({ kind: 'customer', author: target.customer.name, text: target.answer! })
      patch(id, (c) => ({ messages: [...c.messages, answer], due: 60, unread: true }))
      setAnnouncement(`${firstName(target.customer.name)} replied`)
    })
  }

  return { list, typing, toast, setToast, announcement, patch, change, send }
}
