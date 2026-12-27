/** Sample content for the docs site: the booking API of the fictional Hollowbrook Tramway Museum. Replace it with your own pages. */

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

const updatedBy = { name: 'Tove Lindqvist' }

const simple = (id: string, title: string, description: string, body: string[], extra: Partial<DocsPage> = {}): DocsPage => {
  const { blocks: more = [], ...rest } = extra
  return {
    id, title, description, updated: '2026-11-04', updatedBy, source: `handbook/${id}.mdx`,
    blocks: [{ type: 'heading', id: 'overview', text: 'Overview' }, ...body.map((text) => ({ type: 'paragraph' as const, text })), ...more],
    ...rest,
  }
}

const endpoint = (id: string, title: string, navLabel: string, method: DocsMethod, path: string, description: string, extra: Partial<DocsPage> = {}): DocsPage =>
  simple(id, title, description, [`This call ${description.charAt(0).toLowerCase()}${description.slice(1)}`], {
    navLabel,
    endpoint: { method, path, rateLimit: 'Up to 20 calls a second', auth: 'Line key, full or limited' },
    ...extra,
  })

export const sampleVersions: DocsVersion[] = [
  { id: '2026-10', label: 'Autumn 2026', detail: 'Current' },
  { id: '2025-05', label: 'Spring 2025' },
  { id: '2024-12', label: 'Winter 2024' },
]

export const sampleProduct: DocsProduct = {
  name: 'Hollowbrook Line',
  baseUrl: 'https://api.hollowbrook-trams.example',
  repo: 'https://handbook.hollowbrook-trams.example/source',
  status: 'Timetable feed is up to date',
}

const createBooking: DocsPage = {
  id: 'create-booking',
  title: 'Create a booking',
  navLabel: 'Create',
  description: 'Reserves seats for a group on one scheduled run of the heritage line.',
  updated: '2026-11-04',
  updatedBy,
  source: 'handbook/api/bookings/create.mdx',
  endpoint: { method: 'POST', path: '/v1/bookings', rateLimit: 'Up to 20 calls a second', idempotent: true, auth: 'Line key, full or limited' },
  blocks: [
    { type: 'heading', id: 'request', text: 'Request' },
    {
      type: 'code',
      highlight: { curl: [5, 6], typescript: [5], python: [6] },
      samples: {
        curl: 'curl https://api.hollowbrook-trams.example/v1/bookings \\\n  -u hk_test_Lq7vR2mZ: \\\n  -H "Hollowbrook-Revision: {{version}}" \\\n  -H "Repeat-Token: rt-choir-1128" \\\n  -d run=run_winter_1128 \\\n  -d seats=8 \\\n  -d "contact=office@marlowe-choir.example"',
        typescript: "import { Hollowbrook } from '@hollowbrook/client'\n\nconst line = new Hollowbrook(process.env.HOLLOWBROOK_KEY, { revision: '{{version}}' })\nconst booking = await line.bookings.create(\n  { run: 'run_winter_1128', seats: 8, contact: 'office@marlowe-choir.example' },\n  { repeatToken: 'rt-choir-1128' },\n)\n\nconsole.log(booking.status)",
        python: "import os\nimport hollowbrook\n\nline = hollowbrook.Client(os.environ['HOLLOWBROOK_KEY'], revision='{{version}}')\nbooking = line.bookings.create(\n    run='run_winter_1128', seats=8, contact='office@marlowe-choir.example',\n    repeat_token='rt-choir-1128',\n)\n\nprint(booking.status)",
      },
    },
    { type: 'callout', tone: 'note', text: 'Resend the same `Repeat-Token` when you [try a booking again](safe-retries#retries) so the choir is never seated twice.' },
    { type: 'heading', id: 'parameters', text: 'Parameters' },
    {
      type: 'params',
      items: [
        { name: 'run', type: 'string', required: true, description: 'The scheduled run to board, such as `run_winter_1128`. List runs with [the runs call](list-runs).' },
        { name: 'seats', type: 'integer', required: true, description: 'Seats to hold, from `1` to `12`. Larger groups book a charter instead.' },
        { name: 'contact', type: 'string', required: true, description: 'Where the confirmation goes. Use the organiser, not each traveller.' },
        { name: 'pass', type: 'string', description: 'A pass code that discounts the fare. The booking fails if the pass has expired.' },
        { name: 'note', type: 'string', description: 'Shown to the conductor on the day. Up to 200 characters.' },
        { name: 'metadata', type: 'object', description: 'Up to 20 key value pairs for your own records. The line never reads them.' },
      ],
    },
    { type: 'heading', id: 'response', text: 'Response' },
    { type: 'paragraph', text: 'A successful call returns the booking with `status` set to `held`, or `waitlisted` when the run is full.' },
    {
      type: 'code',
      samples: { json: '{\n  "id": "bk_4Rt9Lw02",\n  "object": "booking",\n  "run": "run_winter_1128",\n  "seats": 8,\n  "contact": "office@marlowe-choir.example",\n  "status": "held",\n  "created": 1795824000\n}' },
    },
  ],
}

const retrieveBooking = endpoint('retrieve-booking', 'Retrieve a booking', 'Retrieve', 'GET', '/v1/bookings/{id}', 'Returns a booking you created earlier.')
const releaseBooking = endpoint('release-booking', 'Release a booking', 'Release', 'POST', '/v1/bookings/{id}/release', 'Gives some or all of the held seats back to the run.', { addedIn: '2026-10' })

export const sampleSections: DocsSection[] = [
  {
    id: 'getting-started',
    label: 'Getting started',
    pages: [
      simple('introduction', 'Introduction', 'What the Hollowbrook Line API does and how it is laid out.', ['The Hollowbrook Line API lets schools, clubs and tour operators hold seats on the museum tram. Every request is a JSON call over HTTPS and every write can be retried safely.', 'This site is sample documentation for a fictional museum, built to show the docs layout.']),
      simple('quickstart', 'Quickstart', 'Hold your first seats in five minutes.', ['Create a test key in the organiser portal, then send the request from [Create a booking](create-booking#request). Test keys never hold real seats.']),
      simple('authentication', 'Authentication', 'Prove who is calling with a server key.', ['Send your key as the basic auth username and leave the password empty. A scoped key can only do what you allow, so give each service its own.']),
      simple('errors', 'Errors', 'How the line reports a failed call.', ['Errors use standard HTTP status codes and a JSON body with a `code` and a plain `message`.'], {
        blocks: [{ type: 'list', items: ['`400` means a parameter is missing or invalid.', '`401` means the key is wrong or has been withdrawn.', '`429` means you sent calls too quickly. Wait and try again.'] }],
      }),
    ],
  },
  {
    id: 'guides',
    label: 'Guides',
    pages: [
      simple('group-visit', 'Plan a group visit', 'Take a school party from first enquiry to the platform.', ['Check the runs for your date, hold the seats, then confirm with the organiser. See [Create a booking](create-booking) for the call.']),
      {
        ...simple('run-notices', 'Run notices', 'Hear about delays and cancellations as they happen.', ['The line sends a signed POST request to your address for every notice. Answer with a `2xx` status within 10 seconds.']),
        children: [
          simple('notice-signatures', 'Check a signature', 'Confirm that a notice came from the depot.', ['Compute an HMAC of the raw body with your signing secret and compare it with the `Hollowbrook-Signature` header.']),
          simple('notice-retries', 'Retries and order', 'What happens when your address is down.', ['Failed notices are retried for three days with growing gaps. Notices can arrive out of order, so read the `created` field.']),
        ],
      },
      simple('safe-retries', 'Safe retries', 'Try a booking again without holding seats twice.', ['Send a `Repeat-Token` header with any POST request. The line stores the first result for 24 hours and returns it for repeats.'], {
        blocks: [{ type: 'heading', id: 'retries', text: 'Retries' }, { type: 'paragraph', text: 'Retry network errors and `5xx` responses with the same key. Never reuse a key with different parameters.' }],
      }),
      simple('test-mode', 'Test mode', 'Practice runs, test passes and failure modes.', ['Use run `run_test_open` for a booking that succeeds and `run_test_full` for one that is waitlisted.']),
    ],
  },
  {
    id: 'api',
    label: 'API reference',
    pages: [
      {
        ...simple('bookings', 'Bookings', 'Create, retrieve and release bookings.', ['A booking holds seats for one group on one run. Releasing seats is a separate call that points back to the booking.']),
        children: [createBooking, retrieveBooking, releaseBooking],
      },
      { ...simple('runs', 'Runs', 'See what is scheduled and how full it is.', ['Each run is one trip along the line. A run lists its departure, its capacity and the seats left.']), children: [endpoint('list-runs', 'List runs', 'List', 'GET', '/v1/runs', 'Returns upcoming runs, soonest first.')] },
      { ...simple('passes', 'Passes', 'Season and group passes that discount a fare.', ['Passes are issued by the museum office. Keep them for the term they cover.']), children: [endpoint('list-passes', 'List passes', 'List', 'GET', '/v1/passes', 'Returns the passes on your account.')] },
    ],
  },
  {
    id: 'clients',
    label: 'Clients',
    pages: [
      simple('script-client', 'TypeScript client', 'The official TypeScript library.', ['Install the `@hollowbrook/client` package. It runs on a server and in edge workers, and it ships with its own types.']),
      simple('python-client', 'Python client', 'The official Python library.', ['Install the `hollowbrook` package. A sync and an async client are both included.']),
    ],
  },
]
