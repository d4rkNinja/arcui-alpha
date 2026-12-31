import { useState } from 'react'
import { Blend, RotateCcw, RotateCw, SquareRoundCorner } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { art } from '../../../utilities/art'
import { Button } from '../../actions/button/button'
import { ScrubInput } from './scrub-input'
import s from './scrub-input-demo.module.css'

const base = { x: 0, y: 0, w: 192, h: 144, r: 0, c: 18, o: 100 }

/** An object and its inspector on one surface, so a drag on any number is seen on the object straight above it. */
export function ScrubInputDemo() {
  const [frame, setFrame] = useState(base)
  const put = (key: keyof typeof base) => (next: number) => setFrame((current) => ({ ...current, [key]: next }))
  const dirty = (Object.keys(base) as (keyof typeof base)[]).some((key) => frame[key] !== base[key])
  return (
    <div className={s.inspector} data-house="">
      <div className={s.board}>
        <img className={s.image} src={art.chair} alt="Sample render of a lounge chair" draggable={false} style={{ width: frame.w, height: frame.h, borderRadius: frame.c, opacity: frame.o / 100, transform: `translate(${frame.x}px, ${frame.y}px) rotate(${frame.r}deg)` }} />
      </div>
      <div className={s.head}>
        <h3 className={s.title}>Frame</h3>
        <p className={s.size}>{Math.round(frame.w)} × {Math.round(frame.h)}</p>
        <Button size="sm" variant="ghost" className={s.reset} disabled={!dirty} onClick={() => setFrame(base)}><RotateCcw size={iconSize.sm} aria-hidden /> Reset</Button>
      </div>
      <div className={s.fields}>
        <ScrubInput label="X" min={-80} max={80} unit="px" value={frame.x} onValueChange={put('x')} />
        <ScrubInput label="Y" min={-80} max={80} unit="px" value={frame.y} onValueChange={put('y')} />
        <ScrubInput label="W" min={24} max={280} unit="px" value={frame.w} onValueChange={put('w')} />
        <ScrubInput label="H" min={24} max={220} unit="px" value={frame.h} onValueChange={put('h')} />
        <ScrubInput label={<RotateCw size={iconSize.md} aria-hidden />} aria-label="Angle" min={-180} max={180} unit="°" value={frame.r} onValueChange={put('r')} />
        <ScrubInput label={<SquareRoundCorner size={iconSize.md} aria-hidden />} aria-label="Corner radius" min={0} max={80} unit="px" value={frame.c} onValueChange={put('c')} />
        <div className={s.wide}>
          <ScrubInput label={<Blend size={iconSize.md} aria-hidden />} aria-label="Opacity" min={0} max={100} unit="%" value={frame.o} onValueChange={put('o')} />
        </div>
      </div>
    </div>
  )
}
