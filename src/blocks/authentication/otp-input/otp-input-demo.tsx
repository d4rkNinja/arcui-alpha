'use client'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../../components/actions/button/button'
import { OtpInput } from './otp-input'
import s from './otp-input-demo.module.css'

type Status = 'idle' | 'loading' | 'success' | 'error'

/** A one-time code step. The sample code is 482913; nothing is sent. */
export function OtpInputDemo() {
  const [code, setCode] = useState('482')
  const [error, setError] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const timer = useRef(0)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const verify = (entered = code) => {
    // An accepted code stays accepted: pressing "Verified" again must not send it a second time.
    if (status === 'loading' || status === 'success') return
    if (entered.length < 6) {
      setError('Enter all 6 digits.')
      setStatus('error')
      return
    }
    setError('')
    setStatus('loading')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      if (entered === '482913') {
        setStatus('success')
      } else {
        setStatus('error')
        setError('That code does not match. Check the latest email.')
      }
    }, 650)
  }

  const clear = () => {
    window.clearTimeout(timer.current)
    setCode('')
    setError('')
    setStatus('idle')
  }

  return (
    <div className={s.stage}>
      <div className={s.card}>
        <h2 className={s.title}>Check your email</h2>
        <p className={s.text}>We sent a six digit code to priya@tallyhouse.example.</p>
        <OtpInput
          label="Verification code"
          value={code}
          disabled={status === 'loading' || status === 'success'}
          success={status === 'success'}
          error={error}
          description={status === 'success' ? 'Code accepted.' : 'The code expires in 10 minutes.'}
          onChange={(next) => {
            setCode(next)
            setError('')
            setStatus('idle')
            if (next.length === 6 && code.length < 6) verify(next)
          }}
        />
        <Button className={s.wide} size="lg" status={status} successLabel="Verified" errorLabel="Try again" onClick={() => verify()}>Verify</Button>
        <Button variant="ghost" size="sm" onClick={clear}>Clear code</Button>
      </div>
      <p className={s.note}>Sample verification. Type 913 to finish the code 482913. Nothing is sent.</p>
    </div>
  )
}
