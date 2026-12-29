/** Demo scene: the two snippets a webhook guide needs, an install command and the handler. */
import { CodeBlock } from '../../components/data-display/code-block/code-block'
import s from './code-block.module.css'

const install = [
  { label: 'npm', code: 'npm install @northwind/webhooks', language: 'bash' },
  { label: 'pnpm', code: 'pnpm add @northwind/webhooks', language: 'bash' },
  { label: 'yarn', code: 'yarn add @northwind/webhooks', language: 'bash' },
  { label: 'bun', code: 'bun add @northwind/webhooks', language: 'bash' },
]

const handler = `import { verify } from '@northwind/webhooks'

export async function POST(request: Request) {
  const body = await request.text()
  const signature = request.headers.get('x-signature') ?? ''
  const event = verify(body, signature, process.env.WEBHOOK_SECRET!)

  if (event.type === 'invoice.paid') {
    await markPaid(event.data.invoiceId)
  }

  // Answer fast and do slow work in a queue.
  return new Response(null, { status: 204 })
}`

export function CodeBlockDemo() {
  return (
    <div className={s.scene}>
      <header>
        <h2 className={s.title}>Receive payment events</h2>
        <p className={s.sub}>Sample integration guide</p>
      </header>
      <CodeBlock tabs={install} />
      <CodeBlock code={handler} filename="app/api/webhooks/route.ts" language="ts" lineNumbers highlightLines={[6]} maxLines={9} />
    </div>
  )
}
