'use client'
import { BookOpen, Braces, History } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { DocsSidebar } from '../blocks/navigation/docs-sidebar'
import { Quickstart } from '../components/special/quickstart/quickstart'
import { CodeDiffStepper } from '../components/special/code-diff-stepper/code-diff-stepper'

export function DocsStarter({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Handbook', accent: 'blue', ...brand }} pages={[
    { id: 'guides', label: 'Guides', icon: <BookOpen size={16} />, content: <DocsSidebar /> },
    { id: 'api', label: 'Reference', icon: <Braces size={16} />, content: <Quickstart /> },
    { id: 'changes', label: 'Changelog', icon: <History size={16} />, content: <CodeDiffStepper /> },
  ]} />
}
