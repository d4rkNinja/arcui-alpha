'use client'
import { useState } from 'react'
import { useAsyncAction } from '../../../hooks/use-timers'
import { kit, Mark, Row, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Popover, PopoverContent, PopoverTrigger } from '../popover/popover'

/** Destructive action confirmed in a popover next to the trigger, optionally by typing a phrase. */
export function InlineConfirm({ label = 'Delete project', consequence = 'This removes 12 files and cannot be undone.', phrase, onConfirm }: { label?: string; consequence?: string; phrase?: string; onConfirm?: () => Promise<unknown> | void }) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const action = useAsyncAction(onConfirm)
  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) { action.reset(); setTyped('') } }}>
      <PopoverTrigger asChild>
        <Button variant="danger">{label}</Button>
      </PopoverTrigger>
      <PopoverContent aria-label={label}>
        <Stack>
          {action.state === 'done' ? (
            <Row><Mark /><span role="status">Done</span></Row>
          ) : (
            <>
              <p className={kit.secondary}>{consequence}</p>
              {phrase && <input className={kit.input} aria-label={`Type ${phrase} to confirm`} placeholder={`Type ${phrase}`} value={typed} onChange={(e) => setTyped(e.target.value)} />}
              {action.state === 'error' && <p className={kit.danger} role="alert">That did not work. Try again.</p>}
              <Row>
                <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
                <Button size="sm" variant="danger" loading={action.state === 'pending'} disabled={!!phrase && typed !== phrase} onClick={action.run}>Confirm</Button>
              </Row>
            </>
          )}
        </Stack>
      </PopoverContent>
    </Popover>
  )
}
