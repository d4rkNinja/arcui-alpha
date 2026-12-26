'use client'
import { House, Users, CreditCard, Activity } from 'lucide-react'
import { Screen, nav } from './screen-kit'
import { StatRow } from '../blocks/dashboards/stat-row'
import { RevenueExplorer } from '../blocks/analytics/revenue-explorer'
import { ActivityFeed } from '../blocks/notifications/activity-feed'
import { TeamMembers } from '../blocks/team/team-members'
import { BillingOverview } from '../blocks/billing/billing-overview'

/** Overview, team, billing and activity for a subscription product. */
export function SaasDashboard() {
  return <Screen brand="Northwind" items={[
    nav('home', 'Overview', <House size={16} />, <><StatRow /><RevenueExplorer /></>),
    nav('team', 'Team', <Users size={16} />, <TeamMembers />),
    nav('billing', 'Billing', <CreditCard size={16} />, <BillingOverview />),
    nav('activity', 'Activity', <Activity size={16} />, <ActivityFeed />),
  ]} />
}
