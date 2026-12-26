'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Mark, Row, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'

export type LoaderState = 'loading' | 'done' | 'error'

/** A shape that cycles square, circle and diamond while waiting, then resolves to a tick or cross. */
export function ShapeLoader({ state = 'loading', label = 'Saving' }: { state?: LoaderState; label?: string }) {
  const reduced = useReducedMotion()
  return (
    <Row>
      <span style={{ display: 'grid', placeItems: 'center', width: 'var(--icon-xl)', height: 'var(--icon-xl)' }}>
        {state === 'loading' ? (
          <motion.span aria-hidden="true" style={{ width: 'var(--icon-md)', height: 'var(--icon-md)', background: 'var(--accent)' }} animate={reduced ? { borderRadius: '50%' } : { borderRadius: ['10%', '50%', '10%'], rotate: [0, 45, 180], scale: [1, 0.85, 1] }} transition={{ duration: duration.ambient, ease: easing.inOut, repeat: reduced ? 0 : Infinity }} />
        ) : (
          <Mark ok={state === 'done'} />
        )}
      </span>
      <span role="status">{state === 'loading' ? label : state === 'done' ? 'Saved' : 'Could not save'}</span>
    </Row>
  )
}

export function ShapeLoaderDemo() {
  const [state, setState] = useState<LoaderState>('loading')
  return (
    <Stack>
      <ShapeLoader state={state} />
      <Row className={kit.wrap}>
        {(['loading', 'done', 'error'] as const).map((s) => <Button key={s} size="sm" variant={s === state ? 'primary' : 'secondary'} onClick={() => setState(s)}>{s}</Button>)}
      </Row>
    </Stack>
  )
}
