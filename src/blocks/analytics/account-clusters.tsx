'use client'
import { motion } from 'motion/react'
import { Minus, Plus, Scan, X } from 'lucide-react'
import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { InlineCounter } from '../../components/kit/kit'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { GROUPS, HEALTH, groupAccounts, industryName, makeAccounts, money, planName, regionName, type Account, type GroupKey } from './account-clusters-data'
import { AccountMap, type MapHandle } from './account-clusters-map'
import styles from './account-clusters.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

const BY: Record<GroupKey, string> = { all: 'health', plan: 'plan', region: 'region', health: 'health', industry: 'industry' }
const tone = (health: number) => ({ '--tone': `var(${HEALTH[health].token})` }) as CSSProperties
const count0 = (n: number) => n.toLocaleString('en-US')

function Money({ value }: { value: number }) {
  const m = money(value)
  return <InlineCounter prefix="$" value={m.value} decimals={m.decimals} suffix={m.suffix} />
}

function tally(accounts: Account[], ids: number[], shown: boolean[]) {
  const mrr = [0, 0, 0, 0]
  const n = [0, 0, 0, 0]
  for (const id of ids) {
    const a = accounts[id]
    if (!shown[a.health]) continue
    mrr[a.health] += a.mrr
    n[a.health] += 1
  }
  return { mrr, n, total: mrr.reduce((s, v) => s + v, 0), accounts: n.reduce((s, v) => s + v, 0) }
}

export interface AccountClustersProps {
  /** Number of sample accounts on the map. */
  count?: number
  /** Grouping shown first: all (one cluster), plan, region, health or industry. */
  defaultGroup?: GroupKey
  /** Class on the root. */
  className?: string
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

/** Every account as a dot, sized by monthly revenue and coloured by health. Regroup the map by plan, region, health or industry, filter by health, fly into a cluster and open a single account. Sample data. */
export function AccountClusters({ status = 'ready', onRetry, count = 1860, defaultGroup = 'all', className }: AccountClustersProps) {
  const reduced = useReducedMotion()
  const titleId = useId()
  const helpId = useId()
  const map = useRef<MapHandle>(null)
  const rows = useRef<HTMLUListElement>(null)
  const accounts = useMemo(() => makeAccounts(count), [count])
  const [group, setGroup] = useState<GroupKey>(defaultGroup)
  const [shown, setShown] = useState([true, true, true, true])
  const [focus, setFocus] = useState<number | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [measure, setMeasure] = useState<'mrr' | 'accounts'>('mrr')

  const clusters = useMemo(() => groupAccounts(accounts, group), [accounts, group])
  const everyId = useMemo(() => accounts.map((a) => a.id), [accounts])
  const byHealth = group === 'all' || group === 'health'
  const scopeIds = focus === null || !clusters[focus] ? everyId : clusters[focus].ids
  const scope = tally(accounts, scopeIds, shown)
  const scopeName = focus === null || !clusters[focus] ? 'All accounts' : clusters[focus].name
  const account = selected === null ? null : accounts[selected]

  const breakdown = byHealth
    ? HEALTH.map((h, i) => {
        const t = tally(accounts, everyId, shown.map((_, j) => j === i))
        return { key: h.id, name: h.label, index: i, total: t.total, accounts: t.accounts, parts: t.mrr, counts: t.n }
      })
    : clusters.map((c, i) => {
        const t = tally(accounts, c.ids, shown)
        return { key: c.key, name: c.name, index: i, total: t.total, accounts: t.accounts, parts: t.mrr, counts: t.n }
      })
  const value = (r: (typeof breakdown)[number]) => (measure === 'mrr' ? r.total : r.accounts)
  const ranked = [...breakdown].sort((a, b) => value(b) - value(a))
  const largest = Math.max(1, ...breakdown.map(value))

  const changeGroup = (next: string) => {
    setGroup(next as GroupKey)
    setFocus(null)
    setSelected(null)
  }
  const focusCluster = (index: number | null) => {
    setFocus(index)
    setSelected(null)
  }
  const toggle = (i: number) => {
    const next = shown.map((on, j) => (j === i ? !on : on))
    setShown(next.some(Boolean) ? next : [true, true, true, true])
    if (selected !== null && !next[accounts[selected].health]) setSelected(null)
  }
  const isolated = (i: number) => shown.every((on, j) => on === (j === i))
  const isolate = (i: number) => {
    setShown(isolated(i) ? [true, true, true, true] : shown.map((_, j) => j === i))
    setSelected(null)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget && event.key !== 'Escape') return
    const many = clusters.length > 1
    if (event.key === 'Escape') {
      if (selected !== null) setSelected(null)
      else if (focus !== null) setFocus(null)
      else map.current?.reset()
    } else if (event.key === '+' || event.key === '=') map.current?.zoom(1.5)
    else if (event.key === '-') map.current?.zoom(1 / 1.5)
    else if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && many) {
      const step = event.key === 'ArrowRight' ? 1 : -1
      focusCluster(focus === null ? (step > 0 ? 0 : clusters.length - 1) : (focus + step + clusters.length) % clusters.length)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const ids = (focus === null ? [...everyId].sort((a, b) => accounts[b].mrr - accounts[a].mrr) : clusters[focus].ids).filter((id) => shown[accounts[id].health])
      const at = selected === null ? -1 : ids.indexOf(selected)
      const next = Math.min(ids.length - 1, Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)))
      setSelected(ids[next] ?? null)
    } else return
    event.preventDefault()
  }

  const move = reduced ? transitions.instant : transitions.layout

  return (
    <section className={cx(styles.root, className)} data-house="" aria-labelledby={titleId}>
      <header className={styles.head}>
        <div className={styles.intro}>
          <h3 id={titleId} className={styles.title}>Account clusters</h3>
          <p className={styles.description}>{count0(count)} sample accounts, sized by monthly revenue and coloured by health.</p>
        </div>
        <SegmentedControl label="Group accounts by" value={group} onValueChange={changeGroup} options={GROUPS} />
      </header>

      <BlockState status={status} blank={count < 1} onRetry={onRetry} subject="accounts" emptyTitle="No accounts yet" emptyDescription="Accounts appear here once they are billed.">
        <div className={styles.layout}>
          <div className={styles.main}>
            <div className={styles.legend} role="group" aria-label="Show health states">
              {HEALTH.map((h, i) => (
                // reuse-ok: legend keys that filter the map, styled as keys rather than buttons.
                <button key={h.id} type="button" className={styles.key} style={tone(i)} aria-pressed={shown[i]} onClick={() => toggle(i)}>
                  <span className={styles.swatch} aria-hidden="true" />
                  {h.label}
                </button>
              ))}
            </div>
            <div className={styles.frame}>
              <AccountMap
                ref={map}
                accounts={accounts}
                clusters={clusters}
                shown={shown}
                focus={focus}
                selected={selected}
                label={`Map of ${count0(count)} accounts grouped by ${group === 'all' ? 'nothing, one cluster' : BY[group]}`}
                describedBy={helpId}
                onFocusCluster={focusCluster}
                onSelect={setSelected}
                onKeyDown={onKeyDown}
              />
              {focus !== null && (
                <motion.div className={styles.back} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }}>
                  <Button variant="secondary" size="sm" onClick={() => focusCluster(null)}>
                    <X size={iconSize.sm} aria-hidden="true" />
                    Show all
                  </Button>
                </motion.div>
              )}
              <div className={styles.zoom} role="group" aria-label="Map zoom">
                <Button variant="ghost" size="sm" iconOnly aria-label="Zoom out" onClick={() => map.current?.zoom(1 / 1.6)}><Minus size={iconSize.md} aria-hidden="true" /></Button>
                <Button variant="ghost" size="sm" iconOnly aria-label="Zoom in" onClick={() => map.current?.zoom(1.6)}><Plus size={iconSize.md} aria-hidden="true" /></Button>
                <Button variant="ghost" size="sm" iconOnly aria-label="Fit to view" onClick={() => { focusCluster(null); map.current?.reset() }}><Scan size={iconSize.md} aria-hidden="true" /></Button>
              </div>
            </div>
            <p id={helpId} className={styles.srOnly}>
              Left and right arrows move between clusters, up and down step through accounts by revenue, plus and minus zoom, Escape goes back. Drag to pan.
            </p>
          </div>

          <aside className={styles.panel} aria-label="Selection summary">
            {account ? (
              <motion.div key="account" className={styles.summary} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={move}>
                <div className={styles.accountHead}>
                  <div className={styles.intro}>
                    <h4 className={styles.scope}>{account.name}</h4>
                    <p className={styles.description}>{planName(account)} plan, {regionName(account)}</p>
                  </div>
                  <Button variant="ghost" size="sm" iconOnly aria-label="Close account" onClick={() => setSelected(null)}><X size={iconSize.md} aria-hidden="true" /></Button>
                </div>
                <div>
                  <span className={styles.caption}>Monthly recurring revenue</span>
                  <span className={styles.big}><Money value={account.mrr} /></span>
                </div>
                <dl className={styles.stats}>
                  <div><dt>Health</dt><dd className={styles.state} style={tone(account.health)}><span className={styles.swatch} aria-hidden="true" />{HEALTH[account.health].label}</dd></div>
                  <div><dt>Seats</dt><dd><InlineCounter value={account.seats} /></dd></div>
                  <div><dt>Industry</dt><dd>{industryName(account)}</dd></div>
                </dl>
              </motion.div>
            ) : (
              <div className={styles.summary}>
                <h4 className={styles.scope}>{scopeName}</h4>
                <div>
                  <span className={styles.caption}>Monthly recurring revenue</span>
                  <span className={styles.big}><Money value={scope.total} /></span>
                </div>
                <dl className={styles.stats}>
                  <div><dt>Accounts</dt><dd><InlineCounter value={scope.accounts} /></dd></div>
                  <div><dt>Expanding</dt><dd><Money value={scope.mrr[0]} /></dd></div>
                  <div><dt>At risk</dt><dd><Money value={scope.mrr[3]} /></dd></div>
                </dl>
              </div>
            )}

            <div className={styles.breakdownHead}>
              <h4 className={styles.scope}>By {BY[group]}</h4>
              <SegmentedControl label="Compare by" value={measure} onValueChange={(v) => setMeasure(v as 'mrr' | 'accounts')} options={[{ value: 'mrr', label: 'MRR' }, { value: 'accounts', label: 'Accounts' }]} />
            </div>
            <ul ref={rows} className={styles.rows}>
              <GlideHighlight hover="li" className={styles.glide} />
              {ranked.map((r) => {
                const on = byHealth ? isolated(r.index) : focus === r.index
                const risk = r.accounts ? Math.round((r.counts[3] / r.accounts) * 100) : 0
                return (
                  <motion.li key={r.key} layout={reduced ? false : 'position'} transition={move}>
                    {/* reuse-ok: a full width data row that toggles the map; Button cannot lay out a value and a bar. */}
                    <button type="button" className={styles.row} aria-pressed={on} onClick={() => (byHealth ? isolate(r.index) : focusCluster(focus === r.index ? null : r.index))}>
                      <span className={styles.rowName}>{r.name}</span>
                      <span className={styles.rowValue}>{measure === 'mrr' ? <Money value={r.total} /> : <InlineCounter value={r.accounts} />}</span>
                      <span className={styles.bar} aria-hidden="true">
                        {HEALTH.map((h, i) => {
                          const part = measure === 'mrr' ? r.parts[i] : r.counts[i]
                          return <motion.span key={h.id} style={tone(i)} initial={false} animate={{ width: `${(part / largest) * 100}%` }} transition={move} />
                        })}
                      </span>
                      <span className={styles.rowMeta}>
                        {byHealth ? `${count0(r.accounts)} accounts` : `${count0(r.accounts)} accounts, ${risk}% at risk`}
                      </span>
                    </button>
                  </motion.li>
                )
              })}
            </ul>
          </aside>
        </div>
      </BlockState>
      <span className={styles.srOnly} role="status">
        {account
          ? `${account.name}, ${money(account.mrr).value.toFixed(money(account.mrr).decimals)}${money(account.mrr).suffix} dollars a month, ${HEALTH[account.health].label}`
          : `${scopeName}: ${count0(scope.accounts)} accounts`}
      </span>
    </section>
  )
}
