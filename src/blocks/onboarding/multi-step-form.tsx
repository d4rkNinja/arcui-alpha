'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { page } from '../../design-system/motion/presets'
import { kit, Mark, Panel, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { RadioGroup } from '../../components/inputs/radio-group/radio-group'
import { Progress } from '../../components/feedback/progress/progress'

const steps = [{ key: 'name', label: 'What is your name?' }, { key: 'company', label: 'Where do you work?' }, { key: 'size', label: 'How big is your team?' }]

/** One question at a time with direction-aware transitions that preserve answers. */
export function MultiStepForm({ onComplete }: { onComplete?: (answers: Record<string, string>) => void }) {
  const [at, setAt] = useState(0)
  const [dir, setDir] = useState(1)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const step = steps[at]
  const go = (n: number) => { setDir(n > at ? 1 : -1); setAt(n) }
  const next = (e: FormEvent) => { e.preventDefault(); if (!answers[step?.key]?.trim()) return; go(at + 1); if (at === steps.length - 1) onComplete?.(answers) }
  return (
    <Panel style={{ maxWidth: 'var(--width-panel)', minHeight: '18rem', overflow: 'hidden' }}>
      <Progress value={at} max={steps.length} label="Progress" />
      <AnimatePresence mode="wait" initial={false}>
        <motion.form key={at} className={kit.stack} onSubmit={next} {...page(dir)}>
          {!step ? (
            <><Row><Mark /><span role="status">Thanks, {answers.name}.</span></Row><Button variant="secondary" onClick={() => go(0)}>Edit answers</Button></>
          ) : (
            <>
              {step.key === 'size' ? <RadioGroup label={step.label} value={answers.size ?? ''} onValueChange={(v: string) => setAnswers({ ...answers, size: v })} options={['1-5', '6-20', '21+'].map((v) => ({ value: v, label: v }))} /> : <Input label={step.label} value={answers[step.key] ?? ''} onChange={(e) => setAnswers({ ...answers, [step.key]: e.target.value })} />}
              <Row><Button variant="ghost" disabled={!at} onClick={() => go(at - 1)}>Back</Button><Button type="submit" disabled={!answers[step.key]?.trim()}>{at === steps.length - 1 ? 'Finish' : 'Next'}</Button></Row>
            </>
          )}
        </motion.form>
      </AnimatePresence>
    </Panel>
  )
}
