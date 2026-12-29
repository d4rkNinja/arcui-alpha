export type DocsMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE'
export type DocsParam = { name: string; type: string; required?: boolean; description: string; versions?: string[] }
export type DocsCode = { label: string; code: string; language?: string; filename?: string }

export type DocsBlock = { versions?: string[] } & (
  | { kind: 'text'; text: string }
  | { kind: 'list'; items: string[]; ordered?: boolean }
  | { kind: 'code'; samples: DocsCode[]; highlight?: number[] }
  | { kind: 'params'; items: DocsParam[] }
  | { kind: 'note'; tone: 'info' | 'warning'; title: string; text: string; page?: string; pageLabel?: string }
)

export type DocsSection = { id: string; title: string; blocks: DocsBlock[]; versions?: string[] }

export type DocsPage = {
  id: string
  title: string
  summary: string
  /** Sidebar section. */
  group: string
  /** Title of a folding parent in the sidebar, such as a resource with several endpoints. */
  parent?: string
  /** Shorter sidebar label. */
  nav?: string
  method?: DocsMethod
  path?: string
  /** Short facts under the endpoint bar, such as the key needed. */
  facts?: string[]
  /** Sections in reading order. `{version}` in code is replaced with the chosen API version. */
  sections: DocsSection[]
}

export const sampleVersions = ['2026-03-01', '2025-09-01']
const [current, previous] = sampleVersions
const key = 'nl_test_51Hq8sample'

/** One request in the three languages. `body` is a list of name and value pairs. */
function request(method: DocsMethod, path: string, call: string, body: [string, string][] = []): DocsCode[] {
  const url = `https://api.northline.example${path}`
  const curl = [
    `curl -X ${method} ${url} \\`,
    `  -H "Authorization: Bearer ${key}" \\`,
    `  -H "Northline-Version: {version}"${body.length ? ' \\' : ''}`,
    ...body.map(([k, v], i) => `  -d ${k}=${v}${i < body.length - 1 ? ' \\' : ''}`),
  ].join('\n')
  const args = body.map(([k, v]) => `  ${k}: ${v.startsWith('"') ? v : `"${v}"`},`).join('\n')
  // No blank lines, so the highlighted lines are the same two parameters in every language.
  const ts = `import { Northline } from "@northline/sdk"\nconst northline = new Northline("${key}", { version: "{version}" })\nconst result = await northline.${call}(${body.length ? `{\n${args}\n}` : ''})`
  const kwargs = body.map(([k, v]) => `    ${k}=${v.startsWith('"') ? v : `"${v}"`},`).join('\n')
  const py = `from northline import Northline\nnorthline = Northline("${key}", version="{version}")\nresult = northline.${call}(${body.length ? `\n${kwargs}\n` : ''})`
  return [
    { label: 'cURL', code: curl, language: 'bash' },
    { label: 'TypeScript', code: ts, language: 'ts' },
    { label: 'Python', code: py, language: 'python' },
  ]
}

const json = (code: string): DocsBlock => ({ kind: 'code', samples: [{ label: 'Response', code, language: 'json', filename: '200 OK' }] })
const text = (value: string): DocsBlock => ({ kind: 'text', text: value })

const task = `{
  "id": "task_8fK2",
  "object": "task",
  "title": "Draft the launch checklist",
  "project": "proj_41",
  "status": "open",
  "due": "2026-03-20",
  "created": "2026-03-10T09:42:00Z"
}`

const endpoint = (
  id: string, parent: string, nav: string, title: string, summary: string, method: DocsMethod, path: string,
  samples: DocsCode[], params: DocsParam[], response: string, note?: DocsBlock,
): DocsPage => ({
  id, parent, nav, title, summary, method, path, group: 'API reference',
  facts: [method === 'GET' ? 'Read or write key' : 'Write key', '100 requests per second', method === 'POST' ? 'Accepts an Idempotency-Key header' : 'Safe to retry'],
  sections: [
    { id: 'request', title: 'Request', blocks: [{ kind: 'code', samples, highlight: method === 'POST' || method === 'PATCH' ? [4, 5] : [] }, ...(note ? [note] : [])] },
    { id: 'parameters', title: 'Parameters', blocks: [{ kind: 'params', items: params }] },
    { id: 'response', title: 'Response', blocks: [json(response)] },
  ],
})

export const sampleDocsPages: DocsPage[] = [
  {
    id: 'introduction', group: 'Getting started', title: 'Introduction', summary: 'The Northline API lets you read and change projects, tasks and members from your own code.',
    sections: [
      { id: 'basics', title: 'The basics', blocks: [text('Requests go to `https://api.northline.example` and responses are JSON. Every object has an `id` and an `object` field that names its type.'), { kind: 'list', items: ['Use resource paths such as `/v1/tasks`.', 'Send request bodies as form fields or JSON.', 'Read the HTTP status before the body.'] }] },
      { id: 'versions', title: 'Versions', blocks: [text('Send `Northline-Version` with each request. The version picker at the top of these pages changes the samples and parameters to match.'), { kind: 'note', tone: 'info', title: 'Start with a test key', text: 'Test keys begin with `nl_test` and never touch live data.', page: 'authentication', pageLabel: 'Read about authentication' }] },
    ],
  },
  {
    id: 'quickstart', group: 'Getting started', title: 'Quickstart', summary: 'Create your first task with a test key.',
    sections: [
      { id: 'install', title: 'Install a library', blocks: [{ kind: 'code', samples: [{ label: 'npm', code: 'npm install @northline/sdk', language: 'bash' }, { label: 'pip', code: 'pip install northline', language: 'bash' }] }] },
      { id: 'first-task', title: 'Create a task', blocks: [text('A task needs a title and the project it belongs to.'), { kind: 'code', samples: request('POST', '/v1/tasks', 'tasks.create', [['title', '"Draft the launch checklist"'], ['project', 'proj_41']]), highlight: [4, 5] }] },
      { id: 'next', title: 'What to do next', blocks: [{ kind: 'note', tone: 'info', title: 'Hear about changes', text: 'Webhooks tell your server when a task changes, so you do not have to poll.', page: 'webhooks', pageLabel: 'Set up a webhook' }] },
    ],
  },
  {
    id: 'authentication', group: 'Getting started', title: 'Authentication', summary: 'Every request carries a secret key in the Authorization header.',
    sections: [
      { id: 'keys', title: 'Keys', blocks: [text('Create keys in workspace settings. A key is shown once, so store it in your secret manager.'), { kind: 'list', items: ['`nl_test` keys work on test data.', '`nl_live` keys work on your real workspace.', 'Restricted keys can be limited to reading.'] }] },
      { id: 'header', title: 'Send the key', blocks: [{ kind: 'code', samples: request('GET', '/v1/projects', 'projects.list'), highlight: [2] }, { kind: 'note', tone: 'warning', title: 'Keep live keys on the server', text: 'Anyone with a live key can change your workspace. Never ship one in a browser or mobile app.' }] },
    ],
  },
  {
    id: 'errors', group: 'Getting started', title: 'Errors', summary: 'Failed requests return a status code and a JSON body that says what to fix.',
    sections: [
      { id: 'status-codes', title: 'Status codes', blocks: [{ kind: 'params', items: [{ name: '400', type: 'invalid_request', description: 'A parameter is missing or has the wrong type.' }, { name: '401', type: 'authentication', description: 'The key is missing, expired or wrong.' }, { name: '404', type: 'not_found', description: 'No object has that id in this workspace.' }, { name: '429', type: 'rate_limit', description: 'Too many requests. Wait for the time in `Retry-After`.' }] }] },
      { id: 'body', title: 'Error body', blocks: [json('{\n  "error": {\n    "type": "invalid_request",\n    "param": "title",\n    "message": "Title is required."\n  }\n}')] },
    ],
  },
  {
    id: 'webhooks', group: 'Guides', parent: 'Webhooks', nav: 'Receive events', title: 'Receive events', summary: 'Point Northline at a URL on your server and it posts each change there.',
    sections: [
      { id: 'endpoint', title: 'Add an endpoint', blocks: [{ kind: 'list', ordered: true, items: ['Create a route that accepts `POST` requests.', 'Add its URL under workspace settings, then Webhooks.', 'Reply with a 2xx status within 10 seconds.'] }] },
      { id: 'retries', title: 'Retries', blocks: [text('Failed deliveries are retried for up to 24 hours with growing gaps. The same event can arrive twice, so store the event `id` and ignore repeats.')] },
    ],
  },
  {
    id: 'signatures', group: 'Guides', parent: 'Webhooks', nav: 'Verify signatures', title: 'Verify signatures', summary: 'Check that an event came from Northline before you act on it.',
    sections: [
      { id: 'verify', title: 'Verify', blocks: [{ kind: 'code', samples: [{ label: 'TypeScript', language: 'ts', code: 'const event = northline.webhooks.verify(\n  rawBody,\n  request.headers["northline-signature"],\n  process.env.NORTHLINE_WEBHOOK_SECRET,\n)' }, { label: 'Python', language: 'python', code: 'event = northline.webhooks.verify(\n    raw_body,\n    request.headers["northline-signature"],\n    os.environ["NORTHLINE_WEBHOOK_SECRET"],\n)' }], highlight: [2] }, { kind: 'note', tone: 'warning', title: 'Use the raw body', text: 'Parsing and re-encoding the JSON changes the bytes, and the check fails.' }] },
    ],
  },
  {
    id: 'pagination', group: 'Guides', title: 'Pagination', summary: 'List endpoints return pages of up to 100 objects.',
    sections: [
      { id: 'cursors', title: 'Cursors', blocks: [text('Pass the last id you received as `starting_after` to get the next page. Stop when `has_more` is false.'), { kind: 'code', samples: request('GET', '/v1/tasks?limit=20&starting_after=task_8fK2', 'tasks.list', []) }] },
    ],
  },
  {
    id: 'idempotency', group: 'Guides', title: 'Idempotent requests', summary: 'Retry a create request without making the object twice.',
    sections: [
      { id: 'header', title: 'The header', blocks: [text('Send `Idempotency-Key` with a value you choose. A repeat with the same key returns the first result for 24 hours.'), { kind: 'code', samples: [{ label: 'cURL', language: 'bash', code: `curl -X POST https://api.northline.example/v1/tasks \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Idempotency-Key: import-2026-03-10-row-18" \\\n  -d title="Draft the launch checklist" \\\n  -d project=proj_41` }], highlight: [3] }] },
    ],
  },
  endpoint('tasks-create', 'Tasks', 'Create', 'Create a task', 'Adds a task to a project.', 'POST', '/v1/tasks',
    request('POST', '/v1/tasks', 'tasks.create', [['title', '"Draft the launch checklist"'], ['project', 'proj_41'], ['due', '2026-03-20']]),
    [
      { name: 'title', type: 'string', required: true, description: 'Up to 200 characters.' },
      { name: 'project', type: 'string', required: true, description: 'Id of the project, such as `proj_41`.' },
      { name: 'due', type: 'date', description: 'Due date as `YYYY-MM-DD`.' },
      { name: 'assignee', type: 'string', description: 'Id of a member of the workspace.', versions: [previous] },
      { name: 'assignees', type: 'string[]', description: 'Ids of up to 10 members.', versions: [current] },
    ], task,
    { kind: 'note', tone: 'info', title: 'Retrying', text: 'Send the same `Idempotency-Key` when you retry, so the task is not created twice.', page: 'idempotency', pageLabel: 'Idempotent requests' }),
  endpoint('tasks-retrieve', 'Tasks', 'Retrieve', 'Retrieve a task', 'Returns one task by id.', 'GET', '/v1/tasks/task_8fK2',
    request('GET', '/v1/tasks/task_8fK2', 'tasks.retrieve'), [{ name: 'id', type: 'string', required: true, description: 'Id of the task, in the path.' }], task),
  endpoint('tasks-update', 'Tasks', 'Update', 'Update a task', 'Changes the fields you send and leaves the rest.', 'PATCH', '/v1/tasks/task_8fK2',
    request('PATCH', '/v1/tasks/task_8fK2', 'tasks.update', [['status', 'done']]),
    [{ name: 'title', type: 'string', description: 'A new title.' }, { name: 'status', type: 'string', description: '`open`, `in_progress` or `done`.' }, { name: 'due', type: 'date', description: 'A new due date.' }],
    task.replace('"open"', '"done"')),
  endpoint('tasks-delete', 'Tasks', 'Delete', 'Delete a task', 'Removes a task. It can be restored for 30 days.', 'DELETE', '/v1/tasks/task_8fK2',
    request('DELETE', '/v1/tasks/task_8fK2', 'tasks.delete'), [{ name: 'id', type: 'string', required: true, description: 'Id of the task, in the path.' }],
    '{\n  "id": "task_8fK2",\n  "object": "task",\n  "deleted": true\n}'),
  endpoint('projects-list', 'Projects', 'List', 'List projects', 'Returns the projects in the workspace, newest first.', 'GET', '/v1/projects',
    request('GET', '/v1/projects', 'projects.list'), [{ name: 'limit', type: 'integer', description: 'From 1 to 100. Defaults to 20.' }, { name: 'starting_after', type: 'string', description: 'Id of the last project on the previous page.' }],
    '{\n  "object": "list",\n  "data": [{ "id": "proj_41", "name": "Spring launch" }],\n  "has_more": false\n}'),
  endpoint('projects-create', 'Projects', 'Create', 'Create a project', 'Starts an empty project.', 'POST', '/v1/projects',
    request('POST', '/v1/projects', 'projects.create', [['name', '"Spring launch"'], ['visibility', 'team']]),
    [{ name: 'name', type: 'string', required: true, description: 'Up to 80 characters.' }, { name: 'visibility', type: 'string', description: '`team` or `private`. Defaults to `team`.' }],
    '{\n  "id": "proj_41",\n  "object": "project",\n  "name": "Spring launch",\n  "visibility": "team"\n}'),
  {
    id: 'sdk-node', group: 'SDKs', title: 'TypeScript', summary: 'A typed client for Node 20 and later.',
    sections: [
      { id: 'setup', title: 'Set up', blocks: [{ kind: 'code', samples: [{ label: 'TypeScript', language: 'ts', code: 'import { Northline } from "@northline/sdk"\n\nconst northline = new Northline(process.env.NORTHLINE_KEY, {\n  version: "{version}",\n  maxRetries: 2,\n})' }] }] },
      { id: 'errors', title: 'Handle errors', blocks: [text('Every failed call throws `NorthlineError` with `type`, `param` and `message`.')] },
    ],
  },
  {
    id: 'sdk-python', group: 'SDKs', title: 'Python', summary: 'A client for Python 3.10 and later.',
    sections: [
      { id: 'setup', title: 'Set up', blocks: [{ kind: 'code', samples: [{ label: 'Python', language: 'python', code: 'from northline import Northline\n\nnorthline = Northline(\n    os.environ["NORTHLINE_KEY"],\n    version="{version}",\n    max_retries=2,\n)' }] }] },
      { id: 'errors', title: 'Handle errors', blocks: [text('Every failed call raises `NorthlineError` with `type`, `param` and `message`.')] },
    ],
  },
]

/** The page as Markdown, for copying into an editor or an assistant. */
export function toMarkdown(page: DocsPage, version: string) {
  const fits = (v?: string[]) => !v || v.includes(version)
  const fill = (code: string) => code.split('{version}').join(version)
  const block = (b: DocsBlock): string => {
    if (b.kind === 'text') return b.text
    if (b.kind === 'list') return b.items.map((item, i) => `${b.ordered ? `${i + 1}.` : '-'} ${item}`).join('\n')
    if (b.kind === 'code') return b.samples.map((sample) => `${sample.label}\n\n\`\`\`${sample.language ?? ''}\n${fill(sample.code)}\n\`\`\``).join('\n\n')
    if (b.kind === 'params') return b.items.filter((p) => fits(p.versions)).map((p) => `- \`${p.name}\` (${p.type}${p.required ? ', required' : ''}): ${p.description}`).join('\n')
    return `> ${b.title}. ${b.text}`
  }
  return [
    `# ${page.title}`, page.summary, page.method ? `\`${page.method} ${page.path}\`` : '',
    ...page.sections.filter((s) => fits(s.versions)).flatMap((s) => [`## ${s.title}`, ...s.blocks.filter((b) => fits(b.versions)).map(block)]),
  ].filter(Boolean).join('\n\n')
}
