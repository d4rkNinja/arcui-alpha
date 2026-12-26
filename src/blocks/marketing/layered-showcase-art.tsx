'use client'
// Artwork for layered-showcase. Kept in its own file; it also exports the flat screen as a small item of its own.
import { BarChart3, Check, Home, User, Wallet } from 'lucide-react'
import { art } from '../../utilities/art'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import s from './layered-showcase.module.css'

/** Design size of the phone, in px. Every layer is drawn at this size. */
export const PHONE = { width: 280, height: 620 }

const bars = [40, 22, 52, 26, 70, 95, 24]
const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** Layer 1: the device and the background of the screen. */
export function SurfaceLayer() {
  return (
    <div className={s.surface}>
      <span className={s.island} />
      <span className={s.clock}>9:41</span>
      <span className={s.signal}><i /><i /><i /><b /></span>
      <span className={s.btnA} /><span className={s.btnB} /><span className={s.btnC} /><span className={s.btnD} />
    </div>
  )
}

/** Layer 2: columns, margins and spacing guides. */
export function GridLayer() {
  return (
    <div className={s.grid}>
      <span className={s.safeTop} />
      <span className={s.safeBottom} />
      <div className={s.cols}><i /><i /><i /><i /></div>
      <span className={s.guideA} /><span className={s.guideB} />
    </div>
  )
}

/** Layer 3: type, chart and list. */
export function ContentLayer() {
  return (
    <div className={s.content}>
      <div className={s.topRow}><span>Spending</span><span>September</span></div>
      <p className={s.amount}>$2,846.20</p>
      <p className={s.delta}><span aria-hidden="true">{'\u2198'}</span> 12% less than August</p>
      <div className={s.chart}>
        {bars.map((h, i) => <span key={i} className={s.bar} data-hot={i === 5 ? '' : undefined} style={{ height: h }} />)}
      </div>
      <div className={s.days}>{days.map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className={s.recent}><span>Recent</span><span className={s.link}>See all</span></div>
      <ul className={s.rows}>
        <li><img src={v2Avatar('Sofia Ramirez')} alt="" /><span><b>Sofia Ramirez</b><i>Dinner split</i></span><em className={s.plus}>+$38.00</em></li>
        <li><img src={art.lamp} alt="" /><span><b>Tavola wine bar</b><i>Food and drink</i></span><em>{'\u2212'}$64.20</em></li>
      </ul>
    </div>
  )
}

/** Layer 4: the period switch and the tab bar. */
export function ControlsLayer() {
  return (
    <div className={s.controls}>
      <div className={s.segment}><span>Week</span><span data-on="">Month</span><span>Year</span></div>
      <div className={s.tabs}>
        <Home size={22} /><BarChart3 size={22} data-on="" /><Wallet size={22} /><User size={22} />
      </div>
    </div>
  )
}

/** Layer 5: a notification floating above everything. */
export function FloatingLayer() {
  return (
    <div className={s.floating}>
      <div className={s.toast}>
        <Check size={14} className={s.check} />
        <span className={s.toastTop}><b>Rent paid</b><i>now</i></span>
        <span className={s.toastBody}>$2,150.00 to Parkside Lofts</span>
      </div>
    </div>
  )
}

export const layerArt = [SurfaceLayer, GridLayer, ContentLayer, ControlsLayer, FloatingLayer]

/** The assembled spending screen the exploded view takes apart, shown flat. */
export function LayeredShowcaseArt() {
  return (
    <div className={s.flat} style={{ width: PHONE.width, height: PHONE.height }}>
      {layerArt.map((Layer, i) => <div key={i} className={s.flatLayer}><Layer /></div>)}
    </div>
  )
}
