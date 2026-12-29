import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import {
  Aperture, ArrowUpRight, AudioLines, Box, Boxes, CalendarDays, Check, ChevronDown,
  CircleDashed, Cloud, Database, Diamond, FileText, Folder, Globe, History, Layers, Mail,
  MessageSquareText, Network, Pause, Play, Send, Triangle, Truck, Waypoints, Zap, type LucideIcon,
} from 'lucide-react'
import { Button } from '../../actions/button/button'
import { Select } from '../../inputs/select/select'
import { Switch } from '../../inputs/switch/switch'
import { Collapse, Meter, Swap } from '../../kit/kit'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { house, portraits, products } from './sidebar-art'
import type { SidebarVariant } from './sidebar-data'
import s from './sidebar.module.css'

type Entry = [string, string, LucideIcon | string, string, string?]
type PanelProps = { query: string; tab: string }
const match = (value: string, query: string) => value.toLowerCase().includes(query.trim().toLowerCase())
const choices = (labels: string[]) => labels.map(label => ({ value: label, label }))
const small = iconSize.sm
const medium = iconSize.md

function Group({ title, icon: Icon, children }: { title: string; icon?: LucideIcon; children: ReactNode }) {
  return <section className={s.group}>
    <h3>{title}{Icon && <Icon size={small} aria-hidden />}</h3>
    {children}
  </section>
}

/** A secondary row opens context in place without taking over the main navigation. */
function Details({ entries, query, title, icon }: { entries: Entry[]; query: string; title: string; icon?: LucideIcon }) {
  const [open, setOpen] = useState('')
  const visible = entries.filter(([name, count, , , subtitle]) => match([name, count, subtitle].join(' '), query))
  if (!visible.length) return null
  return <Group title={title} icon={icon}>
    <div className={s.list}>
      <GlideHighlight hover="button" selector="button:focus-visible" className={s.hover} />
      {visible.map(([name, count, Icon, detail, subtitle]) => <div key={name}>
        <Button type="button" variant="ghost" size="sm" className={s.row} aria-expanded={open === name} onClick={() => setOpen(open === name ? '' : name)}>
          {typeof Icon === 'string' ? <img src={Icon} alt="" className={s.photo} /> : <Icon size={medium} aria-hidden />}
          <span className={s.label}>{name}{subtitle && <small>{subtitle}</small>}</span>
          <small>{count}</small>
        </Button>
        <Collapse open={open === name}><p className={s.detail}>{detail}</p></Collapse>
      </div>)}
    </div>
  </Group>
}

export function Branches({ items }: { items: string[] }) {
  const [selected, select] = useState('')
  return (
      <div className={s.tree}>
        <GlideHighlight hover="button" selector="button:focus-visible" className={s.hover} />
        {items.map((text, index) => <Button type="button" className={s.row} variant="ghost" size="sm" key={text} aria-pressed={selected === text}
          onClick={() => select(text)}>
          <FileText size={small} /><span className={s.label}>{text}</span>
          {selected === text ? <Check size={small} /> : <small>{[16, 12, 10][index]}</small>}
        </Button>)}
      </div>
  )
}

function Tree({ label, items }: { label: string; items: string[] }) {
  const [open, setOpen] = useState(true)
  return <>
    <Button type="button" variant="ghost" size="sm" className={s.row} aria-expanded={open} onClick={() => setOpen(!open)}>
      <Folder size={medium} /><span className={s.label}>{label}</span><ChevronDown className={s.chevron} size={small} />
    </Button>
    <Collapse open={open}>
      <Branches items={items} />
    </Collapse>
  </>
}

function Research({ query }: PanelProps) {
  const [model, setModel] = useState('Claude')
  return <>
    {!query && <Group title="Open notebook"><Tree label="Climate policy" items={['Literature review', 'Source map', 'Research notes']} /></Group>}
    <Details title="Research history" icon={History} query={query} entries={[
      ['Carbon pricing in Europe', '12m', MessageSquareText, '12 sources · EU emissions trading and carbon taxes'],
      ['Grid storage costs', '3h', MessageSquareText, '18 sources · Storage costs per kilowatt-hour'],
      ['Heat pumps in rentals', '1d', MessageSquareText, '12 sources · Incentives for landlords'],
    ]} />
    <div className={s.bottom}>
      <div className={s.card}>
        <div className={s.line}><Select variant="inline" label="Research model" value={model} onValueChange={setModel} options={choices(['Claude', 'Gemini', 'Mistral'])} />
          <Switch label="Deep research" defaultChecked /></div>
        <div className={s.line}><span className={s.apps}><Globe /><FileText /><Cloud /></span><small>42 sources</small></div>
      </div>
    </div>
  </>
}

const voices = ['Sienna', 'Marcus', 'Finn']
const wave = [4, 9, 6, 2, 7, 10, 8, 5, 3, 2, 1, 4, 5, 3, 2, 5, 11, 9, 6, 7, 5, 2, 4, 3, 2, 5, 7, 9, 4, 2, 3, 6, 5, 4, 2, 1, 2, 4, 5, 7, 3, 2, 4, 3, 1, 4, 2, 1]
function Studio({ query }: PanelProps) {
  const [voice, setVoice] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(11)
  const [engine, setEngine] = useState('Studio')
  useEffect(() => {
    if (!playing || time >= 25) return
    const timer = window.setTimeout(() => {
      setTime(time + 1)
      if (time >= 24) setPlaying(false)
    }, 1000)
    return () => clearTimeout(timer)
  }, [playing, time])
  function play(index: number) {
    if (index !== voice || time === 25) setTime(0)
    setPlaying(index !== voice || !playing)
    setVoice(index)
  }
  return <>
    <Group title="Voice library" icon={AudioLines}>
      <div className={s.list}>
        <GlideHighlight selector="button:focus-visible" hover="button" className={s.hover} />
        {voices.map((name, i) => match(name, query) && <Button type="button" key={name} variant="ghost" size="sm" className={s.row}
          aria-pressed={i === voice} onClick={() => play(i)}>
          <img className={s.photo} src={portraits[[4, 1, 2][i]]} alt="" />
          <span className={s.label}>{name}<small>{['US · Conversational', 'UK · Narration', 'AU · Editorial'][i]}</small></span>
          {i === voice && playing ? <Pause size={small} /> : <Play size={small} />}
        </Button>)}
      </div>
    </Group>
    <Group title="Engines">
      {['Studio', 'Cloud'].map(name => <Button type="button" key={name} className={s.row} size="sm" variant="ghost" aria-pressed={engine === name} onClick={() => setEngine(name)}>
        {name === 'Studio' ? <AudioLines size={medium} /> : <Cloud size={medium} />}<span className={s.label}>{name}</span><small>{engine === name ? 'Default' : 'Standby'}</small>
      </Button>)}
    </Group>
    <div className={s.bottom}>
      <div className={s.card}>
        <div className={s.line}>
          <Button type="button" size="sm" iconOnly variant="primary" aria-label={playing ? 'Pause preview' : 'Play preview'} onClick={() => play(voice)}>
            {playing ? <Pause size={small} /> : <Play size={small} />}
          </Button>
          <span className={s.label}>Opening credits<small>{voices[voice]} · Simulated playback</small></span>
        </div>
        <div className={s.wave} aria-hidden>{wave.map((h, i) => <i key={i} data-filled={i / wave.length < time / 25} style={{ height: h * 8 + '%' }} />)}</div>
        <div className={s.line}><small>00:{String(time).padStart(2, '0')}</small><small>00:25</small></div>
      </div>
      <small>38k of 100k credits</small>
    </div>
  </>
}

const activity = [4, 5, 3, 4, 6, 7, 11, 16, 18, 20, 15, 10, 14, 17, 19, 21, 17, 16, 12, 10, 7, 5, 4, 3]
function Bars({ values, limit }: { values: number[]; limit: number }) {
  const reduced = useReducedMotion()
  return <div className={s.bars} aria-hidden>
    {values.map((value, i) => <motion.i key={i} data-filled={i < limit} initial={reduced ? false : { scaleY: .2 }}
      animate={{ scaleY: value / Math.max(...values) }} transition={reduced ? { duration: 0 } : transitions.chart} />)}
  </div>
}

function Automations({ query }: PanelProps) {
  const [enabled, setEnabled] = useState([true, true, false])
  const total = enabled.reduce((sum, on, i) => sum + (on ? [214, 86, 42][i] : 0), 0)
  return <>
    <Group title="Pinned workflows" icon={Waypoints}>
      {['Qualify inbound leads', 'Summarize tickets', 'Log paid invoices'].map((name, i) => match(name, query) && <div className={s.card} key={name}>
        <Switch label={name} labelPosition="start" checked={enabled[i]} onCheckedChange={on => setEnabled(enabled.map((v, j) => j === i ? on : v))} />
        <div className={s.line}>
          <span className={s.apps}><Database /><Zap />{i === 1 ? <MessageSquareText /> : <Send />}</span>
          <small>{enabled[i] ? [214, 86, 42][i] + ' runs' : 'Paused'}</small>
        </div>
      </div>)}
    </Group>
    <div className={s.bottom}>
      <div className={s.line}><span>Last 24 hours</span><small>{total ? 'Healthy' : 'Paused'}</small></div>
      <Bars values={activity} limit={total ? activity.length : 0} />
      <div className={s.line}><small>00</small><small>06</small><small>12</small><small>18</small><small>23</small></div>
      <div className={s.line}><span><Swap id={total}>{total}</Swap> runs</span><small>Active workflows</small></div>
    </div>
  </>
}

function Hiring({ query, tab }: PanelProps) {
  const roles = ['Product designer', 'Frontend engineer', 'Design lead']
  const [role, setRole] = useState(roles[0])
  const counts = [[18, 9, 5, 2], [31, 14, 6, 1], [23, 8, 5, 2]][roles.indexOf(role)]
  return <>
    <div className={s.card}>
      <Select variant="inline" label="Role" value={role} onValueChange={setRole} options={choices(roles)} />
      <div className={s.funnel} aria-hidden>{counts.map((count, i) => <i key={i} style={{ flex: count }} />)}</div>
      {['Applied', 'Screening', 'Interview', 'Offer'].map((stage, i) => <div className={s.line} key={stage}>
        <span className={s.dot} /><span className={s.label}>{stage}</span><Swap id={counts[i]}>{counts[i]}</Swap>
      </div>)}
    </div>
    <Details title={tab === 'People' ? 'Interview panel' : 'Today'} icon={CalendarDays} query={query} entries={[
      ['Ari Mills', '10:00', portraits[0], '30 minutes · Design team', 'Portfolio review'],
      ['Iris Martin', '13:30', portraits[2], '45 minutes · Product team', 'Design exercise'],
      ['Jon Wells', '16:00', portraits[1], '30 minutes · Team lead', 'Team interview'],
    ]} />
    <div className={s.bottom}><div className={s.line}>Scorecards due<small>3</small></div></div>
  </>
}

function Evaluation({ query }: PanelProps) {
  const [models, setModels] = useState(['Claude', 'Gemini', 'Mistral'])
  const [compare, setCompare] = useState(false)
  return <>
    <Group title="Model pool" icon={Network}>
      {['Claude', 'Gemini', 'Mistral', 'DeepSeek'].map((name, index) => <div className={s.model} key={name}><span aria-hidden>{['?', '?', '?', '?'][index]}</span><Switch labelPosition="start"
        label={name}
        checked={models.includes(name)} onCheckedChange={active => {
          setCompare(false)
          setModels(active ? [...models, name] : models.filter(m => m !== name))
        }} /></div>)}
    </Group>
    <Details title="Recent runs" query={query} entries={[
      ['Citation accuracy', '64%', CircleDashed, '32 of 50 cases scored', 'Run 084 · Running'],
      ['Tool selection', '96/100', Check, '4 tool selection errors', 'Run 083 · 2h ago'],
      ['Retrieval quality', '88/100', Database, '12 missed passages', 'Run 082 · Yesterday'],
    ]} />
    <div className={s.bottom}>
      <Collapse open={compare}><div className={s.card}>
        <span>Sample scores</span>
        {models.map(name => <div key={name} className={s.line}>{name}<small>{({ Claude: 94, Gemini: 91, Mistral: 87, DeepSeek: 89 } as Record<string, number>)[name]}/100</small></div>)}
      </div></Collapse>
      <div className={s.card}>
        <div className={s.line}>Monthly spend<small>42%</small></div>
        <Meter value={42} label="Monthly spend" />
        <small>$84.00 of $200</small>
      </div>
      <Button type="button" size="sm" disabled={models.length < 2} aria-expanded={compare} onClick={() => setCompare(!compare)}>
        <Layers size={small} />{compare ? 'Close comparison' : models.length < 2 ? 'Select two models' : 'Compare models'}
      </Button>
    </div>
  </>
}

function Sales({ query, tab }: PanelProps) {
  const [amount, goal] = tab === 'Team' ? [658, 900] : tab === 'Forecast' ? [222, 250] : [186, 250]
  const percent = amount / goal * 100
  return <>
    <div className={s.card}>
      <div className={s.line}>Q2 target<small>On track</small></div>
      <div className={s.line}><strong><Swap id={amount}>${amount}k</Swap></strong><span className={s.label}>of ${goal}k</span><small>{percent.toFixed(1)}%</small></div>
      <Bars values={[...activity, ...activity].map(v => 16 + v / 2)} limit={Math.round(48 * percent / 100)} />
    </div>
    <Details title="Closing this week" query={query} entries={[
      ['Vercel', '$24,000', Triangle, 'Today · Review the annual agreement', 'Contract review'],
      ['Linear', '$18,500', Aperture, 'Thursday · Follow up on the proposal', 'Proposal sent'],
      ['Intercom', '$9,200', MessageSquareText, 'Friday · Discuss renewal terms', 'Negotiation'],
    ]} />
    <Details title="Connected" query={query} entries={[
      ['HubSpot', '2m ago', Waypoints, 'Sample sync · 26 deals'],
      ['Gmail', '5m ago', Mail, 'Sample sync · 5 messages'],
    ]} />
  </>
}

function Commerce({ query }: PanelProps) {
  const [packed, setPacked] = useState(12)
  return <>
    <Details title="Sales channels" query={query} entries={[
      ['Main store', '38', Box, '30 paid · 8 awaiting payment'],
      ['Studio shop', '17', Diamond, '14 paid · 3 awaiting payment'],
      ['Outlet', '9', Boxes, '9 paid'],
    ]} />
    <Details title="Low stock" query={query} entries={[
      ['Runner 01', '2 left', products[0], 'Reorder at 5 units', 'RD-42 · Red'],
      ['Field watch', '4 left', products[1], 'Reorder at 6 units', 'FW-08 · Silver'],
      ['Studio headphones', '3 left', products[2], 'Reorder at 4 units', 'ST-03 · Black'],
    ]} />
    <div className={s.bottom}>
      <div className={s.card}>
        <div className={s.line}><Truck size={iconSize.lg} /><span className={s.label}>DHL pickup<small>Today, 16:30</small></span>
          <Button type="button" size="sm" variant="secondary" onClick={() => setPacked(packed === 18 ? 12 : packed + 1)}>{packed === 18 ? 'Reset' : 'Pack'}</Button>
        </div>
        <Meter label="Packages ready" max={18} value={packed} />
        <small><Swap id={packed}>{packed}</Swap> of 18 packed</small>
      </div>
    </div>
  </>
}

export function ProjectCover() {
  return <div className={s.cover}>
    <img src={house} alt="Modern timber and concrete house at dusk" />
    <div className={s.line}>
      <span className={s.label}>Ashford House<small>A204 · Construction</small></span>
      <span className={s.faces}>{portraits.slice(0, 3).map(photo => <img key={photo} alt="" src={photo} />)}</span>
    </div>
  </div>
}

function Architecture({ query }: PanelProps) {
  const [expanded, setExpanded] = useState(false)
  return <>
    <Details title="Linked files" query={query} entries={[
      ['Site model.skp', 'v12', Box, 'Site and landscape model · 12 MB'],
      ['Ground floor.dwg', 'v06', Layers, 'Plan A101 · 2.4 MB'],
      ['Materials', '24', Boxes, 'Exterior finishes · 24 samples'],
    ]} />
    <div className={s.bottom}>
      <div className={s.card}>
        <Button type="button" className={s.row} variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <svg viewBox="0 0 64 44" className={s.plan} fill="none" stroke="currentColor" aria-hidden>
            <path d="M2 2H62V42H2ZM22 2V13M22 18V24H2M22 42V32M22 27V24H32M37 24H43V2M43 24H62M43 42V34M43 30V24M50 8H61M50 11H61M50 14H61M50 17H61" />
          </svg>
          <span className={s.label}>Ground floor<small>A101 · Revision 06</small></span><ArrowUpRight size={small} />
        </Button>
        <div className={s.line}><small>In review</small><small>2 comments</small></div>
        <Collapse open={expanded}><p className={s.detail}>Check the entry clearance and confirm the stair dimensions.</p></Collapse>
      </div>
    </div>
  </>
}

export const panels: Record<SidebarVariant, React.ComponentType<PanelProps>> = {
  research: Research, voice: Studio, automation: Automations, hiring: Hiring,
  evaluation: Evaluation, sales: Sales, commerce: Commerce, architecture: Architecture,
}
