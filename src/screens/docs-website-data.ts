/** Sample content for the docs site: a fictional payments API called Ferry. Replace it with your own pages. */

export type DocsMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
export type DocsLanguage = 'curl' | 'typescript' | 'python' | 'json' | 'bash'

export type DocsBlock =
  | { type: 'heading'; id: string; text: string; level?: 2 | 3 }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'callout'; tone: 'note' | 'warning' | 'tip'; title?: string; text: string }
  | { type: 'code'; samples: Partial<Record<DocsLanguage, string>>; highlight?: number[] | Partial<Record<DocsLanguage, number[]>> }
  | { type: 'params'; items: { name: string; type: string; required?: boolean; description: string }[] }

export interface DocsPage {
  /** Unique id, used by inline links as [label](page-id#heading-id). */
  id: string
  /** Title in the article, breadcrumbs and search. */
  title: string
  /** A shorter sidebar label. */
  navLabel?: string
  /** The lede under the title and the search description. */
  description: string
  /** ISO date of the last edit. */
  updated: string
  /** Who made the last edit. */
  updatedBy?: { name: string }
  /** API reference pages: method, path and facts. */
  endpoint?: { method: DocsMethod; path: string; rateLimit?: string; idempotent?: boolean; auth?: string }
  /** The version that introduced the page. Older versions hide it. */
  addedIn?: string
  /** Path of the source file, joined with the product repo for the edit link. */
  source?: string
  /** Content blocks. */
  blocks: DocsBlock[]
  /** Nested pages. */
  children?: DocsPage[]
}

export interface DocsSection {
  id: string
  /** Short sentence case label. */
  label: string
  pages: DocsPage[]
}

export interface DocsVersion {
  id: string
  label: string
  detail?: string
}

export interface DocsProduct {
  name: string
  baseUrl?: string
  repo?: string
  /** One line status for the sidebar footer. */
  status?: string
}

const updatedBy = { name: 'Maya Chen' }

const simple = (id: string, title: string, description: string, body: string[], extra: Partial<DocsPage> = {}): DocsPage => {
  const { blocks: more = [], ...rest } = extra
  return {
    id, title, description, updated: '2026-11-04', updatedBy, source: `docs/${id}.mdx`,
    blocks: [{ type: 'heading', id: 'overview', text: 'Overview' }, ...body.map((text) => ({ type: 'paragraph' as const, text })), ...more],
    ...rest,
  }
}

const endpoint = (id: string, title: string, navLabel: string, method: DocsMethod, path: string, description: string, extra: Partial<DocsPage> = {}): DocsPage =>
  simple(id, title, description, [`This endpoint ${description.charAt(0).toLowerCase()}${description.slice(1)}`], {
    navLabel,
    endpoint: { method, path, rateLimit: '100 per second', auth: 'Secret or restricted key' },
    ...extra,
  })

export const sampleVersions: DocsVersion[] = [
  { id: '2026-09-01', label: '2026-09-01', detail: 'Latest' },
  { id: '2025-04-15', label: '2025-04-15' },
  { id: '2024-11-20', label: '2024-11-20' },
]

export const sampleProduct: DocsProduct = {
  name: 'Ferry',
  baseUrl: 'https://api.ferry.dev',
  repo: 'https://github.com/ferry-dev/docs',
  status: 'All systems operational',
}

const createPayment: DocsPage = {
  id: 'create-payment',
  title: 'Create a payment',
  navLabel: 'Create',
  description: "Charges a customer's saved payment method or a token from Ferry Elements.",
  updated: '2026-11-04',
  updatedBy,
  source: 'docs/api/payments/create.mdx',
  endpoint: { method: 'POST', path: '/v1/payments', rateLimit: '100 per second', idempotent: true, auth: 'Secret or restricted key' },
  blocks: [
    { type: 'heading', id: 'request', text: 'Request' },
    {
      type: 'code',
      highlight: { curl: [5, 6], typescript: [4], python: [4] },
      samples: {
        curl: 'curl https://api.ferry.dev/v1/payments \\\n  -u sk_test_ferry_8Hq2nV0xK4mZ: \\\n  -H "Ferry-Version: {{version}}" \\\n  -H "Idempotency-Key: 7f3c1e2a-order-4821" \\\n  -d amount=4200 \\\n  -d currency=eur \\\n  -d customer=cus_Q8nV2kPz \\\n  -d "description=Order 4821"',
        typescript: "import Ferry from '@ferry/node'\n\nconst ferry = new Ferry(process.env.FERRY_SECRET_KEY, { version: '{{version}}' })\nconst payment = await ferry.payments.create(\n  { amount: 4200, currency: 'eur', customer: 'cus_Q8nV2kPz', description: 'Order 4821' },\n  { idempotencyKey: '7f3c1e2a-order-4821' },\n)\n\nconsole.log(payment.status)",
        python: "import os\nimport ferry\n\nclient = ferry.Client(os.environ['FERRY_SECRET_KEY'], version='{{version}}')\npayment = client.payments.create(\n    amount=4200, currency='eur', customer='cus_Q8nV2kPz', description='Order 4821',\n    idempotency_key='7f3c1e2a-order-4821',\n)\n\nprint(payment.status)",
      },
    },
    { type: 'callout', tone: 'note', text: 'Reuse the same `Idempotency-Key` when [retrying a request](idempotent-requests#retries).' },
    { type: 'heading', id: 'parameters', text: 'Parameters' },
    {
      type: 'params',
      items: [
        { name: 'amount', type: 'integer', required: true, description: 'Amount in the smallest currency unit, such as `4200` for €42.00. Minimum `50`.' },
        { name: 'currency', type: 'string', required: true, description: 'Three letter ISO code in lowercase, such as `eur` or `usd`.' },
        { name: 'customer', type: 'string', description: 'The customer to charge. Required unless you pass `source`.' },
        { name: 'source', type: 'string', description: 'A token from Ferry Elements. Use it for a payment method that is not saved yet.' },
        { name: 'description', type: 'string', description: 'Shown on the receipt and in the dashboard. Up to 200 characters.' },
        { name: 'metadata', type: 'object', description: 'Up to 20 key value pairs for your own records. Ferry never reads them.' },
      ],
    },
    { type: 'heading', id: 'response', text: 'Response' },
    { type: 'paragraph', text: 'A successful call returns the payment with `status` set to `succeeded`, or `requires_action` when the bank asks for extra checks.' },
    {
      type: 'code',
      samples: { json: '{\n  "id": "pay_1QxA9Zk2",\n  "object": "payment",\n  "amount": 4200,\n  "currency": "eur",\n  "customer": "cus_Q8nV2kPz",\n  "status": "succeeded",\n  "created": 1793193600\n}' },
    },
  ],
}

const retrievePayment = endpoint('retrieve-payment', 'Retrieve a payment', 'Retrieve', 'GET', '/v1/payments/{id}', 'Returns a payment you created earlier.')
const refundPayment = endpoint('refund-payment', 'Refund a payment', 'Refund', 'POST', '/v1/payments/{id}/refund', 'Returns all or part of a payment to the customer.', { addedIn: '2026-09-01' })

export const sampleSections: DocsSection[] = [
  {
    id: 'getting-started',
    label: 'Getting started',
    pages: [
      simple('introduction', 'Introduction', 'What Ferry is and how its API is organised.', ['Ferry is a payments API for teams that charge customers in more than one currency. Every request is a JSON call over HTTPS and every write can be retried safely.', 'This site is sample documentation for a fictional product, built to show the docs layout.']),
      simple('quickstart', 'Quickstart', 'Charge a test card in five minutes.', ['Create a test key in the dashboard, then send the request from [Create a payment](create-payment#request). Test keys never move real money.']),
      simple('authentication', 'Authentication', 'Authenticate with a secret or restricted key.', ['Send your key as the basic auth username, with an empty password. Restricted keys limit what a key can do, so use one per service.']),
      simple('errors', 'Errors', 'How Ferry reports failures.', ['Errors use standard HTTP status codes and a JSON body with a `code` and a human readable `message`.'], {
        blocks: [{ type: 'list', items: ['`400` means a parameter is missing or invalid.', '`401` means the key is wrong or revoked.', '`429` means you sent too many requests. Back off and retry.'] }],
      }),
    ],
  },
  {
    id: 'guides',
    label: 'Guides',
    pages: [
      simple('accept-payment', 'Accept a payment', 'Take a card payment from checkout to receipt.', ['Collect the card with Ferry Elements, send the token to your server, then call [Create a payment](create-payment).']),
      {
        ...simple('webhooks', 'Webhooks', 'Receive events when something changes.', ['Ferry sends a signed POST request to your endpoint for every event. Respond with a `2xx` status within 10 seconds.']),
        children: [
          simple('webhook-signatures', 'Verify signatures', 'Check that an event came from Ferry.', ['Compute an HMAC of the raw body with your signing secret and compare it with the `Ferry-Signature` header.']),
          simple('webhook-retries', 'Retries and ordering', 'What happens when your endpoint is down.', ['Failed deliveries retry for three days with growing gaps. Events can arrive out of order, so read the `created` field.']),
        ],
      },
      simple('idempotent-requests', 'Idempotent requests', 'Retry writes without charging twice.', ['Send an `Idempotency-Key` header with any POST request. Ferry stores the first result for 24 hours and returns it for repeats.'], {
        blocks: [{ type: 'heading', id: 'retries', text: 'Retries' }, { type: 'paragraph', text: 'Retry network errors and `5xx` responses with the same key. Do not reuse a key with different parameters.' }],
      }),
      simple('testing', 'Testing', 'Test cards, test clocks and failure modes.', ['Use `4242 4242 4242 4242` for a payment that succeeds and `4000 0000 0000 0002` for one that is declined.']),
    ],
  },
  {
    id: 'api',
    label: 'API reference',
    pages: [
      {
        ...simple('payments', 'Payments', 'Create, retrieve and refund payments.', ['A payment charges a customer once. Refunds are separate objects that point back to the payment.']),
        children: [createPayment, retrievePayment, refundPayment],
      },
      { ...simple('payouts', 'Payouts', 'Move your balance to a bank account.', ['Payouts run on your schedule. Each one lists the payments it settles.']), children: [endpoint('list-payouts', 'List payouts', 'List', 'GET', '/v1/payouts', 'Returns your payouts, newest first.')] },
      { ...simple('events', 'Events', 'Everything that happened in your account.', ['Events are the record behind webhooks. Keep them for 30 days.']), children: [endpoint('list-events', 'List events', 'List', 'GET', '/v1/events', 'Returns events from the last 30 days.')] },
    ],
  },
  {
    id: 'sdks',
    label: 'SDKs',
    pages: [
      simple('node-sdk', 'Node.js', 'The official Node.js library.', ['Install with `npm install @ferry/node`. The library works in Node 20 and later and in edge runtimes.']),
      simple('python-sdk', 'Python', 'The official Python library.', ['Install with `pip install ferry`. Both a sync and an async client are included.']),
    ],
  },
]
