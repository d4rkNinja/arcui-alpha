'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState } from 'react'
import { pop } from '../../../design-system/motion/presets'
import { useTimeout } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../segmented-control/segmented-control'
import { CodeEditor } from './code-editor'
import s from './code-editor.module.css'

const sample = `export async function onSignup(user) {
  // The welcome series starts an hour after signup
  const hour = 60 * 60 * 1000
  await schedule('welcome', user.email, hour)
  if (user.invitedBy) {
    await schedule('credit-both', user.invitedBy, 0)
  }
  return { ok: true }
}`

const pairs: Record<string, string> = { '}': '{', ']': '[', ')': '(' }

/** The first bracket that does not match, ignoring strings and line comments. */
function findProblem(code: string) {
  const open: { c: string; line: number }[] = []
  let line = 1
  for (const [token] of code.matchAll(/\/\/.*|"[^"\n]*"|'[^'\n]*'|`[^`]*`|[{}[\]()]|\n/g)) {
    if (token === '\n') line += 1
    else if (token === '{' || token === '[' || token === '(') open.push({ c: token, line })
    else if (pairs[token] && open.pop()?.c !== pairs[token]) return { line, message: `“${token}” has nothing to close.` }
  }
  const left = open.pop()
  return left ? { line: left.line, message: `“${left.c}” is never closed.` } : null
}

/** An automation script being edited: changed lines are marked, saving checks the brackets first and reports the line that fails. */
export function CodeEditorDemo() {
  const [code, setCode] = useState(sample)
  const [saved, setSaved] = useState(sample)
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [problem, setProblem] = useState<ReturnType<typeof findProblem>>(null)
  const [mode, setMode] = useState('edit')
  const locked = mode === 'read'
  const later = useTimeout()
  const busy = useRef(false)
  const dirty = code !== saved

  const save = () => {
    if (busy.current || !dirty) return
    busy.current = true
    setStatus('loading')
    later(() => {
      const found = findProblem(code)
      setProblem(found)
      if (!found) setSaved(code)
      setStatus(found ? 'error' : 'success')
      later(() => { setStatus('idle'); busy.current = false }, 1400)
    }, 700)
  }

  return (
    <div className={s.demo}>
      <CodeEditor
        file="onboarding-email.js"
        label="Automation script source"
        value={code}
        saved={saved}
        problem={problem}
        readOnly={locked}
        onSave={save}
        onChange={(next) => { setCode(next); if (problem) setProblem(findProblem(next)) }}
        actions={
          <>
            <AnimatePresence initial={false}>
              {!locked && dirty && status === 'idle' && (
                <motion.span key="revert" {...pop}>
                  <Button size="sm" variant="ghost" onClick={() => { setCode(saved); setProblem(null) }}>Revert</Button>
                </motion.span>
              )}
            </AnimatePresence>
            <Button size="sm" status={status} successLabel="Saved" errorLabel="Not saved" disabled={locked || (!dirty && status === 'idle')} onClick={save}>Save</Button>
          </>
        }
      />
      <div className={s.views}>
        <SegmentedControl label="Access" value={mode} onValueChange={setMode} options={[{ value: 'edit', label: 'Editing' }, { value: 'read', label: 'Read only' }]} />
      </div>
      <p className={s.note}>Sample script. Saving is simulated and nothing is deployed.</p>
    </div>
  )
}
