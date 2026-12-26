'use client'
import { KeyRound, Webhook, Activity, BookOpen } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { Quickstart } from '../components/special/quickstart/quickstart'
import { ApiKeys } from '../blocks/security/api-keys'
import { WebhookConsole } from '../blocks/developer/webhook-console'
import { WebhookTester } from '../blocks/developer/webhook-tester'
import { StatusPage } from '../blocks/developer/status-page'

export function DeveloperPlatform({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Relay API', accent: 'green', ...brand }} pages={[
    { id: 'start', label: 'Quickstart', icon: <BookOpen size={16} />, content: <Quickstart /> },
    { id: 'keys', label: 'Keys', icon: <KeyRound size={16} />, content: <ApiKeys /> },
    { id: 'hooks', label: 'Webhooks', icon: <Webhook size={16} />, content: <><WebhookConsole /><WebhookTester /></> },
    { id: 'status', label: 'Status', icon: <Activity size={16} />, content: <StatusPage /> },
  ]} />
}
