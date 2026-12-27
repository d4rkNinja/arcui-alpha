'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { KeyRound, Webhook, Activity, BookOpen } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { Quickstart } from '../components/special/quickstart/quickstart'
import { ApiKeys } from '../blocks/security/api-keys'
import { WebhookConsole } from '../blocks/developer/webhook-console'
import { WebhookTester } from '../blocks/developer/webhook-tester'
import { StatusPage } from '../blocks/developer/status-page'

export function DeveloperPlatform({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Relay API', accent: 'green', ...brand }} pages={[
    { id: 'start', label: 'Quickstart', description: 'Install the package and send your first event.', icon: <BookOpen size={iconSize.md} />, content: <Quickstart /> },
    { id: 'keys', label: 'Keys', description: 'Create, rotate and revoke access keys.', icon: <KeyRound size={iconSize.md} />, content: <ApiKeys /> },
    { id: 'hooks', label: 'Webhooks', description: 'Delivery history and a place to send test events.', icon: <Webhook size={iconSize.md} />, content: <><WebhookConsole /><WebhookTester /></> },
    { id: 'status', label: 'Status', description: 'Current health of each service.', icon: <Activity size={iconSize.md} />, content: <StatusPage /> },
  ]} />
}
