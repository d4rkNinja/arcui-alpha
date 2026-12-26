'use client'
import { ChartLine, Filter, Table2 } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { MetricExplorer } from '../blocks/analytics/metric-explorer'
import { TrafficReplay } from '../blocks/analytics/traffic-replay'
import { JourneyFlow } from '../blocks/analytics/journey-flow'
import { CohortRetention } from '../blocks/analytics/cohort-retention'
import { PivotBuilder } from '../blocks/analytics/pivot-builder'

export function AnalyticsPlatform({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Signal', accent: 'orange', ...brand }} pages={[
    { id: 'overview', label: 'Overview', icon: <ChartLine size={16} />, content: <><MetricExplorer /><TrafficReplay /></> },
    { id: 'behaviour', label: 'Behaviour', icon: <Filter size={16} />, content: <><JourneyFlow /><CohortRetention /></> },
    { id: 'explore', label: 'Explore', icon: <Table2 size={16} />, content: <PivotBuilder /> },
  ]} />
}
