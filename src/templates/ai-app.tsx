'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { MessageSquare, FlaskConical, BookOpen, Gauge } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { ChatWorkspace } from '../blocks/ai/chat-workspace'
import { PromptLab } from '../blocks/ai/prompt-lab'
import { ModelCompare } from '../blocks/ai/model-compare'
import { KnowledgeBase } from '../blocks/ai/knowledge-base'
import { UsageEstimator } from '../components/data-display/usage-estimator/usage-estimator'

export function AiApp({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Lumen AI', accent: 'violet', ...brand }} pages={[
    { id: 'chat', label: 'Chat', description: 'Ask, compare answers and check their sources.', icon: <MessageSquare size={iconSize.md} />, content: <ChatWorkspace /> },
    { id: 'lab', label: 'Prompt lab', description: 'Draft a prompt, then test it against other models.', icon: <FlaskConical size={iconSize.md} />, content: null, tabs: [
      { id: 'draft', label: 'Draft', content: <PromptLab /> },
      { id: 'compare', label: 'Compare models', content: <ModelCompare /> },
    ] },
    { id: 'knowledge', label: 'Knowledge', description: 'Documents the assistant is allowed to cite.', icon: <BookOpen size={iconSize.md} />, content: <KnowledgeBase /> },
    { id: 'usage', label: 'Usage', description: 'Estimate what a month of requests will cost.', icon: <Gauge size={iconSize.md} />, content: <UsageEstimator /> },
  ]} />
}
