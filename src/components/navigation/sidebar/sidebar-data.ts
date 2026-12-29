import {
  Activity, Archive, AudioLines, BookOpen, Box, Boxes, BriefcaseBusiness, Building2, CalendarDays,
  ChartNoAxesColumn, ClipboardList, Database, FileText, FolderClosed, Globe, History, Inbox, Layers,
  LayoutDashboard, Link2, MessageSquare, Mic, Milestone, Package, PanelTop, PanelsTopLeft, RotateCcw,
  Shapes, Ship, Sparkles, Triangle, Users, Waypoints, Workflow, type LucideIcon,
} from 'lucide-react'

export interface SidebarItem {
  /** Stable key for selection and navigation. */
  id: string
  /** Visible destination name. */
  label: string
  /** Icon shown in the expanded panel and rail. */
  icon?: LucideIcon
  /** Optional count or status beside the destination. */
  badge?: string | number
}

function item(label: string, icon: LucideIcon, badge?: string | number): SidebarItem {
  return { id: label.toLowerCase().replaceAll(' ', '-'), label, icon, badge }
}

export const presets = {
  research: {
    name: 'Quire', mark: Sparkles, person: 'Helen Park', role: 'Research team', photo: 0,
    menu: [item('Library', BookOpen, 38), item('Notebooks', FolderClosed, 5), item('Web monitor', Globe, 3)],
    action: 'New research', selected: 'library',
  },
  voice: {
    name: 'Voxwell', mark: AudioLines, person: 'Finn Walsh', role: 'Voice studio', photo: 1,
    menu: [item('Text to speech', AudioLines), item('Voice changer', Mic), item('Dubbing', Globe, 'Beta'), item('Projects', Layers, 14)],
    action: 'Create audio', selected: 'text-to-speech',
  },
  automation: {
    name: 'Splice', mark: Layers, person: 'Ravi Chen', role: 'Workspace admin', photo: 3,
    menu: [item('Workflows', Workflow, 18), item('AI agents', Sparkles, 4), item('Run history', History), item('Connections', Link2, 12)],
    search: 'Find a workflow', selected: 'workflows',
  },
  hiring: {
    name: 'Roster', mark: Users, person: 'Morgan Bell', role: 'Recruiting lead', photo: 4,
    tabs: ['Hiring', 'People', 'Reports'],
    menu: [item('Inbox', Inbox, 6), item('Open roles', BriefcaseBusiness, 8), item('Candidates', Users, 124), item('Interviews', CalendarDays, 3)],
    selected: 'candidates',
  },
  evaluation: {
    name: 'Criterion', mark: PanelsTopLeft, person: 'Daniel Kim', role: 'Research lead', photo: 1,
    menu: [item('Experiments', Layers, 12), item('Datasets', Database, 8), item('Scorers', Shapes, 5), item('Prompt versions', FileText)],
    search: 'Search runs', selected: 'experiments',
  },
  sales: {
    name: 'Accord', mark: Triangle, person: 'Rose Li', role: 'Sales lead', photo: 0,
    tabs: ['My deals', 'Team', 'Forecast'],
    menu: [item('Inbox', Inbox, 5), item('Pipeline', BriefcaseBusiness, 26), item('Contacts', Users), item('Meetings', CalendarDays, 3)],
    selected: 'pipeline',
  },
  commerce: {
    name: 'Parcel', mark: Box, person: 'Sam Ellis', role: 'Warehouse lead', photo: 3,
    menu: [item('Overview', LayoutDashboard), item('Orders', Package, 64), item('Inventory', Boxes), item('Shipments', Ship, 18), item('Returns', RotateCcw, 4)],
    search: 'Order or tracking ID', selected: 'orders',
  },
  architecture: {
    name: 'Atrium', mark: Building2, person: 'Jules Roy', role: 'Project architect', photo: 2,
    menu: [item('Project overview', PanelTop), item('Drawings', Layers, 38), item('Site queries', MessageSquare, 4), item('Milestones', Milestone)],
    selected: 'drawings',
  },
}

export type SidebarVariant = keyof typeof presets
export const variants = Object.keys(presets) as SidebarVariant[]
export const alternateMenus: Record<string, SidebarItem[]> = {
  People: [item('Directory', Users, 48), item('Teams', Waypoints, 6), item('Onboarding', ClipboardList, 2)],
  Reports: [item('Funnel', ChartNoAxesColumn), item('Hiring velocity', Activity), item('Archive', Archive)],
  Team: [item('Team pipeline', BriefcaseBusiness, 84), item('Reps', Users, 5), item('Activity', Activity)],
  Forecast: [item('This quarter', ChartNoAxesColumn), item('Next quarter', CalendarDays), item('Scenarios', Layers, 3)],
}
