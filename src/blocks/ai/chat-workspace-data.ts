/** Sample conversation data and scripted replies for the chat workspace. Replace with your own model, history and respond function. */
export interface ChatSource {
  /** Note title. */
  title: string
  /** Site name shown beside the title. */
  domain: string
  /** Link opened by the citation. */
  url: string
}
export interface ChatTool {
  /** Stable id. */
  id: string
  /** Label while running, such as Searching the runbooks. */
  running: string
  /** Label when finished, such as Searched the runbooks. */
  done: string
  /** Short summary beside the label, such as 4 pages. */
  summary: string
}
export interface ChatModel {
  /** Stable id. */
  id: string
  /** Name shown in the model choice. */
  name: string
  /** One line about the model. */
  note: string
}
export interface ChatVariant {
  /** Message text in the markdown subset: paragraphs, lists, bold, code and [n] citations. */
  text: string
  /** Reasoning shown under the thought line. */
  reasoning?: string
  /** Seconds spent thinking. */
  seconds?: number
  tools?: ChatTool[]
  sources?: ChatSource[]
  /** Id of the model that wrote the reply. */
  model?: string
  status?: 'streaming' | 'done' | 'stopped' | 'error'
  /** The whole sample reply, kept when it is stopped so it can carry on. */
  full?: string
  rating?: 'up' | 'down' | null
}
export interface ChatTurn {
  id: string
  role: 'user' | 'assistant'
  /** Versions of this turn. An edit or retry adds one. */
  versions: ChatVariant[]
  /** Index of the version on screen. */
  current: number
}
export interface Chat {
  id: string
  title: string
  turns: ChatTurn[]
}

export const models: ChatModel[] = [
  { id: 'atlas-large', name: 'Atlas Large', note: 'Best for planning changes' },
  { id: 'atlas-mini', name: 'Atlas Mini', note: 'Fast everyday answers' },
  { id: 'beacon-2', name: 'Beacon 2', note: 'Long documents' },
]

export const sampleSources: ChatSource[] = [
  { title: 'Online schema changes', domain: 'docs.northwind.example', url: 'https://example.com/docs/online-schema-changes' },
  { title: 'Backfill runbook', domain: 'runbooks.northwind.example', url: 'https://example.com/runbooks/backfill' },
  { title: 'Replication lag alerts', domain: 'status.northwind.example', url: 'https://example.com/status/replication-lag' },
  { title: 'Lock timeout defaults', domain: 'wiki.northwind.example', url: 'https://example.com/wiki/lock-timeouts' },
]

export const sampleQuestion = 'How do I add a required region column to orders without downtime?'

const planAnswer = `Add the column as nullable, backfill it in batches, and only then require it. Each step keeps writes flowing. [1]

\`\`\`sql
ALTER TABLE orders ADD COLUMN region text;
-- backfill in batches of 5,000, then
ALTER TABLE orders ALTER COLUMN region SET NOT NULL;
\`\`\`

| Step | Lock | Estimate |
| Add column | brief | under 1 s |
| Backfill | none | 25 min |
| Set not null | brief | 40 s |

Set a short \`lock_timeout\` so a blocked statement gives up instead of queueing writes behind it. [4]`

const planAnswerShort = `Add it nullable, backfill in batches, then set not null. [1]

- **Batch size:** 5,000 rows with a 50 ms pause [2]
- **Watch:** stop if replication lag passes 5 seconds [3]`

export const sampleReply: ChatVariant = {
  text: planAnswer,
  reasoning: 'A not null column with no default would fail on existing rows. Splitting the change keeps every lock short, and batching the backfill protects the replicas.',
  seconds: 4,
  tools: [{ id: 'search', running: 'Searching the runbooks', done: 'Searched the runbooks', summary: '4 pages' }],
  sources: sampleSources,
  model: 'atlas-large',
  status: 'done',
  rating: null,
}

/** Scripted, simulated replies. Retry picks the next one. */
export function scriptedReply(prompt: string, attempt: number, model: string): ChatVariant {
  if (/batch size|how (long|big)/i.test(prompt)) {
    return { ...sampleReply, text: 'Start with 5,000 rows and a 50 ms pause between batches. That finishes in about 25 minutes and keeps replicas close behind. [2]\n\n- Halve the batch if replication lag passes 5 seconds. [3]\n- Walk the primary key in ranges so no batch rescans finished rows. [2]', reasoning: 'The runbook gives a safe starting size and says what to do when replicas fall behind.', seconds: 2, model, status: 'streaming', rating: null }
  }
  if (/column|migrat|backfill|orders|downtime|region|batch/i.test(prompt)) {
    return { ...sampleReply, text: attempt % 2 ? planAnswerShort : planAnswer, seconds: attempt % 2 ? 3 : 4, model, status: 'streaming', rating: null }
  }
  return {
    text: `A good first step for "${prompt.replace(/`/g, '').slice(0, 60)}" is to write the goal in one sentence, pick the smallest change that moves it, and try that before planning more. [1] This reply is a simulated sample, so connect your own model to replace it.`,
    reasoning: 'The question is open ended, so a single small first step fits best.',
    seconds: 2,
    tools: [{ id: 'search', running: 'Searching the runbooks', done: 'Searched the runbooks', summary: '1 page' }],
    sources: [sampleSources[0]],
    model,
    status: 'streaming',
    rating: null,
  }
}

export const suggestions = [
  { label: 'Add a required column safely', prompt: sampleQuestion },
  { label: 'Explain a slow checkout query', prompt: 'Why is the checkout query slow since last week?' },
  { label: 'Draft release notes', prompt: 'Draft release notes for the billing changes.' },
]

export const sampleHistory: Chat[] = [
  { id: 'h1', title: 'Release notes for billing', turns: [{ id: 'h1u', role: 'user', current: 0, versions: [{ text: 'Draft release notes for the billing changes.' }] }, { id: 'h1a', role: 'assistant', current: 0, versions: [{ ...scriptedReply('notes', 0, 'atlas-large'), status: 'done', text: 'Invoices now show quantity and unit price on every line. Workspaces get an alert at 80 percent of their budget.' }] }] },
  { id: 'h2', title: 'Slow checkout query', turns: [] },
]
