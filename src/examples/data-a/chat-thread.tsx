/** Demo scene: a billing support conversation with a simulated customer. */
import { useEffect, useRef, useState } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { iconSize } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { ChatThread, type ChatMessage } from '../../components/data-display/chat-thread/chat-thread'
import { statement } from '../../components/data-display/chat-thread/chat-thread-art'
import s from './chat-thread.module.css'

const at = (minute: number) => Date.UTC(2026, 2, 4, 10, minute)
const opening: ChatMessage[] = [
  { id: '1', authorId: 'dana', text: 'Hi, our March invoice was charged twice. Can you check?', createdAt: at(2) },
  { id: '2', authorId: 'dana', createdAt: at(3), attachments: [{ id: 'img', name: 'statement.png', kind: 'image', url: statement, width: 480, height: 300, alt: 'Card statement showing two charges of $1,740.00 on March 1' }] },
  { id: '3', authorId: 'me', text: 'Thanks, Dana. I can see both payments on March 1.', createdAt: at(9), status: 'read' },
  { id: '4', authorId: 'me', text: 'The first one was a retry after a declined card. I have refunded it.', createdAt: at(10), status: 'read', attachments: [{ id: 'pdf', name: 'refund-receipt.pdf', kind: 'file', size: 48_200 }] },
  { id: '5', authorId: 'dana', text: 'That was quick, thank you.', createdAt: at(14), reactions: [{ emoji: '👍', count: 1, mine: true }] },
]
const answers = ['Got it, thanks. I will watch for the refund.', 'Great. Nothing else from me today.', 'Perfect, I will let finance know.']

export function ChatThreadDemo() {
  const [messages, setMessages] = useState(opening)
  const [typing, setTyping] = useState<string[]>([])
  const [resolved, setResolved] = useState(false)
  const timers = useRef<number[]>([])
  const sent = useRef(0)
  useEffect(() => () => timers.current.forEach(window.clearTimeout), [])
  const later = (ms: number, run: () => void) => timers.current.push(window.setTimeout(run, ms))

  function send(text: string, files: File[]) {
    const n = (sent.current += 1)
    const id = `me-${n}`
    const attachments = files.map((file, i) => ({ id: `${id}-${i}`, name: file.name, size: file.size, kind: 'file' as const }))
    setMessages((all) => [...all, { id, authorId: 'me', text: text || undefined, attachments, createdAt: at(14 + n * 2), status: 'sending' }])
    const mark = (status: ChatMessage['status']) => setMessages((all) => all.map((m) => (m.id === id ? { ...m, status } : m)))
    later(500, () => mark('delivered'))
    later(1100, () => { mark('read'); setTyping(['dana']) })
    later(2800, () => {
      setTyping([])
      setMessages((all) => [...all, { id: `dana-${n}`, authorId: 'dana', text: answers[(n - 1) % answers.length], createdAt: at(15 + n * 2) }])
    })
  }

  return (
    <div className={s.scene}>
      <section className={s.card} aria-label="Support conversation">
        <header className={s.head}>
          <Avatar name="Dana Ortiz" src={v2Avatar('Dana Ortiz')} size="md" status="online" />
          <div className={s.who}>
            <h2 className={s.title}>Dana Ortiz</h2>
            <p className={s.sub}>Billing, sample chat</p>
          </div>
          <Button size="sm" variant={resolved ? 'secondary' : 'primary'} onClick={() => setResolved(!resolved)}>
            {resolved ? <RotateCcw size={iconSize.sm} aria-hidden="true" /> : <Check size={iconSize.sm} aria-hidden="true" />}
            {resolved ? 'Reopen' : 'Resolve'}
          </Button>
        </header>
        <div className={s.body}>
          <ChatThread
            label="Conversation with Dana Ortiz"
            currentUserId="me"
            participants={[{ id: 'me', name: 'You', avatar: v2Avatar('Priya Nair') }, { id: 'dana', name: 'Dana Ortiz', avatar: v2Avatar('Dana Ortiz') }]}
            messages={messages}
            typing={typing}
            readBy={{ dana: messages.filter((m) => m.authorId === 'me' && m.status === 'read').at(-1)?.id ?? '' }}
            placeholder="Reply to Dana"
            composer={!resolved}
            suggestions={['Refunds take 3 to 5 days', 'Anything else I can do?']}
            onSend={(draft) => send(draft.text, draft.files)}
            onReact={(id, emoji) =>
              setMessages((all) =>
                all.map((m) => {
                  if (m.id !== id) return m
                  const list = m.reactions ?? []
                  const hit = list.find((r) => r.emoji === emoji)
                  const next = hit ? list.map((r) => (r === hit ? { ...r, mine: !r.mine, count: r.count + (r.mine ? -1 : 1) } : r)) : [...list, { emoji, count: 1, mine: true }]
                  return { ...m, reactions: next.filter((r) => r.count > 0) }
                }),
              )
            }
          />
          {resolved && <p className={s.closed} role="status">Conversation resolved. Reopen it to reply.</p>}
        </div>
      </section>
    </div>
  )
}
