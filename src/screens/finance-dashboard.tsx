'use client'
import { Landmark, PiggyBank, Scale } from 'lucide-react'
import { Screen, nav } from './screen-kit'
import { StatRow } from '../blocks/dashboards/stat-row'
import { MrrWaterfall } from '../blocks/analytics/mrr-waterfall'
import { BudgetVariance } from '../blocks/billing/budget-variance'
import { UsageForecast } from '../blocks/billing/usage-forecast'
import { SpendAlert } from '../blocks/billing/spend-alert'
import { ConnectedScatter } from '../blocks/analytics/connected-scatter'

/** Revenue bridge, budgets, forecasting and unit economics. */
export function FinanceDashboard() {
  return <Screen brand="Finance" items={[
    nav('revenue', 'Revenue', <Landmark size={16} />, <><StatRow stats={[{ label: 'MRR', value: 143000, prefix: '$', change: 8 }, { label: 'Net retention', value: 108, suffix: '%', change: 2 }]} /><MrrWaterfall /></>),
    nav('budget', 'Budgets', <Scale size={16} />, <><BudgetVariance /><SpendAlert /></>),
    nav('forecast', 'Forecast', <PiggyBank size={16} />, <><UsageForecast /><ConnectedScatter /></>),
  ]} />
}
