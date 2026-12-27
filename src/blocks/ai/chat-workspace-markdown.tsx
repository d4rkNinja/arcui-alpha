'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { Check, Copy } from 'lucide-react'
import { Fragment, useState, type ReactNode } from 'react'
import { useTimeout } from '../../hooks/use-timers'
import type { ChatSource } from './chat-workspace-data'
import { Button } from '../../components/actions/button/button'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import s from './chat-workspace.module.css'

/** Brew cards: the label before each colon is a key and amounts with units are values. */
const brewWords = /^([a-z][a-z ]*)(?=:)|\b(\d+(?:\.\d+)?\s?(?:g|ml|C|minutes|seconds))\b/gm

function highlight(code: string, lang: string): ReactNode {
  if (lang !== 'brew') return code
  const out: ReactNode[] = []
  let last = 0
  let n = 0
  for (const m of code.matchAll(brewWords)) {
    const at = m.index ?? 0
    out.push(code.slice(last, at))
    out.push(<span key={n++} className={m[2] ? s.tType : s.tKeyword}>{m[0]}</span>)
    last = at + m[0].length
  }
  out.push(code.slice(last))
  return out
}

/** Bold, inline code and [n] citations. An unclosed marker styles the rest, so streamed text never shows stray symbols. */
export function Inline({ text, sources }: { text: string; sources: ChatSource[] }) {
  const parts = text.split(/(\*\*[^*]*(?:\*\*|$)|`[^`]*(?:`|$)|\[\d+\])/g).filter((p) => p !== '')
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**')) return <strong key={i}>{p.replace(/^\*\*/, '').replace(/\*\*$/, '')}</strong>
        if (p.startsWith('`')) return <code key={i} className={s.inlineCode}>{p.replace(/^`/, '').replace(/`$/, '')}</code>
        const cite = /^\[(\d+)\]$/.exec(p)
        if (cite) {
          const n = Number(cite[1])
          const src = sources[n - 1]
          return src ? <Citation key={i} n={n} source={src} /> : <Fragment key={i}>{n}</Fragment>
        }
        return <Fragment key={i}>{p}</Fragment>
      })}
    </>
  )
}

function Citation({ n, source }: { n: number; source: ChatSource }) {
  return (
    <Tooltip content={<span className={s.citeBody}><strong>{source.title}</strong><span>{source.domain}</span></span>}>
      <a className={s.citeLink} href={source.url} target="_blank" rel="noreferrer" aria-label={`Source ${n}: ${source.title}, ${source.domain}`}>{n}</a>
    </Tooltip>
  )
}

function CodeBlock({ lang, code, onCopied }: { lang: string; code: string; onCopied: (text: string) => void }) {
  const [copied, setCopied] = useState(false)
  const later = useTimeout()
  const copy = () => {
    void navigator.clipboard?.writeText(code).catch(() => undefined)
    setCopied(true)
    onCopied('Code copied')
    later(() => setCopied(false), 1600)
  }
  return (
    <div className={s.code}>
      <div className={s.codeHead}>
        <span>{lang || 'text'}</span>
        <Button type="button" variant="ghost" size="sm" onClick={copy} aria-label={copied ? 'Copied' : 'Copy code'}>
          {copied ? <Check size={iconSize.sm} aria-hidden="true" /> : <Copy size={iconSize.sm} aria-hidden="true" />}{copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <pre className={s.codeBody}><code>{highlight(code, lang)}</code></pre>
    </div>
  )
}

type Block = { kind: 'p'; text: string } | { kind: 'ol'; items: string[] } | { kind: 'ul'; items: string[] } | { kind: 'h'; text: string } | { kind: 'code'; lang: string; code: string } | { kind: 'table'; rows: string[][] }

const cellsOf = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())

function parse(text: string): Block[] {
  const blocks: Block[] = []
  const lines = text.split('\n')
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const fence = /^```(\w*)/.exec(line)
    if (fence) {
      const body: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith('```')) body.push(lines[i++])
      i++
      blocks.push({ kind: 'code', lang: fence[1], code: body.join('\n') })
    } else if (line.startsWith('|')) {
      const rows: string[][] = []
      while (i < lines.length && lines[i].startsWith('|')) rows.push(cellsOf(lines[i++]))
      blocks.push({ kind: 'table', rows })
    } else if (/^\d+\.\s/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) items.push(lines[i++].replace(/^\d+\.\s/, ''))
      blocks.push({ kind: 'ol', items })
    } else if (/^[-*]\s/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^[-*]\s/.test(lines[i])) items.push(lines[i++].replace(/^[-*]\s/, ''))
      blocks.push({ kind: 'ul', items })
    } else if (/^#{1,3}\s/.test(line)) {
      blocks.push({ kind: 'h', text: line.replace(/^#{1,3}\s/, '') })
      i++
    } else if (line.trim() === '') {
      i++
    } else {
      const para: string[] = [line]
      i++
      while (i < lines.length && lines[i].trim() !== '' && !/^(```|\||\d+\.\s|[-*]\s|#{1,3}\s)/.test(lines[i])) para.push(lines[i++])
      blocks.push({ kind: 'p', text: para.join(' ') })
    }
  }
  return blocks
}

/** Renders the small markdown subset the chat accepts. */
export function Markdown({ text, sources, onCopied }: { text: string; sources: ChatSource[]; onCopied: (text: string) => void }) {
  return (
    <div className={s.markdown}>
      {parse(text).map((b, i) => {
        if (b.kind === 'p') return <p key={i}><Inline text={b.text} sources={sources} /></p>
        if (b.kind === 'h') return <h4 key={i} className={s.mdHeading}><Inline text={b.text} sources={sources} /></h4>
        if (b.kind === 'ol') return <ol key={i}>{b.items.map((t, j) => <li key={j}><Inline text={t} sources={sources} /></li>)}</ol>
        if (b.kind === 'ul') return <ul key={i}>{b.items.map((t, j) => <li key={j}><Inline text={t} sources={sources} /></li>)}</ul>
        if (b.kind === 'table') {
          const [head, ...body] = b.rows
          // Columns whose every cell leads with a figure align to the end.
          const end = head.map((_, j) => (j > 0 && body.length > 0 && body.every((row) => /^\d/.test(row[j] ?? '')) ? true : undefined))
          return (
            <div key={i} className={s.tableWrap} tabIndex={0} role="region" aria-label="Recipe table">
              {/* reuse-ok: a static table rendered from markdown, with no sorting or row actions */}
              <table className={s.recipe}>
                <thead><tr>{head.map((c, j) => <th key={j} scope="col" data-end={end[j]}><Inline text={c} sources={sources} /></th>)}</tr></thead>
                <tbody>{body.map((row, r) => <tr key={r}>{row.map((c, j) => (j === 0 ? <th key={j} scope="row"><Inline text={c} sources={sources} /></th> : <td key={j} data-end={end[j]}><Inline text={c} sources={sources} /></td>))}</tr>)}</tbody>
              </table>
            </div>
          )
        }
        return <CodeBlock key={i} lang={b.lang} code={b.code} onCopied={onCopied} />
      })}
    </div>
  )
}
