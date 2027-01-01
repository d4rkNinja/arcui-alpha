import { ArrowRight, Settings, Star, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Button, type ButtonSize, type ButtonStatus, type ButtonVariant } from './button'
import s from './button-demo.module.css'

export function ButtonDemo() {
  const [outcome, setOutcome] = useState('succeeds')
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const clear = () => timers.current.splice(0).forEach(clearTimeout)
  useEffect(() => clear, [])
  const upload = () => {
    clear()
    setStatus('loading')
    timers.current.push(setTimeout(() => {
      setStatus(outcome === 'fails' ? 'error' : 'success')
      timers.current.push(setTimeout(() => setStatus('idle'), 2400))
    }, 1300))
  }
  return (
    <div className={s.scene}>
      <div className={s.hero}>
        <Button size="lg" status={status} loadingLabel="Uploading" successLabel="Uploaded" errorLabel="Try again" onClick={upload}><Upload data-lift size={iconSize.md} aria-hidden="true" />Upload file</Button>
        {/* Its line is always there, so the variants below never jump when the result arrives. */}
        <p className={s.result} role="status">{status === 'success' ? 'q3-report.pdf uploaded' : status === 'error' ? 'The upload failed. Press to retry.' : ''}</p>
      </div>
      <div className={s.variants}>
        <Button variant="secondary">Save draft</Button>
        <Button variant="soft">Preview<ArrowRight data-nudge size={iconSize.md} aria-hidden="true" /></Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="danger">Delete</Button>
        <Button variant="secondary" iconOnly aria-label="Settings"><Settings data-turn size={iconSize.md} aria-hidden="true" /></Button>
      </div>
      <SegmentedControl label="Upload outcome" value={outcome} onValueChange={setOutcome} options={[{ value: 'succeeds', label: 'Succeeds' }, { value: 'fails', label: 'Fails' }]} />
      <p className={s.note}>Sample upload. No file leaves your browser.</p>
    </div>
  )
}

const variants: ButtonVariant[] = ['primary', 'secondary', 'soft', 'ghost', 'danger']
const sizes: ButtonSize[] = ['xs', 'sm', 'md', 'lg']
const title = (name: string) => name[0].toUpperCase() + name.slice(1)

/** Every variant in every size and state. */
export function ButtonVariants() {
  return (
    <div className={s.grid}>
      {variants.map((variant) => (
        <section key={variant} className={s.group} aria-label={`${title(variant)} buttons`}>
          <h2 className={s.name}>{title(variant)}</h2>
          <div className={s.row}>
            {sizes.map((size) => <Button key={size} variant={variant} size={size}>Size {size}</Button>)}
            {sizes.map((size) => <Button key={size} variant={variant} size={size} iconOnly aria-label={`Favourite, ${variant} ${size}`}><Star size={size === 'xs' ? iconSize.sm : iconSize.md} aria-hidden="true" /></Button>)}
          </div>
          <div className={s.row}>
            <Button variant={variant} loading>Loading</Button>
            <Button variant={variant} loading loadingLabel="Saving">Save</Button>
            <Button variant={variant} status="success" successLabel="Saved">Save</Button>
            <Button variant={variant} status="error" errorLabel="Try again">Save</Button>
            <Button variant={variant} disabled>Disabled</Button>
          </div>
        </section>
      ))}
    </div>
  )
}
