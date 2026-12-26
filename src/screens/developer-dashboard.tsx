'use client'
import { KeyRound, Webhook, Activity, GitPullRequest, Terminal as TerminalIcon } from 'lucide-react'
import { Screen, nav } from './screen-kit'
import { ApiKeys } from '../blocks/security/api-keys'
import { EnvVariables } from '../blocks/security/env-variables'
import { WebhookConsole } from '../blocks/developer/webhook-console'
import { WebhookTester } from '../blocks/developer/webhook-tester'
import { StatusPage } from '../blocks/developer/status-page'
import { CodeReview } from '../blocks/developer/code-review'
import { Terminal } from '../components/special/terminal/terminal'
import { FileExplorer } from '../components/navigation/file-explorer/file-explorer'

/** Keys, webhooks, status, reviews and a console. */
export function DeveloperDashboard() {
  return <Screen brand="Console" items={[
    nav('keys', 'Keys', <KeyRound size={16} />, <><ApiKeys /><EnvVariables /></>),
    nav('webhooks', 'Webhooks', <Webhook size={16} />, <><WebhookConsole /><WebhookTester /></>),
    nav('status', 'Status', <Activity size={16} />, <StatusPage />),
    nav('review', 'Review', <GitPullRequest size={16} />, <CodeReview />),
    nav('shell', 'Terminal', <TerminalIcon size={16} />, <><Terminal /><FileExplorer /></>),
  ]} />
}
