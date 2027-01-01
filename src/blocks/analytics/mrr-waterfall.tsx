'use client'
import { useState } from 'react'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { WaterfallChart, type BridgeItem } from '../../components/charts/waterfall-chart/waterfall-chart'
import s from './mrr-waterfall.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

export type MrrPeriod = 'jul' | 'aug' | 'sep' | 'q3'
/** Show the bridge in dollars or as a share of the opening value. */
export type MrrUnit = 'usd' | 'pct'

type Move = 'new' | 'expansion' | 'reactivation' | 'contraction' | 'churn'
const MOVES: Move[] = ['new', 'expansion', 'reactivation', 'contraction', 'churn']
const LABELS: Record<Move, string> = { new: 'New', expansion: 'Upgrades', reactivation: 'Returned', contraction: 'Downgrade', churn: 'Churn' }

export interface MrrAccount {
  name: string
  /** What changed, such as "Added 20 seats". */
  note: string
  /** Signed change in monthly revenue, in dollars. */
  value: number
}

export interface MrrMonth {
  key: 'jul' | 'aug' | 'sep'
  label: string
  /** Paying accounts at the start of the month. */
  accounts: number
  /** Accounts lost during the month. */
  lost: number
  /** Signed change per movement, in dollars. */
  moves: Record<Move, number>
  /** The largest accounts behind each movement. The rest of the movement is grouped under one line. */
  detail: Record<Move, MrrAccount[]>
}

export interface MrrWaterfallProps {
  /** Period shown first. */
  defaultPeriod?: MrrPeriod
  /** Whether amounts read in dollars or as a share of the opening value. */
  defaultUnit?: MrrUnit
  /** Column whose accounts are listed first. */
  defaultMove?: Move | 'start' | 'end'
  /** Called when a column is selected. */
  onSelect?: (move: Move | 'start' | 'end') => void
  /** Monthly recurring revenue at the start of the first month. */
  opening?: number
  /** Months in order. The quarter view is their sum. The default is labelled sample data. */
  months?: MrrMonth[]
  /** Hold the chart shape while figures are fetched. */
  loading?: boolean
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

const account = (name: string, note: string, value: number): MrrAccount => ({ name, note, value })

const SAMPLE: MrrMonth[] = [
  {
    key: 'jul', label: 'Jul', accounts: 212, lost: 6,
    moves: { new: 13800, expansion: 7200, reactivation: 2100, contraction: -4300, churn: -6900 },
    detail: {
      new: [account('Corvid Analytics', 'Business, 48 seats', 3840), account('Tallis Health', 'Business, 30 seats', 2400), account('Fernway Logistics', 'Team, 22 seats', 1320)],
      expansion: [account('Orbit Studio', 'Added 20 seats', 1600), account('Halden Freight', 'Moved to Business', 1180)],
      reactivation: [account('Marlow Press', 'Resubscribed, 14 seats', 840)],
      contraction: [account('Pinecrest Schools', 'Removed 18 seats', -1440), account('Vantry Labs', 'Moved to Team', -760)],
      churn: [account('Kestrel Retail', 'Contract ended', -2880), account('Sable & Co', 'Card expired', -960)],
    },
  },
  {
    key: 'aug', label: 'Aug', accounts: 224, lost: 5,
    moves: { new: 15600, expansion: 8900, reactivation: 1400, contraction: -3600, churn: -5800 },
    detail: {
      new: [account('Juniper Robotics', 'Enterprise, 80 seats', 6400), account('Bramble Legal', 'Business, 25 seats', 2000), account('Northgate Clinics', 'Team, 31 seats', 1860)],
      expansion: [account('Corvid Analytics', 'Added 32 seats', 2560), account('Atlas Housing', 'Added audit logs', 900)],
      reactivation: [account('Cobalt Kitchens', 'Resubscribed, 9 seats', 540)],
      contraction: [account('Meridian Media', 'Removed 15 seats', -1200), account('Lumen Energy', 'Moved to annual discount', -640)],
      churn: [account('Harbour Arts', 'Contract ended', -2100), account('Quillon', 'Company closed', -1350)],
    },
  },
  {
    key: 'sep', label: 'Sep', accounts: 238, lost: 8,
    moves: { new: 16400, expansion: 9800, reactivation: 3100, contraction: -5200, churn: -8600 },
    detail: {
      new: [account('Halcyon Banking', 'Enterprise, 90 seats', 7200), account('Rowan Foods', 'Business, 36 seats', 2880), account('Piper Aviation', 'Team, 18 seats', 1080)],
      expansion: [account('Juniper Robotics', 'Added 40 seats', 3200), account('Tallis Health', 'Added SSO', 1100), account('Orbit Studio', 'Added 12 seats', 960)],
      reactivation: [account('Sable & Co', 'Resubscribed, 12 seats', 960), account('Ironbark Works', 'Resubscribed, 20 seats', 1600)],
      contraction: [account('Fernway Logistics', 'Removed 14 seats', -840), account('Atlas Housing', 'Moved to Team', -1900)],
      churn: [account('Bluefin Travel', 'Moved to a competitor', -3400), account('Vantry Labs', 'Contract ended', -1520)],
    },
  },
]

const PERIODS: { value: MrrPeriod; label: string }[] = [
  { value: 'jul', label: 'Jul' },
  { value: 'aug', label: 'Aug' },
  { value: 'sep', label: 'Sep' },
  { value: 'q3', label: 'Quarter' },
]

const net = (m: MrrMonth) => MOVES.reduce((n, k) => n + m.moves[k], 0)

function read(months: MrrMonth[], opening: number, period: MrrPeriod) {
  const at = months.findIndex((m) => m.key === period)
  const span = period === 'q3' || at < 0 ? months : [months[at]]
  const start = opening + (span.length === 1 ? months.slice(0, Math.max(0, at)).reduce((n, m) => n + net(m), 0) : 0)
  const moves = Object.fromEntries(MOVES.map((k) => [k, span.reduce((n, m) => n + m.moves[k], 0)])) as Record<Move, number>
  const accounts = span[0].accounts
  const lost = span.reduce((n, m) => n + m.lost, 0)
  const gained = moves.new + moves.expansion + moves.reactivation
  const given = -(moves.contraction + moves.churn)
  return {
    span, start, moves,
    end: start + span.reduce((n, m) => n + net(m), 0),
    retention: ((start + moves.expansion + moves.reactivation + moves.contraction + moves.churn) / start) * 100,
    quickRatio: given ? gained / given : 0,
    logoChurn: (lost / accounts) * 100,
    lost, accounts,
  }
}

/** The five largest accounts of a movement, then one line for the rest so the list adds up to the bar. */
function behind(span: MrrMonth[], move: Move, total: number): BridgeItem[] {
  const merged = new Map<string, MrrAccount>()
  for (const month of span) for (const item of month.detail[move]) {
    const prior = merged.get(item.name)
    merged.set(item.name, prior ? { ...item, value: prior.value + item.value } : item)
  }
  const top = [...merged.values()].sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 5)
  const rest = total - top.reduce((n, i) => n + i.value, 0)
  return Math.abs(rest) > 0.5 ? [...top, { name: 'All other accounts', value: rest }] : top
}

const dollars = (v: number) => (v ? `$${(v / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}k` : '$0')

/** An MRR bridge from the opening to the closing value of a month or quarter. Floating bars morph between periods, and pressing one lists the accounts behind it. */
export function MrrWaterfall({ status = 'ready', onRetry, defaultPeriod = 'q3', defaultUnit = 'usd', defaultMove = 'new', onSelect, opening = 61300, months: input = SAMPLE, loading = false }: MrrWaterfallProps) {
  const blank = input.length === 0
  const months = blank ? SAMPLE : input
  const [period, setPeriod] = useState<MrrPeriod>(defaultPeriod)
  const d = read(months, opening, period)


  const share = defaultUnit === 'pct'
  const scale = (v: number) => (share ? (v / d.start) * 100 : v)
  const format = share ? (v: number) => `${v.toFixed(1)}%` : dollars
  const bridge = {
    start: scale(d.start),
    steps: MOVES.map((move) => ({
      label: LABELS[move],
      delta: scale(d.moves[move]),
      items: behind(d.span, move, d.moves[move]).map((i) => ({ ...i, value: scale(i.value) })),
    })),
  }
  const range = period === 'q3' ? `${months[0].label} to ${months[months.length - 1].label} 2026` : `${d.span[0].label} 2026`

  return (
    <section className={s.root} aria-label="Revenue movement">
      <header className={s.head}>
        <div className={s.titles}>
          <h3 className={s.title}>Revenue movement</h3>
          <p className={s.sub}>Monthly recurring revenue{blank ? '' : `, ${range}`}. Sample data.</p>
        </div>
        <SegmentedControl label="Period" value={period} onValueChange={(v) => setPeriod(v as MrrPeriod)} options={PERIODS.filter((p) => p.value === 'q3' || months.some((m) => m.key === p.value))} />
      </header>

      <BlockState status={loading ? 'loading' : status} onRetry={onRetry} blank={blank} subject="revenue movement" className={s.data} emptyTitle="No months closed yet" emptyDescription="The bridge appears after the first full month of revenue.">
      <dl className={s.kpis}>
        <div className={`${s.kpi} ${s.lead}`}>
          <dt>Closing MRR</dt>
          <dd className={s.figure}><InlineCounter value={Math.round(d.end)} prefix="$" /></dd>
          <dd className={s.note} data-change={d.end >= d.start ? 'up' : 'down'}>{d.end >= d.start ? '+' : '\u2212'}{Math.abs((d.end / d.start - 1) * 100).toFixed(1)}% since {d.span[0].label} 1</dd>
        </div>
        <div className={s.kpi}>
          <dt>Net revenue retention</dt>
          <dd className={s.figure}><InlineCounter value={Number(d.retention.toFixed(1))} decimals={1} suffix="%" /></dd>
          <dd className={s.note}>Kept from existing customers</dd>
        </div>
        <div className={s.kpi}>
          <dt>Quick ratio</dt>
          <dd className={s.figure}><InlineCounter value={Number(d.quickRatio.toFixed(2))} decimals={2} /></dd>
          <dd className={s.note}>Gained for each dollar lost</dd>
        </div>
        <div className={s.kpi}>
          <dt>Logo churn</dt>
          <dd className={s.figure}><InlineCounter value={Number(d.logoChurn.toFixed(1))} decimals={1} suffix="%" /></dd>
          <dd className={s.note}>{d.lost} of {d.accounts} accounts left</dd>
        </div>
      </dl>

      <div>
        <WaterfallChart
          className={s.chart}
          title="MRR bridge"
          detail={share ? 'Each step as a share of the opening value' : 'From opening to closing value'}
          periods={{ period: bridge }}
          formatValue={format}
          height={300}
          loading={loading}
          defaultSelected={defaultMove === 'start' ? 'Start' : defaultMove === 'end' ? 'End' : LABELS[defaultMove]}
          onSelect={(label) => {
            const move = MOVES.find((m) => LABELS[m] === label)
            onSelect?.(move ?? (label === 'Start' ? 'start' : 'end'))
          }}
        />
      </div>
      </BlockState>
    </section>
  )
}
