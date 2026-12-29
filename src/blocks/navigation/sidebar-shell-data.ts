import { BookOpen, BriefcaseBusiness, FileAudio, FlaskConical, Package, PanelsTopLeft, Users, Workflow, type LucideIcon } from 'lucide-react'
import { house, portraits, products } from '../../components/navigation/sidebar/sidebar-art'
import type { SidebarVariant } from '../../components/navigation/sidebar/sidebar'

type RecordEntry = [title: string, note: string, status: string, photo?: string]
interface Sample {
  title: string
  collection: string
  icon: LucideIcon
  cover?: string
  metric: string
  values: number[]
  entries: RecordEntry[]
}

export const workspaces: Record<SidebarVariant, Sample> = {
  architecture: {
    title: 'Ashford House', collection: 'Drawings', icon: PanelsTopLeft, cover: house,
    metric: 'Drawings issued', values: [2, 5, 7, 6, 8, 10],
    entries: [
      ['Ground floor', 'A101 · Revision 06', 'In review'],
      ['South elevation', 'A203 · Revision 04', 'Approved'],
      ['Stair detail', 'A407 · Revision 02', 'Draft'],
      ['Roof plan', 'A104 · Revision 03', 'Approved'],
    ],
  },
  research: {
    title: 'Climate policy', collection: 'Notebooks', icon: BookOpen,
    metric: 'Sources collected', values: [4, 8, 6, 10, 5, 9],
    entries: [
      ['Carbon pricing in Europe', '12 sources · Emissions trading', 'In review'],
      ['Battery storage costs', '18 sources · Energy storage', 'Published'],
      ['Rental heat pumps', '8 sources · Housing policy', 'Draft'],
      ['Building codes', '4 sources · Urban planning', 'Draft'],
    ],
  },
  voice: {
    title: 'Studio sessions', collection: 'Recordings', icon: FileAudio,
    metric: 'Minutes recorded', values: [12, 9, 22, 14, 27, 24],
    entries: [
      ['Opening credits', 'Sienna · 00:25', 'In review', portraits[4]],
      ['Episode introduction', 'Marcus · 01:42', 'Ready', portraits[1]],
      ['Interview edit', 'Finn · 08:30', 'Draft', portraits[2]],
      ['Closing credits', 'Sienna · 00:16', 'Ready', portraits[4]],
    ],
  },
  automation: {
    title: 'Workflow health', collection: 'Workflows', icon: Workflow,
    metric: 'Successful runs', values: [38, 45, 51, 37, 68, 61],
    entries: [
      ['Qualify inbound leads', '214 runs · Sales', 'Active'],
      ['Summarize tickets', '86 runs · Support', 'Active'],
      ['Log paid invoices', 'Finance · Manual trigger', 'Paused'],
      ['Update the directory', 'Operations · Weekly', 'Draft'],
    ],
  },
  hiring: {
    title: 'Design hiring', collection: 'Candidates', icon: Users,
    metric: 'Applications', values: [14, 18, 31, 16, 19, 26],
    entries: [
      ['Ari Mills', 'Product designer · 10:00', 'Portfolio', portraits[0]],
      ['Iris Martin', 'Design lead · 13:30', 'Interview', portraits[2]],
      ['Jon Wells', 'Product designer · 16:00', 'Interview', portraits[1]],
      ['Sam Ellis', 'Design engineer · Tomorrow', 'Screening', portraits[3]],
    ],
  },
  evaluation: {
    title: 'Model evaluation', collection: 'Experiments', icon: FlaskConical,
    metric: 'Cases scored', values: [16, 32, 24, 36, 45, 60],
    entries: [
      ['Citation accuracy', '32 of 50 cases · Run 084', 'Running'],
      ['Tool selection', '96 of 100 cases · Run 083', 'Passed'],
      ['Retrieval quality', '88 of 100 cases · Run 082', 'In review'],
      ['Response quality', '40 cases · Run 085', 'Queued'],
    ],
  },
  sales: {
    title: 'Sales pipeline', collection: 'Deals', icon: BriefcaseBusiness,
    metric: 'Revenue in thousands', values: [16, 28, 22, 38, 36, 46],
    entries: [
      ['Vercel', '$24,000 · Contract review', 'Today'],
      ['Linear', '$18,500 · Proposal sent', 'Thursday'],
      ['Intercom', '$9,200 · Negotiation', 'Friday'],
      ['Figma', '$11,000 · Discovery', 'Next week'],
    ],
  },
  commerce: {
    title: 'Warehouse 02', collection: 'Orders', icon: Package,
    metric: 'Orders processed', values: [6, 12, 8, 13, 9, 16],
    entries: [
      ['Runner 01', 'RD-42 · Red · Order 1842', 'Packed', products[0]],
      ['Field watch', 'FW-08 · Silver · Order 1843', 'Picking', products[1]],
      ['Studio headphones', 'ST-03 · Black · Order 1844', 'Shipped', products[2]],
      ['Runner 02', 'RD-43 · Red · Order 1845', 'Picking', products[0]],
    ],
  },
}
