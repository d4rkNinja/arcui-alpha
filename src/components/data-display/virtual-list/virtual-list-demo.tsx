'use client'
import { Pill } from '../../kit/kit'
import { VirtualList } from './virtual-list'
import s from './virtual-list-demo.module.css'

const customers = ['Harbor Freight Co', 'Lumen Studio', 'Fieldnote Labs', 'Northgate Health', 'Atelier Ouest', 'Orbit Payroll', 'Meridian Foods']
const states = [
  { label: 'Paid', tone: 'success' },
  { label: 'Sent', tone: 'accent' },
  { label: 'Paid', tone: 'success' },
  { label: 'Draft', tone: 'neutral' },
  { label: 'Overdue', tone: 'warning' },
] as const

/** Ten thousand sample invoice records. Only the visible rows are mounted. */
export function VirtualListDemo() {
  return (
    <div className={s.scene}>
      <VirtualList
        height={360}
        label="Records"
        renderRow={(i) => {
          const state = states[(i * 7 + 3) % states.length]
          return (
            <>
              <span className={s.id}><span className={s.word}>Record </span>{i + 1}</span>
              <span className={s.customer}>{customers[(i * 3 + 1) % customers.length]}</span>
              <span className={s.amount}>${(((i * 7919) % 4800) + 120).toLocaleString('en-US')}.00</span>
              <span className={s.state}><Pill tone={state.tone}>{state.label}</Pill></span>
            </>
          )
        }}
      />
      <p className={s.note}>Sample invoice records.</p>
    </div>
  )
}
