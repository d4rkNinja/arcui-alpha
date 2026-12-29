'use client'
import { LayoutGroup, motion, useDragControls, type PanInfo } from 'motion/react'
import { ArrowRightLeft, GripVertical } from 'lucide-react'
import { useRef, useState } from 'react'
import { ActionMenu } from '../../components/actions/action-menu/action-menu'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { dragging, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import type { DirectoryPerson } from './team-directory-data'
import css from './team-directory.module.css'

/** Everyone under a person, so nobody can be moved beneath their own report. */
export function descendants(people: DirectoryPerson[], id: string): string[] {
  return people.filter((p) => p.managerId === id).flatMap((p) => [p.id, ...descendants(people, p.id)])
}

export type OrgChartProps = {
  people: DirectoryPerson[]
  selected: string | null
  onSelect: (id: string) => void
  onMove: (id: string, managerId: string) => void
}

type NodeProps = OrgChartProps & { person: DirectoryPerson; over: string | null; setOver: (id: string | null) => void; moving: string | null; setMoving: (id: string | null) => void }

function Node(props: NodeProps) {
  const { person, people, selected, onSelect, onMove, over, setOver, moving, setMoving } = props
  const controls = useDragControls()
  const target = useRef<string | null>(null)
  const reports = people.filter((p) => p.managerId === person.id)
  const blocked = [person.id, ...descendants(people, person.id)]
  const managers = people.filter((p) => !blocked.includes(p.id) && !p.invited && people.some((r) => r.managerId === p.id || p.managerId === null))
  const top = person.managerId === null

  const onDrag = (_: unknown, info: PanInfo) => {
    const hit = document
      .elementsFromPoint(info.point.x - window.scrollX, info.point.y - window.scrollY)
      .map((el) => el.closest<HTMLElement>('[data-person]')?.dataset.person)
      .find((id) => id && !blocked.includes(id) && id !== person.managerId)
    target.current = hit ?? null
    setOver(target.current)
  }

  return (
    <motion.li
      className={css.node}
      layout="position"
      // reuse-ok: the whole person card travels to its new manager; it is not a selection pill
      layoutId={`org-${person.id}`}
      drag={!top}
      dragListener={false}
      dragControls={controls}
      dragSnapToOrigin
      dragMomentum={false}
      whileDrag={dragging}
      transition={transitions.layout}
      data-moving={moving === person.id || undefined}
      onDrag={onDrag}
      onDragStart={() => setMoving(person.id)}
      onDragEnd={() => {
        setMoving(null)
        setOver(null)
        if (target.current) onMove(person.id, target.current)
        target.current = null
      }}
    >
      <div className={css.orgCard} data-person={person.id} data-over={over === person.id || undefined} data-selected={selected === person.id || undefined}>
        {!top && (
          <span className={css.grip} aria-hidden="true" onPointerDown={(e) => { e.preventDefault(); controls.start(e) }}>
            <GripVertical size={iconSize.sm} />
          </span>
        )}
        <Button variant="ghost" className={css.orgOpen} onClick={() => onSelect(person.id)}>
          <span className={css.orgBody}>
            <Avatar name={person.name} size="sm" aria-hidden />
            <span className={css.orgText}><span className={css.name}>{person.name}</span><span className={css.muted}>{person.role}</span></span>
          </span>
        </Button>
        {!top && (
          <ActionMenu
            align="end"
            announce={false}
            shortcuts={false}
            trigger={<Button iconOnly variant="ghost" size="sm" aria-label={`Change manager for ${person.name}`}><ArrowRightLeft size={iconSize.sm} aria-hidden="true" /></Button>}
            actions={managers.filter((m) => m.id !== person.managerId).map((m) => ({ id: m.id, label: m.name, group: 'Report to', run: () => onMove(person.id, m.id) }))}
          />
        )}
      </div>
      {!top && reports.length > 0 && (
        <ul className={css.branch} aria-label={`Reports to ${person.name}`}>
          {reports.map((r) => <Node key={r.id} {...props} person={r} />)}
        </ul>
      )}
    </motion.li>
  )
}

/** Reporting lines as a tree. Drag a card by its grip onto a new manager, or use the move menu on the card. */
export function OrgChart(props: OrgChartProps) {
  const [over, setOver] = useState<string | null>(null)
  const [moving, setMoving] = useState<string | null>(null)
  const top = props.people.find((p) => p.managerId === null)
  if (!top) return null
  const shared = { ...props, over, setOver, moving, setMoving }
  const leads = props.people.filter((p) => p.managerId === top.id)
  return (
    <LayoutGroup>
      <div className={css.org} data-dragging={moving !== null || undefined}>
        <ul className={css.orgTop}><Node {...shared} person={top} /></ul>
        <ul className={css.columns} aria-label={`Reports to ${top.name}`}>
          {leads.map((lead) => <Node key={lead.id} {...shared} person={lead} />)}
        </ul>
        <p className={css.muted}>Drag a card by its grip onto a new manager. From the keyboard, use the move button on the card.</p>
      </div>
    </LayoutGroup>
  )
}
