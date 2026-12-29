/** Demo scene: reviewing a billing page redesign by dragging between the two versions. */
import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { iconSize } from '../../design-system/tokens/tokens'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { ImageCompare } from '../../components/data-display/image-compare/image-compare'
import { billingAfter, billingBefore } from '../../components/data-display/image-compare/image-compare-art'
import s from './image-compare.module.css'

const start = 46

export function ImageCompareDemo() {
  const [orientation, setOrientation] = useState<'horizontal' | 'vertical'>('horizontal')
  const [position, setPosition] = useState(start)
  return (
    <div className={s.scene}>
      <header>
        <h2 className={s.title}>Billing page redesign</h2>
        <p className={s.sub}>Sample screens, version 3 against the current page</p>
      </header>
      <ImageCompare
        label="Current page and redesign"
        orientation={orientation}
        position={position}
        onPositionChange={setPosition}
        labels={['Current', 'Redesign']}
        before={<img src={billingBefore} alt="Current billing page with boxed panels and a dense table" />}
        after={<img src={billingAfter} alt="Redesigned billing page with the amount due first" />}
      />
      <div className={s.controls}>
        <SegmentedControl label="Orientation" value={orientation} onValueChange={(v) => setOrientation(v as 'vertical')} options={[{ value: 'horizontal', label: 'Side by side' }, { value: 'vertical', label: 'Stacked' }]} />
        <Button variant="secondary" disabled={position === start} onClick={() => setPosition(start)}>
          <RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset divider
        </Button>
      </div>
    </div>
  )
}
