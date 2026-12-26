'use client'
import { ListTodo, CalendarDays, Target, Folder } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { Kanban } from '../components/data-display/kanban/kanban'
import { TaskPlan } from '../components/data-display/task-plan/task-plan'
import { SmartScheduler } from '../blocks/ai/smart-scheduler'
import { TimezonePlanner } from '../components/special/timezone-planner/timezone-planner'
import { GoalTracker } from '../blocks/projects/goal-tracker'
import { GoalRings } from '../components/charts/goal-rings/goal-rings'
import { Panel } from '../components/kit/kit'
import { FileManager } from '../blocks/files/file-manager'

export function ProductivityWorkspace({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Daybook', accent: 'violet', theme: 'soft', ...brand }} pages={[
    { id: 'tasks', label: 'Tasks', icon: <ListTodo size={16} />, content: <><TaskPlan /><Kanban /></> },
    { id: 'plan', label: 'Schedule', icon: <CalendarDays size={16} />, content: <><SmartScheduler /><TimezonePlanner /></> },
    { id: 'files', label: 'Files', icon: <Folder size={16} />, content: <FileManager /> },
    { id: 'goals', label: 'Goals', icon: <Target size={16} />, content: <><Panel title="Today"><GoalRings /></Panel><GoalTracker /></> },
  ]} />
}
