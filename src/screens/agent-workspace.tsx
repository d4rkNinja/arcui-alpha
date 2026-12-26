'use client'
import { Bot, MessageSquare, Plug, FlaskConical, BookOpen } from 'lucide-react'
import { Screen, nav } from './screen-kit'
import { ChatWorkspace } from '../blocks/ai/chat-workspace'
import { TaskQueue } from '../blocks/ai/task-queue'
import { AgentSession } from '../blocks/ai/agent-session'
import { AgentApprovals } from '../blocks/ai/agent-approvals'
import { McpServers } from '../blocks/developer/mcp-servers'
import { EvalSuite } from '../blocks/ai/eval-suite'
import { KnowledgeBase } from '../blocks/ai/knowledge-base'

/** Chat, background agents, approvals, tools, knowledge and evaluation. */
export function AgentWorkspace() {
  return <Screen brand="Agents" items={[
    nav('chat', 'Chat', <MessageSquare size={16} />, <ChatWorkspace />),
    nav('tasks', 'Tasks', <Bot size={16} />, <><TaskQueue /><AgentSession /><AgentApprovals /></>),
    nav('tools', 'Tools', <Plug size={16} />, <McpServers />),
    nav('knowledge', 'Knowledge', <BookOpen size={16} />, <KnowledgeBase />),
    nav('evals', 'Evaluations', <FlaskConical size={16} />, <EvalSuite />),
  ]} />
}
