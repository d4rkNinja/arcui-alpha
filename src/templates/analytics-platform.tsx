'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { ChartLine, Filter, Table2 } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { MetricExplorer } from '../blocks/analytics/metric-explorer'
import { TrafficReplay } from '../blocks/analytics/traffic-replay'
import { JourneyFlow } from '../blocks/analytics/journey-flow'
import { CohortRetention } from '../blocks/analytics/cohort-retention'
import { PivotBuilder } from '../blocks/analytics/pivot-builder'

export function AnalyticsPlatform({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Signal', accent: 'orange', ...brand }} pages={[
    { id: 'overview', label: 'Overview', description: 'Headline measures and how traffic moved.', icon: <ChartLine size={iconSize.md} />, content: <><MetricExplorer /><TrafficReplay /></> },
    { id: 'behaviour', label: 'Behaviour', description: 'Where people go and whether they come back.', icon: <Filter size={iconSize.md} />, content: <><JourneyFlow /><CohortRetention /></> },
    { id: 'explore', label: 'Explore', description: 'Group and total the raw rows yourself.', icon: <Table2 size={iconSize.md} />, content: <PivotBuilder /> },
  ]} />
}
