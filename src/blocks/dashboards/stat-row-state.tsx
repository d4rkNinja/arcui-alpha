'use client'
import { AnimatePresence, motion } from 'motion/react'
import { CircleAlert, Inbox } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import s from './stat-row-state.module.css'

/** What a data region is showing. */
export type BlockStatus = 'ready' | 'loading' | 'empty' | 'error'

export interface BlockStateProps {
  /** Which state to show. */
  status?: BlockStatus
  /** Names the data, for the loading announcement: "Loading retention". */
  subject?: string
  /** Placeholder shape while loading. */
  shape?: 'card' | 'rows' | 'stats'
  /** Heading when there is nothing to show. */
  emptyTitle?: string
  /** What would fill the empty region. */
  emptyDescription?: string
  /** Heading when loading failed. */
  errorTitle?: string
  /** What failed and what is kept. */
  errorDescription?: string
  /** Shows a retry button on the error state. */
  onRetry?: () => void
  /** Extra action for the empty state. */
  emptyAction?: ReactNode
  /** There are no records to draw: the region is not rendered and shows the empty state unless loading or failed. */
  blank?: boolean
  /** Layout class for the data region, such as the column gap of the block. */
  className?: string
  /** The data region. It stays mounted under a state, so selection and zoom survive a refresh. */
  children?: ReactNode
}

/**
 * Loading, empty and error states for the data region of a block. The region keeps its size while a state covers it,
 * so a refresh does not move the page.
 */
export function BlockState({
  status = 'ready', subject = 'data', shape = 'card', emptyTitle = 'Nothing to show yet', emptyDescription = 'Data appears here once there is some to report.',
  errorTitle = `Couldn\u2019t load ${subject}`, errorDescription = 'Nothing was changed. Try loading it again.', onRetry, emptyAction, blank = false, className, children,
}: BlockStateProps) {
  const reduced = useReducedMotion()
  const shown: BlockStatus = status === 'ready' && blank ? 'empty' : status
  const ready = shown === 'ready'
  // Keeps focus in the region when the retry button that had it is replaced.
  const root = useRef<HTMLDivElement>(null)
  const retried = useRef(false)
  useEffect(() => {
    if (status === 'error' || !retried.current) return
    if (status === 'ready') retried.current = false
    root.current?.focus({ preventScroll: true })
  }, [status])
  return (
    <div ref={root} className={s.region} tabIndex={-1} data-status={shown} aria-busy={shown === 'loading' || undefined}>
      {!blank && <div className={className ? `${s.content} ${className}` : s.content} data-hidden={!ready || undefined} inert={!ready}>{children}</div>}
      <AnimatePresence initial={false}>
        {!ready && (
          <motion.div
            key={shown}
            className={s.cover}
            data-alone={blank || undefined}
            data-kind={shown}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.press }}
            transition={reduced ? transitions.instant : transitions.enter}
          >
            {shown === 'loading' ? (
              <Skeleton variant={shape} lines={shape === 'card' ? 3 : 5} label={`Loading ${subject}`} className={s.skeleton} />
            ) : shown === 'error' ? (
              <div role="alert" className={s.message}>
                <EmptyState
                  title={errorTitle}
                  description={errorDescription}
                  icon={<CircleAlert size={iconSize.lg} aria-hidden="true" />}
                  action={onRetry ? <Button variant="secondary" onClick={() => { retried.current = true; onRetry() }}>Try again</Button> : undefined}
                />
              </div>
            ) : (
              <div role="status" className={s.message}>
                <EmptyState title={emptyTitle} description={emptyDescription} icon={<Inbox size={iconSize.lg} aria-hidden="true" />} action={emptyAction} />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

const STATES = [
  { value: 'ready', label: 'Ready' },
  { value: 'loading', label: 'Loading' },
  { value: 'empty', label: 'No data' },
  { value: 'error', label: 'Failed' },
]
const RETRY_MS = 900

/** A block with a switch for its data states, used by the block demos. The states are simulated. */
export function BlockStateDemo({ children }: { /** Renders the block in the chosen state. */ children: (state: { status: BlockStatus; onRetry: () => void }) => ReactNode }) {
  const [status, setStatus] = useState<BlockStatus>('ready')
  const [retrying, setRetrying] = useState(false)
  useEffect(() => {
    if (!retrying) return
    const timer = window.setTimeout(() => { setRetrying(false); setStatus('ready') }, RETRY_MS)
    return () => window.clearTimeout(timer)
  }, [retrying])
  const choose = (next: BlockStatus) => { setRetrying(false); setStatus(next) }
  const onRetry = () => { setStatus('loading'); setRetrying(true) }
  return (
    <div className={s.stage}>
      {children({ status, onRetry })}
      <SegmentedControl label="Sample data state" value={status} onValueChange={(next) => choose(next as BlockStatus)} options={STATES} className={s.switch} />
      <p className={s.note}>Sample data. The loading, empty and failed states are simulated.</p>
    </div>
  )
}
