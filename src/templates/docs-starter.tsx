'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { BookOpen, Braces, History } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { DocsSidebar } from '../blocks/navigation/docs-sidebar'
import { Quickstart } from '../components/special/quickstart/quickstart'
import { CodeDiffStepper } from '../components/special/code-diff-stepper/code-diff-stepper'

export function DocsStarter({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Handbook', ...brand }} pages={[
    { id: 'guides', label: 'Guides', description: 'Step by step instructions.', icon: <BookOpen size={iconSize.md} />, content: <DocsSidebar /> },
    { id: 'api', label: 'Reference', description: 'Install and call the library.', icon: <Braces size={iconSize.md} />, content: <Quickstart /> },
    { id: 'changes', label: 'Changelog', description: 'What changed between versions.', icon: <History size={iconSize.md} />, content: <CodeDiffStepper /> },
  ]} />
}
