'use client'
import { MessageSquare, FlaskConical, BookOpen, Gauge } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { ChatWorkspace } from '../blocks/ai/chat-workspace'
import { PromptLab } from '../blocks/ai/prompt-lab'
import { ModelCompare } from '../blocks/ai/model-compare'
import { KnowledgeBase } from '../blocks/ai/knowledge-base'
import { UsageEstimator } from '../components/data-display/usage-estimator/usage-estimator'

export function AiApp({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Lumen AI', accent: 'violet', ...brand }} pages={[
    { id: 'chat', label: 'Chat', icon: <MessageSquare size={16} />, content: <ChatWorkspace /> },
    { id: 'lab', label: 'Prompt lab', icon: <FlaskConical size={16} />, content: <><PromptLab /><ModelCompare /></> },
    { id: 'knowledge', label: 'Knowledge', icon: <BookOpen size={16} />, content: <KnowledgeBase /> },
    { id: 'usage', label: 'Usage', icon: <Gauge size={16} />, content: <UsageEstimator /> },
  ]} />
}
