'use client'
import { motion } from 'motion/react'
import { ChevronDown, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { kit, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Slider } from '../../inputs/slider/slider'

export type Track = { title: string; artist: string; seconds: number }
const sample: Track[] = [{ title: 'Low Tide', artist: 'Sample Ensemble', seconds: 214 }, { title: 'North Window', artist: 'Sample Ensemble', seconds: 187 }, { title: 'Paper Lanterns', artist: 'Demo Trio', seconds: 242 }]
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** A mini player that grows in place into a full player. Demo transport: no audio is bundled. */
export function MediaPlayer({ tracks = sample }: { tracks?: Track[] }) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [open, setOpen] = useState(false)
  const track = tracks[index]
  const go = (d: number) => { setIndex((i) => (i + d + tracks.length) % tracks.length); setTime(0) }
  useInterval(() => (time + 1 >= track.seconds ? go(1) : setTime(time + 1)), playing ? 1000 : null)
  const toggle = <Button iconOnly aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={18} /> : <Play size={18} />}</Button>
  return (
    <motion.div layout className={kit.panel} transition={transitions.layout} style={{ maxWidth: 'var(--width-panel)' }} role="region" aria-label="Player">
      <motion.div layout className={open ? kit.stack : kit.row}>
        <motion.button layout type="button" aria-label={open ? 'Collapse player' : 'Expand player'} aria-expanded={open} onClick={() => setOpen(!open)} className={kit.bare} style={{ width: open ? '100%' : 'var(--space-16)', aspectRatio: '1', flex: 'none', borderRadius: 'var(--radius-control)', background: 'var(--accent-subtle)', display: 'grid', placeItems: 'center', maxHeight: 'var(--height-chart)' }}>
          {open ? <ChevronDown aria-hidden="true" /> : <motion.span aria-hidden="true" animate={{ rotate: playing ? 90 : 0 }}>♪</motion.span>}
        </motion.button>
        <motion.div layout="position" className={kit.grow}>
          <div className={`${kit.heading} ${kit.truncate}`}><Swap id={track.title}>{track.title}</Swap></div>
          <div className={kit.muted}>{track.artist}</div>
        </motion.div>
        {!open && toggle}
      </motion.div>
      {open && (
        <motion.div className={kit.stack} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <Slider label="Position" min={0} max={track.seconds} value={time} onValueChange={setTime} format={clock} />
          <Row className={kit.center}>
            <Button iconOnly variant="ghost" aria-label="Previous track" onClick={() => go(-1)}><SkipBack size={18} /></Button>
            {toggle}
            <Button iconOnly variant="ghost" aria-label="Next track" onClick={() => go(1)}><SkipForward size={18} /></Button>
          </Row>
        </motion.div>
      )}
    </motion.div>
  )
}
