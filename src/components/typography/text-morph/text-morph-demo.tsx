'use client'
import { useState } from 'react'
import { useTimeout } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import { TextMorph } from './text-morph'
import s from './text-morph-demo.module.css'

const steps = [
  { status: 'Ready to deploy', action: 'Deploy', note: 'Build 2,041 passed its checks.' },
  { status: 'Deploying', action: 'Cancel deploy', note: 'Uploading to production. Simulated.' },
  { status: 'Deployed', action: 'Start again', note: 'Build 2,041 is live in this sample.' },
]

/** `Button` keys its label on the text it is given. Passing the text as a prop keeps one `TextMorph` mounted, so its letters can morph. */
function Action({ label }: { label: string }) {
  return <TextMorph>{label}</TextMorph>
}

export function TextMorphDemo() {
  const [step, setStep] = useState(0)
  const later = useTimeout()
  const current = steps[step]
  const press = () => {
    if (step !== 0) return setStep(0)
    setStep(1)
    later(() => setStep((now) => (now === 1 ? 2 : now)), 2400)
  }
  return (
    <div className={s.demo}>
      <div className={s.status} role="status">
        <span className={s.dot} data-step={step} aria-hidden="true" />
        <TextMorph className={s.headline}>{current.status}</TextMorph>
      </div>
      <Button variant={step === 0 ? 'primary' : 'secondary'} onClick={press}><Action label={current.action} /></Button>
      <p className={s.note}>{current.note}</p>
    </div>
  )
}
