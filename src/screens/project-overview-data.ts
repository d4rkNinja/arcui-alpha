/** Sample jobs for the fictional installer Sunmoor. Replace with your own records. */
export type Stage = 'To do' | 'In hand' | 'Checking' | 'Closed'
export type Health = 'On track' | 'Behind' | 'Blocked'

export interface ProjectTask {
  /** Stable id. */
  id: string
  /** Task title. */
  title: string
  /** Id of the milestone the task belongs to. */
  milestone: string
  /** Current stage. */
  stage: Stage
  /** Due date as shown, such as Nov 12. */
  due: string
  /** Due date as month * 100 + day, used for the overdue check. */
  dueKey: number
  /** Person it is assigned to. */
  assignee: string
}

export interface ProjectMilestone {
  /** Stable id. */
  id: string
  /** Display name. */
  name: string
}

export interface ProjectRecord {
  /** Stable id: barn, school, terrace or yard. */
  id: string
  /** Display name. */
  name: string
  /** One line summary. */
  summary: string
  /** Starting health. */
  health: Health
  /** Switch-on date as shown. */
  launch: string
  /** Everyone on the job. */
  members: string[]
  /** Milestones in order. */
  milestones: ProjectMilestone[]
  /** Milestone that opens first. */
  focus: string
}

export interface ActivityEntry {
  /** Stable id. */
  id: string
  /** Who did it. */
  who: string
  /** What happened. */
  text: string
  /** When, as shown. */
  when: string
  /** Kind of event, used by the filter. */
  kind: 'task' | 'comment' | 'status'
}

/** The date the sample data is set on: Thursday 19 November 2026, as month * 100 + day. */
export const today = 1119

const t = (id: string, title: string, milestone: string, stage: Stage, due: string, assignee: string): ProjectTask => {
  const [month, day] = due.split(' ')
  const key = ({ Oct: 1000, Nov: 1100, Dec: 1200, Jan: 1300 } as Record<string, number>)[month] ?? 1400
  return { id, title, milestone, stage, due, dueKey: key + Number(day), assignee }
}

export const projectRecords: ProjectRecord[] = [
  {
    id: 'barn', name: 'Wickham Dairy roof', summary: 'Eleven kilowatts over the milking parlour, with a store for the evening milking.', health: 'On track', launch: 'Dec 14',
    members: ['Ottilie Brandt', 'Fenn Achterberg', 'Calla Dunmore', 'Yusuf Marlowe', 'Ingrid Osei', 'Bastian Kerr'],
    milestones: [{ id: 'survey', name: 'Survey' }, { id: 'mounting', name: 'Mounting' }, { id: 'cabling', name: 'Cabling' }, { id: 'handover', name: 'Handover' }], focus: 'cabling',
  },
  {
    id: 'school', name: 'Torrance Primary carport', summary: 'A canopy over the staff car park with four charge points.', health: 'Behind', launch: 'Jan 25',
    members: ['Leopold Vance', 'Marisol Teague', 'Ottilie Brandt'], milestones: [{ id: 'footings', name: 'Footings' }, { id: 'canopy', name: 'Canopy' }], focus: 'footings',
  },
  {
    id: 'terrace', name: 'Fallow Row battery', summary: 'One battery shared by six cottages on a single cable.', health: 'On track', launch: 'Dec 5',
    members: ['Bastian Kerr', 'Wendeline Pryor', 'Ottilie Brandt'], milestones: [{ id: 'pad', name: 'Pad and cabinet' }, { id: 'links', name: 'Cottage links' }], focus: 'pad',
  },
  {
    id: 'yard', name: 'Quarry Lane depot roof', summary: 'Panels on our own depot to run the van charging bay.', health: 'Blocked', launch: 'Feb 8',
    members: ['Calla Dunmore', 'Dov Haraldsen', 'Marisol Teague'], milestones: [{ id: 'planning', name: 'Planning' }], focus: 'planning',
  },
]

export const projectTasks: ProjectTask[] = [
  t('s1', 'Measure the milking parlour roof', 'survey', 'Closed', 'Oct 26', 'Yusuf Marlowe'),
  t('s2', 'Check the barn trusses with the farm engineer', 'survey', 'Closed', 'Oct 28', 'Ingrid Osei'),
  t('s3', 'Photograph the meter room', 'survey', 'Closed', 'Oct 29', 'Ottilie Brandt'),
  t('m1', 'Fit hooks along the east slope', 'mounting', 'Closed', 'Nov 5', 'Fenn Achterberg'),
  t('m2', 'Fit hooks along the west slope', 'mounting', 'Closed', 'Nov 9', 'Fenn Achterberg'),
  t('m3', 'Lift and clamp the first twelve panels', 'mounting', 'Checking', 'Nov 17', 'Calla Dunmore'),
  t('m4', 'Lift and clamp the remaining panels', 'mounting', 'In hand', 'Nov 21', 'Calla Dunmore'),
  t('m5', 'Replace the cracked slates by the gutter', 'mounting', 'To do', 'Nov 24', 'Yusuf Marlowe'),
  t('c1', 'Pull cable through the parlour conduit', 'cabling', 'In hand', 'Nov 19', 'Fenn Achterberg'),
  t('c2', 'Label every string at the combiner', 'cabling', 'In hand', 'Nov 20', 'Ottilie Brandt'),
  t('c3', 'Test the long cable run', 'cabling', 'Checking', 'Nov 18', 'Bastian Kerr'),
  t('c4', 'Write the earth bond notes', 'cabling', 'Checking', 'Nov 16', 'Ingrid Osei'),
  t('c5', 'Fit the isolator on the gable wall', 'cabling', 'To do', 'Nov 25', 'Yusuf Marlowe'),
  t('c6', 'Mount the inverter in the plant room', 'cabling', 'To do', 'Nov 26', 'Bastian Kerr'),
  t('c7', 'Choose the monitoring unit position', 'cabling', 'Closed', 'Nov 10', 'Bastian Kerr'),
  t('h1', 'Send the export limit form', 'handover', 'In hand', 'Nov 27', 'Bastian Kerr'),
  t('h2', 'Print the commissioning pack', 'handover', 'To do', 'Dec 2', 'Yusuf Marlowe'),
  t('h3', 'Show the farm office the app', 'handover', 'To do', 'Dec 11', 'Ottilie Brandt'),
  t('h4', 'Post the warranty cards', 'handover', 'To do', 'Dec 12', 'Ingrid Osei'),
  t('f1', 'Dig six footing pits', 'footings', 'Closed', 'Nov 11', 'Leopold Vance'),
  t('f2', 'Pour the first three footings', 'footings', 'In hand', 'Nov 22', 'Leopold Vance'),
  t('f3', 'Agree the half term access plan', 'footings', 'To do', 'Nov 30', 'Ottilie Brandt'),
  t('k1', 'Order the canopy steel', 'canopy', 'To do', 'Dec 3', 'Marisol Teague'),
  t('k2', 'Order the charge point cable', 'canopy', 'To do', 'Dec 6', 'Marisol Teague'),
  t('p1', 'Level the cabinet pad', 'pad', 'Closed', 'Nov 8', 'Wendeline Pryor'),
  t('p2', 'Set the cabinet on the pad', 'pad', 'Checking', 'Nov 19', 'Wendeline Pryor'),
  t('p3', 'Fire rating note for the cabinet', 'pad', 'In hand', 'Nov 23', 'Bastian Kerr'),
  t('l1', 'Run cable to cottages one to three', 'links', 'To do', 'Dec 1', 'Wendeline Pryor'),
  t('l2', 'Run cable to cottages four to six', 'links', 'To do', 'Dec 4', 'Wendeline Pryor'),
  t('l3', 'Write to the six households', 'links', 'To do', 'Nov 27', 'Ottilie Brandt'),
  t('q1', 'Measure the depot roof', 'planning', 'To do', 'Dec 8', 'Calla Dunmore'),
  t('q2', 'Ask the council about the listed wall', 'planning', 'To do', 'Dec 15', 'Dov Haraldsen'),
]

export const projectActivity: ActivityEntry[] = [
  { id: 'e1', who: 'Fenn Achterberg', text: 'moved Pull cable through the parlour conduit to In hand', when: 'Today', kind: 'task' },
  { id: 'e2', who: 'Ingrid Osei', text: 'commented on Write the earth bond notes', when: 'Today', kind: 'comment' },
  { id: 'e3', who: 'Bastian Kerr', text: 'sent Test the long cable run to Checking', when: 'Yesterday', kind: 'task' },
  { id: 'e4', who: 'Ottilie Brandt', text: 'set the job to On track', when: 'Nov 14', kind: 'status' },
  { id: 'e5', who: 'Yusuf Marlowe', text: 'commented on Fit the isolator on the gable wall', when: 'Nov 13', kind: 'comment' },
  { id: 'e6', who: 'Bastian Kerr', text: 'closed Choose the monitoring unit position', when: 'Nov 10', kind: 'task' },
]

export const inboxItems = [
  { id: 'i1', text: 'Ingrid Osei mentioned you in Write the earth bond notes', when: '3h' },
  { id: 'i2', text: 'Bastian Kerr sent Test the long cable run to Checking', when: '1d' },
  { id: 'i3', text: 'Switch-on for Wickham Dairy roof is booked for Dec 14', when: '2d' },
]

export const stages: Stage[] = ['To do', 'In hand', 'Checking', 'Closed']
