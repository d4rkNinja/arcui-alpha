'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useRef, useState } from 'react'
import { FileCode2, RotateCcw, Save, Server } from 'lucide-react'
import { Button } from '../../actions/button/button'
import { cx } from '../../../utilities/cx'
import { CodeEditor } from './code-editor'
import s from './code-editor.module.css'

const saved = `export async function onSignup(user) {
  // The welcome series starts an hour after signup
  const hour = 60 * 60 * 1000
  await schedule('welcome', user.email, hour)
  if (user.invitedBy) {
    await schedule('credit-both', user.invitedBy, 0)
  }
  return { ok: true }
}`

const later = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** The reference state: an automation script being edited in a deployment panel, with the dirty state in the header and saving in the footer. */
export function CodeEditorDemo() {
  const [code, setCode] = useState(saved)
  const [kept, setKept] = useState(saved)
  const [generation, setGeneration] = useState(0)
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle')
  const saving = useRef(false)
  const dirty = code !== kept
  const save = () => {
    if (saving.current) return
    saving.current = true
    setStatus('loading')
    void later(900)
      .then(() => { setKept(code); setStatus('success') })
      .then(() => later(1600))
      .then(() => { setStatus('idle'); saving.current = false })
  }
  const revert = () => {
    setCode(kept)
    setGeneration((g) => g + 1)
  }
  return (
    <div className={s.demo} data-house="">
      <section className={s.panel} aria-label="Automation script">
        <header className={s.panelHead}>
          <span className={s.file}><FileCode2 size={iconSize.md} aria-hidden="true" /><strong>onboarding-email.js</strong></span>
          <span className={cx(s.chip, dirty ? s.chipDirty : s.chipSaved)}>{dirty ? 'Unsaved changes' : 'Saved'}</span>
          <span className={s.headMeta}><Server size={iconSize.sm} aria-hidden="true" />Node 20 · runs on every signup</span>
        </header>
        <div className={s.editorWrap}>
          <CodeEditor key={generation} label="Automation script source" initial={kept} onChange={setCode} />
        </div>
        <footer className={s.panelFoot}>
          <Button size="sm" status={status} successLabel="Saved" disabled={!dirty || status !== 'idle'} onClick={save}><Save size={iconSize.md} aria-hidden="true" />Save changes</Button>
          <Button size="sm" variant="soft" disabled={!dirty || status !== 'idle'} onClick={revert}><RotateCcw size={iconSize.md} aria-hidden="true" />Revert</Button>
          <span className={s.footMeta}>Deployed to the edge, closest region first</span>
        </footer>
      </section>
      <p className={s.muted}>Sample function. Saving goes nowhere and nothing is deployed.</p>
    </div>
  )
}
