'use client'
import { Pill } from '../../kit/kit'
import { VirtualList } from './virtual-list'
import s from './virtual-list-demo.module.css'

const routes = ['Quayside to Kiln Road', 'Ferry Steps to Millrace', 'Hillcrest to Terrace Lane', 'Rail Yard to Market Square', 'Orchard Gate to Quayside']
const states = [
  { label: 'Delivered', tone: 'success' },
  { label: 'In transit', tone: 'accent' },
  { label: 'Delivered', tone: 'success' },
  { label: 'Sorting', tone: 'neutral' },
  { label: 'Delayed', tone: 'warning' },
] as const

/** Ten thousand sample parcel records: every row has a route and a state, and only the visible ones are mounted. */
export function VirtualListDemo() {
  return (
    <div className={s.scene}>
      <VirtualList
        height={320}
        label="Records"
        renderRow={(i) => {
          const state = states[(i * 7 + 3) % states.length]
          return (
            <>
              <span className={s.id}>Record {i + 1}</span>
              <span className={s.route}>{routes[(i * 3 + 1) % routes.length]}</span>
              <Pill tone={state.tone}>{state.label}</Pill>
            </>
          )
        }}
      />
      <p className={s.note}>Sample parcel records. Type a row number to jump to it.</p>
    </div>
  )
}
