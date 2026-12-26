'use client'
import { Bell, ChartLine, House, Users } from 'lucide-react'
import { AppShell, type NavItem } from './app-shell'
import { StatRow } from '../dashboards/stat-row'
import { RecordTable } from '../../components/data-display/record-table/record-table'
import { CartesianChart } from '../../components/charts/core/cartesian'
import { months, sampleSeries } from '../../components/charts/core/sample'

const items: NavItem[] = [
  { id: 'home', label: 'Home', icon: <House size={16} />, content: <StatRow /> },
  { id: 'reports', label: 'Reports', icon: <ChartLine size={16} />, content: <CartesianChart title="Reports" labels={months} series={sampleSeries} /> },
  { id: 'people', label: 'People', icon: <Users size={16} />, content: <RecordTable label="People" /> },
  { id: 'alerts', label: 'Alerts', icon: <Bell size={16} />, content: <p>You are all caught up.</p> },
]

/** An app frame whose sidebar folds into an icon rail and becomes a sheet on small screens. */
export function SidebarRail() {
  return <AppShell brand="Northwind" items={items} />
}
