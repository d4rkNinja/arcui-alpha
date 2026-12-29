/** Demo scene: a project card that pins in place and opens into a quick look. */
import { useState } from 'react'
import { Pin, PinOff } from 'lucide-react'
import { iconSize } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { Card } from '../../components/data-display/card/card'
import { checkoutCover } from '../../components/data-display/card/card-art'
import s from './card.module.css'

const facts = [
  ['Due', 'Friday, March 13'],
  ['Open tasks', '7 of 24'],
  ['Last deploy', 'Preview, build 318'],
  ['Data', 'Sample content'],
]

export function CardDemo() {
  const [pinned, setPinned] = useState(false)
  return (
    <div className={s.scene}>
      <Card
        title="Checkout redesign"
        description="One address step, saved cards and a total that shows tax before payment."
        media={<img className={s.media} src={checkoutCover} alt="Checkout form and order summary screens" draggable={false} />}
        badge={<Badge tone="info" dot>In review</Badge>}
        avatar={<Avatar name="Priya Nair" src={v2Avatar('Priya Nair')} size="md" />}
        meta="Priya Nair"
        status={pinned ? 'Pinned just now' : 'Edited 2h ago'}
        details={<dl className={s.facts}>{facts.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>}
        action={
          <Button variant={pinned ? 'secondary' : 'primary'} aria-pressed={pinned} onClick={() => setPinned(!pinned)}>
            {pinned ? <PinOff size={iconSize.sm} aria-hidden="true" /> : <Pin size={iconSize.sm} aria-hidden="true" />}
            {pinned ? 'Unpin' : 'Pin'}
          </Button>
        }
      />
    </div>
  )
}
