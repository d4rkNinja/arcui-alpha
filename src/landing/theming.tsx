import { Moon, Sun, Monitor } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../components/actions/button/button'
import { Switch } from '../components/inputs/switch/switch'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { MetricCard } from '../components/data-display/metric-card/metric-card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/disclosure/tabs/tabs'
import { useTheme } from '../design-system/themes/theme-provider'
import { accent, iconSize, type AccentName, type Density } from '../design-system/tokens/tokens'
import { Reveal, WordReveal } from './reveal'
import s from './landing.module.css'

const accents = Object.keys(accent) as AccentName[]
const weeks = ['Nov 3', 'Nov 10', 'Nov 17', 'Nov 24', 'Dec 1', 'Dec 8', 'Dec 15', 'Dec 22']

export function Theming() {
  const theme = useTheme()
  const [tab, setTab] = useState('revenue')
  const [alerts, setAlerts] = useState(true)
  const dark = theme.resolved === 'dark'
  return (
    <section id="theming" className={s.section} aria-labelledby="theming-title">
      <header className={s.head}>
        <h2 id="theming-title" className={s.h2} tabIndex={-1}><WordReveal text="Change the theme and the whole page follows" /></h2>
        <Reveal as="p" className={s.sub} index={1}>These controls write to the same theme provider the docs use. Appearance, accent and density apply to every component on this page, and your choice is saved in this browser.</Reveal>
      </header>
      <div className={s.themeGrid}>
        <Reveal className={s.controls} index={1}>
          <fieldset className={s.field}>
            <legend>Appearance</legend>
            <SegmentedControl label="Appearance" value={theme.appearance} onValueChange={(v) => theme.set({ appearance: v as 'light' | 'dark' | 'system' })} options={[
              { value: 'light', label: 'Light', icon: <Sun size={iconSize.sm} aria-hidden /> },
              { value: 'dark', label: 'Dark', icon: <Moon size={iconSize.sm} aria-hidden /> },
              { value: 'system', label: 'System', icon: <Monitor size={iconSize.sm} aria-hidden /> },
            ]} overflow="scroll" />
          </fieldset>
          <fieldset className={s.field}>
            <legend>Accent</legend>
            <div className={s.swatches} role="group" aria-label="Accent">
              {accents.map((name) => (
                <button key={name} type="button" className={s.swatch} aria-pressed={theme.accent === name} aria-label={name} title={name} onClick={() => theme.set({ accent: name })}
                  style={{ '--swatch': accent[name][dark ? 'dark' : 'light'].control } as React.CSSProperties} />
              ))}
            </div>
            <p className={s.sample}>Selected: {theme.accent}</p>
          </fieldset>
          <fieldset className={s.field}>
            <legend>Density</legend>
            <SegmentedControl label="Density" value={theme.density} onValueChange={(v) => theme.set({ density: v as Density })} options={[
              { value: 'compact', label: 'Compact' }, { value: 'default', label: 'Default' }, { value: 'comfortable', label: 'Comfortable' },
            ]} overflow="scroll" />
          </fieldset>
          <Switch label="Reduce motion" description="Same as the operating system setting." checked={theme.reducedMotion} onCheckedChange={(v) => theme.set({ reducedMotion: v })} />
        </Reveal>
        <Reveal className={s.themePreview} index={2}>
          <Tabs value={tab} onValueChange={setTab}>
            <div className={s.previewHead}>
              <TabsList aria-label="Metric">
                <TabsTrigger value="revenue">Revenue</TabsTrigger>
                <TabsTrigger value="usage">Usage</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="revenue">
              <MetricCard label="Monthly revenue" value={48200} prefix="$" context="Last 8 weeks" change="+12% vs last month" trend={[31, 34, 33, 38, 41, 39, 44, 48]} trendLabels={weeks} goal={60000} />
            </TabsContent>
            <TabsContent value="usage">
              <MetricCard label="Active people" value={1840} context="Last 8 weeks" change="+6% vs last month" trend={[1520, 1610, 1580, 1690, 1730, 1810, 1790, 1840]} trendLabels={weeks} goal={2400} />
            </TabsContent>
          </Tabs>
          <div className={s.previewFoot}>
            <Button size="sm">Publish</Button>
            <Button size="sm" variant="secondary">Save draft</Button>
            <span className={s.grow}><Switch label="Alerts" checked={alerts} onCheckedChange={setAlerts} /></span>
          </div>
          <p className={s.sample}>Sample data.</p>
        </Reveal>
      </div>
    </section>
  )
}
