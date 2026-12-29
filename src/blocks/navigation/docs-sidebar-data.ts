export type DocSection = {
  heading: string
  /** Text between backticks is set as inline code. */
  paragraphs: string[]
  code?: { filename: string; language: string; code: string }
}
export type DocPage = { description: string; sections: DocSection[] }
export type DocGroup = { title: string; pages: { id: string; title: string; headings: string[]; content?: DocPage }[] }

const page = (id: string, title: string, description: string, sections: DocSection[]) => ({ id, title, headings: sections.map((s) => s.heading), content: { description, sections } })
const s = (heading: string, paragraphs: string[], code?: DocSection['code']): DocSection => ({ heading, paragraphs, code })

/** Sample documentation for an imaginary product API. */
export const sampleDocs: DocGroup[] = [
  {
    title: 'Getting started',
    pages: [
      page('quickstart', 'Quickstart', 'Create a key, send your first request and read the response.', [
        s('Create an API key', ['Open Settings, then API keys. A test key starts with `nl_test_` and never touches live data.']),
        s('Send a request', ['Every request is JSON over HTTPS. Pass the key in the `Authorization` header.'], { filename: 'Terminal', language: 'bash', code: 'curl https://api.northline.example/v1/projects \\\n  -H "Authorization: Bearer $NORTHLINE_KEY"' }),
        s('Read the response', ['Lists return `data` and a `next_cursor`. The cursor is `null` on the last page.']),
      ]),
      page('authentication', 'Authentication', 'Keys, scopes and how to rotate them without downtime.', [
        s('Key types', ['Secret keys belong on your server. Publishable keys can only create checkout sessions.']),
        s('Rotate a key', ['A rolled key keeps working for 24 hours, so you can deploy the new one first.']),
      ]),
    ],
  },
  {
    title: 'Projects',
    pages: [
      page('create-project', 'Create a project', 'Add a project with an owner and a due date.', [
        s('Request body', ['`name` is required. `owner_id` defaults to the member who owns the key.'], { filename: 'create.ts', language: 'ts', code: "const project = await northline.projects.create({\n  name: 'Billing migration',\n  due: '2026-06-14',\n})" }),
        s('Errors', ['A duplicate name returns `409` with the existing project id.']),
      ]),
      page('list-projects', 'List projects', 'Page through projects and filter by status.', [
        s('Filters', ['Pass `status=active` or `status=archived`. Results are newest first.']),
        s('Pagination', ['Request up to 100 items with `limit`, then send `next_cursor` as `after`.']),
      ]),
    ],
  },
  {
    title: 'Webhooks',
    pages: [
      page('events', 'Events', 'The events Northline sends and when each one fires.', [
        s('Event names', ['Events read as `resource.action`, such as `invoice.paid` or `project.archived`.']),
        s('Delivery order', ['Events can arrive out of order. Compare `created_at` before overwriting state.']),
      ]),
      page('verify-signatures', 'Verify signatures', 'Check that Northline sent a request and that its body is unchanged.', [
        s('How signing works', ['Each request carries a `Northline-Signature` header with a timestamp and an HMAC-SHA256 signature. The signature covers the timestamp and the raw request body.'], { filename: 'Request header', language: 'http', code: 'Northline-Signature: t=1781431200,v1=5257a869e7ecebeda32affa62cdca3fa' }),
        s('Find your signing secret', ['Each endpoint has its own secret that starts with `whsec_`. You will find it under Developers, then Webhooks, in the endpoint details.', 'A rolled secret keeps the previous one valid for 24 hours, so events sent during a deploy still verify.']),
        s('Verify with the SDK', ['Pass the raw body, not parsed JSON. Parsing and serializing again changes the whitespace, and the signature no longer matches.'], { filename: 'webhook.ts', language: 'ts', code: "const event = northline.webhooks.verify(\n  rawBody,\n  request.headers['northline-signature'],\n  process.env.NORTHLINE_WEBHOOK_SECRET,\n)" }),
        s('Reject old requests', ['The SDK refuses timestamps older than five minutes. This stops someone replaying a captured request.']),
      ]),
      page('retries', 'Retries', 'What happens when your endpoint does not answer with a 2xx.', [
        s('Schedule', ['A failed delivery is retried 8 times over 24 hours, with a longer wait each time.']),
        s('Replay by hand', ['Open the delivery in the dashboard and choose Replay. The event id stays the same.']),
      ]),
    ],
  },
  {
    title: 'Billing',
    pages: [
      page('invoices', 'Invoices', 'Read invoices and follow their status.', [
        s('Statuses', ['An invoice moves from `draft` to `open`, then to `paid` or `void`.']),
        s('Amounts', ['Amounts are integers in the smallest unit of the currency.']),
      ]),
      page('usage-records', 'Usage records', 'Report metered usage before the period closes.', [
        s('Send a record', ['Send `quantity` with a `timestamp` inside the open period.']),
        s('Idempotency', ['Repeat a request with the same `Idempotency-Key` and it is counted once.']),
      ]),
    ],
  },
  {
    title: 'Reference',
    pages: [
      page('errors', 'Errors', 'Error shape and the codes worth handling.', [
        s('Shape', ['Errors return `type`, `code` and a `message` written for developers.']),
        s('Rate limits', ['A `429` includes `Retry-After` in seconds. Wait that long before retrying.']),
      ]),
    ],
  },
]
