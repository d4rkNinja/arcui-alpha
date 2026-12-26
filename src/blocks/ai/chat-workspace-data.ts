/** Sample conversation data and scripted replies for the chat block. Replace with your own model, history and respond function. */
export interface ChatSource {
  /** Page title. */
  title: string
  /** Domain shown beside the title. */
  domain: string
  /** Link opened by the citation. */
  url: string
}
export interface ChatTool {
  /** Stable id. */
  id: string
  /** Label while running, such as Searching the web. */
  running: string
  /** Label when finished, such as Searched the web. */
  done: string
  /** Short summary beside the label, such as 4 sources. */
  summary: string
}
export interface ChatModel {
  /** Stable id. */
  id: string
  /** Name in the header chip. */
  name: string
  /** One line about the model. */
  note: string
}
export interface ChatVariant {
  /** Message text in the markdown subset: paragraphs, lists, bold, code and [n] citations. */
  text: string
  /** Reasoning shown under the Thought line. */
  reasoning?: string
  /** Seconds spent thinking. */
  seconds?: number
  tools?: ChatTool[]
  sources?: ChatSource[]
  /** Id of the model that wrote the reply. */
  model?: string
  status?: 'streaming' | 'done' | 'stopped' | 'error'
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
  { id: 'atlas-large', name: 'Atlas Large', note: 'Best for hard problems' },
  { id: 'atlas-fast', name: 'Atlas Fast', note: 'Quick answers' },
  { id: 'meridian', name: 'Meridian 2', note: 'Long documents' },
]

export const sampleSources: ChatSource[] = [
  { title: 'ALTER TABLE', domain: 'postgresql.org', url: 'https://www.postgresql.org/docs/current/sql-altertable.html' },
  { title: 'Adding NOT NULL without a long lock', domain: 'github.com', url: 'https://github.com/' },
  { title: 'Table constraints', domain: 'postgresql.org', url: 'https://www.postgresql.org/docs/current/ddl-constraints.html' },
  { title: 'lock_timeout', domain: 'postgresql.org', url: 'https://www.postgresql.org/docs/current/runtime-config-client.html' },
]

export const sampleQuestion = 'How can we add a non-null `region` to 40M Postgres orders without blocking writes?'

const sqlAnswer = `Use a staged migration.

1. **Add a nullable column** without a default.
2. Backfill about 5,000 rows per transaction.
3. **Validate a staged check** while reads and writes continue. [1][2]
4. **Set** \`NOT NULL\`. The validated check lets Postgres skip the scan. [1][3]

\`\`\`sql
ALTER TABLE orders ADD COLUMN region text;

ALTER TABLE orders ADD CONSTRAINT orders_region_not_null
  CHECK (region IS NOT NULL) NOT VALID;

ALTER TABLE orders VALIDATE CONSTRAINT orders_region_not_null;
ALTER TABLE orders ALTER COLUMN region SET NOT NULL;
ALTER TABLE orders DROP CONSTRAINT orders_region_not_null;
\`\`\`

Run each \`ALTER\` with a short \`lock_timeout\`, such as \`2s\`, so a statement stuck behind a long query gives up instead of queueing every write behind it. [4]`

const sqlAnswerShort = `Add the column as nullable, backfill in batches, then enforce the rule with a check that you validate separately. [1]

- Keep each batch under a few seconds so locks stay short.
- Set \`lock_timeout\` before every \`ALTER\`. [4]
- Drop the helper check once \`NOT NULL\` is in place.`

export const sampleReply: ChatVariant = {
  text: sqlAnswer,
  reasoning: 'Adding a NOT NULL column to a large table takes a long lock if done in one step. A nullable column plus a validated check avoids a full scan under lock.',
  seconds: 4,
  tools: [{ id: 'search', running: 'Searching the web', done: 'Searched the web', summary: '4 sources' }],
  sources: sampleSources,
  model: 'atlas-large',
  status: 'done',
  rating: null,
}

/** Scripted, simulated replies. Retry picks the next one. */
export function scriptedReply(prompt: string, attempt: number, model: string): ChatVariant {
  const sql = /postgres|migrat|column|region|null|lock/i.test(prompt)
  if (sql) {
    return { ...sampleReply, text: attempt % 2 ? sqlAnswerShort : sqlAnswer, seconds: attempt % 2 ? 3 : 4, model, status: 'streaming', rating: null }
  }
  return {
    text: `Here is a short plan for "${prompt.replace(/`/g, '').slice(0, 60)}".\n\n1. **Define the outcome** in one sentence.\n2. List the smallest steps that get there.\n3. Ship the first step and check the result. [1]\n\nThis reply is a simulated sample. Connect your own model to replace it.`,
    reasoning: 'The question is open ended, so a short plan with a first step fits best.',
    seconds: 2,
    tools: [{ id: 'search', running: 'Searching the web', done: 'Searched the web', summary: '1 source' }],
    sources: [sampleSources[0]],
    model,
    status: 'streaming',
    rating: null,
  }
}

export const suggestions = [
  { label: 'Add a column to a large table', prompt: sampleQuestion },
  { label: 'Find why a query is slow', prompt: 'Why is my Postgres query slow after adding an index?' },
  { label: 'Plan a safe rollout', prompt: 'Plan a safe rollout for a new billing page.' },
]

export const sampleHistory: Chat[] = [
  { id: 'h1', title: 'Plan a safe rollout', turns: [{ id: 'h1u', role: 'user', current: 0, versions: [{ text: 'Plan a safe rollout for a new billing page.' }] }, { id: 'h1a', role: 'assistant', current: 0, versions: [{ ...scriptedReply('rollout', 0, 'atlas-large'), status: 'done', text: 'Roll out behind a flag.\n\n1. **Ship dark** to staff first.\n2. Raise to 10% of accounts and watch errors.\n3. Go to everyone once the numbers hold.' }] }] },
  { id: 'h2', title: 'Why is my query slow', turns: [] },
]
