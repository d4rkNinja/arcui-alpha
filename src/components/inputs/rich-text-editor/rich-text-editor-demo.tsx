'use client'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Redo2, RotateCcw, Undo2 } from 'lucide-react'
import Button from '../../actions/button/button'
import { CopyButton } from '../../actions/copy-button/copy-button'
import { collapse } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import SegmentedControl from '../segmented-control/segmented-control'
import { RichTextEditor, type RichTextEditorHandle } from './rich-text-editor'
import styles from './rich-text-editor-demo.module.css'

const start = '# Release notes\n\nVersion 3.2 goes out on **Tuesday**.\n\n- Schedule reports _weekly or monthly_\n- Reassign tickets in bulk\n- Read the new [API guide](https://example.com/docs)'

/** Release notes you can edit or lock, with the Markdown they produce one press away. */
export function RichTextEditorDemo() {
  const editor = useRef<RichTextEditorHandle>(null)
  const [doc, setDoc] = useState({ markdown: start, text: '' })
  const [history, setHistory] = useState({ canUndo: false, canRedo: false })
  const [mode, setMode] = useState('edit')
  const [open, setOpen] = useState(false)
  const reduced = useReducedMotion()
  const locked = mode === 'read'
  useEffect(() => {
    const handle = editor.current
    if (handle) setDoc({ markdown: handle.getMarkdown(), text: handle.getText() })
  }, [])
  const words = doc.text.split(/\s+/).filter(Boolean).length

  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <div className={styles.bar}>
          <Button variant="ghost" size="sm" iconOnly aria-label="Undo" disabled={locked || !history.canUndo} onClick={() => editor.current?.undo()}><Undo2 size={iconSize.md} aria-hidden="true" /></Button>
          <Button variant="ghost" size="sm" iconOnly aria-label="Redo" disabled={locked || !history.canRedo} onClick={() => editor.current?.redo()}><Redo2 size={iconSize.md} aria-hidden="true" /></Button>
          <Button variant="ghost" size="sm" iconOnly aria-label="Reset to the starting notes" disabled={locked} onClick={() => editor.current?.setMarkdown(start)}><RotateCcw size={iconSize.md} aria-hidden="true" /></Button>
          <span className={styles.words}>{words} {words === 1 ? 'word' : 'words'}</span>
        </div>
        <div className={styles.body}>
          <RichTextEditor ref={editor} aria-label="Release notes" readOnly={locked} placeholder="Write the release notes" defaultMarkdown={start} onChange={(value) => setDoc({ markdown: value.markdown, text: value.text })} onHistoryChange={setHistory} />
        </div>
        <div className={styles.actions}>
          <SegmentedControl label="Access" value={mode} onValueChange={setMode} options={[{ value: 'edit', label: 'Editing' }, { value: 'read', label: 'Read only' }]} />
          <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((value) => !value)}>Markdown <ChevronDown size={iconSize.sm} aria-hidden="true" /></Button>
        </div>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div key="output" className={styles.clip} {...collapse} transition={reduced ? { duration: 0 } : collapse.transition}>
              <pre className={styles.output} tabIndex={0} aria-label="Markdown output">{doc.markdown}</pre>
              <CopyButton value={doc.markdown} label="Copy Markdown" variant="plain" size="sm" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className={styles.note}>Sample document. Copy uses your clipboard.</p>
    </div>
  )
}
