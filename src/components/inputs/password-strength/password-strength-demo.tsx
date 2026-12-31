'use client'
import { useState } from 'react'
import Button, { type ButtonStatus } from '../../actions/button/button'
import { useTimeout } from '../../../hooks/use-timers'
import { PasswordStrength } from './password-strength'
import styles from './password-strength-demo.module.css'

// Fixed examples, so the preview behaves the same on every visit. A product would generate these.
const suggestions = ['Harbor-Quartz-41-lime', 'Copper_Meadow-92-fig', 'Violet#Anchor-57-oak']

/** Changing a password: live strength, a suggestion, and a rejected submit that says why. */
export function PasswordStrengthDemo() {
  const [value, setValue] = useState('')
  const [level, setLevel] = useState(0)
  const [error, setError] = useState('')
  const [next, setNext] = useState(0)
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const later = useTimeout()

  const update = () => {
    if (level < 3) return setError(value ? 'Choose a stronger password before updating' : 'Enter a new password')
    setStatus('loading')
    later(() => {
      setStatus('success')
      later(() => {
        setStatus('idle')
        setValue('')
        setLevel(0)
      }, 1700)
    }, 900)
  }

  return (
    <div className={styles.scene}>
      <form className={styles.panel} noValidate onSubmit={(event) => { event.preventDefault(); update() }}>
        <div className={styles.head}>
          <h2 className={styles.title}>Change password</h2>
          <p className={styles.note}>You stay signed in on this device.</p>
        </div>
        <PasswordStrength label="New password" value={value} error={error || undefined} onValueChange={(typed, strength) => { setValue(typed); setLevel(strength.level); setError('') }}
          suggest={() => { setNext((index) => index + 1); return suggestions[next % suggestions.length]! }} />
        <Button type="submit" status={status} successLabel="Password updated">Update password</Button>
      </form>
      <p className={styles.note}>Sample form. Suggestions are fixed examples and nothing is saved.</p>
    </div>
  )
}
