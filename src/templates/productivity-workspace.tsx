'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { ListTodo, CalendarDays, Target, Folder } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { Kanban } from '../components/data-display/kanban/kanban'
import { TaskPlan } from '../components/data-display/task-plan/task-plan'
import { SmartScheduler } from '../blocks/ai/smart-scheduler'
import { TimezonePlanner } from '../components/special/timezone-planner/timezone-planner'
import { GoalTracker } from '../blocks/projects/goal-tracker'
import { GoalRings } from '../components/charts/goal-rings/goal-rings'
import { FileManager } from '../blocks/files/file-manager'
import styles from './template-shell.module.css'

export function ProductivityWorkspace({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Daybook', accent: 'violet', theme: 'soft', ...brand }} pages={[
    { id: 'tasks', label: 'Tasks', description: 'Plan the release and move cards as work gets done.', icon: <ListTodo size={iconSize.md} />, content: <><TaskPlan /><Kanban /></> },
    { id: 'plan', label: 'Schedule', description: 'Find a time that works across time zones.', icon: <CalendarDays size={iconSize.md} />, content: null, tabs: [
      { id: 'meeting', label: 'Book a meeting', content: <SmartScheduler /> },
      { id: 'hours', label: 'Office hours', content: <div className={styles.narrow}><TimezonePlanner /></div> },
    ] },
    { id: 'files', label: 'Library', description: 'Documents for the current work.', icon: <Folder size={iconSize.md} />, content: <FileManager /> },
    { id: 'goals', label: 'Goals', description: 'Progress towards today and this quarter.', icon: <Target size={iconSize.md} />, content: <><GoalRings label="Today" /><GoalTracker /></> },
  ]} />
}
