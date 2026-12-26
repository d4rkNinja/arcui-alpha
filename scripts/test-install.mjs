// Installs items into clean Vite projects (our CLI, then the official shadcn CLI) and a Next.js app, and builds each.
//   npm run test:install
import { execFileSync, spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { root } from '../cli/registry.mjs'

const work = mkdtempSync(path.join(tmpdir(), 'ui-system-install-'))
const run = (command, cwd) => {
  console.log(`> ${command}`)
  execFileSync(command, { cwd, stdio: 'inherit', shell: true })
}
const items = ['button', 'dialog', 'sankey-chart', 'line-chart', 'kanban', 'analytics-dashboard']

function scaffold(name) {
  run(`npm create vite@latest ${name} -- --template react-ts --no-interactive --no-immediate`, work)
  const dir = path.join(work, name)
  run('npm install --no-audit --no-fund', dir)
  return dir
}

function writeApp(dir) {
  writeFileSync(path.join(dir, 'src/App.tsx'), `import { ThemeProvider } from './components/ui-system/design-system/themes/theme-provider'
import { Button } from './components/ui-system/components/actions/button/button'
import { SankeyChart } from './components/ui-system/components/charts/sankey-chart/sankey-chart'
import { Kanban } from './components/ui-system/components/data-display/kanban/kanban'
import { AnalyticsDashboard } from './components/ui-system/screens/analytics-dashboard'
import { SaasApp } from './components/ui-system/templates/saas-app'

export default function App() {
  return (
    <ThemeProvider>
      <Button>Installed</Button>
      <SankeyChart />
      <Kanban />
      <AnalyticsDashboard />
      <SaasApp brand={{ name: 'Clean install', accent: 'green' }} />
    </ThemeProvider>
  )
}
`)
}

// Static server for the built registry.
const server = createServer((req, res) => {
  const file = path.join(root, 'public/r', path.basename(req.url ?? ''))
  if (!existsSync(file)) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': 'application/json' }).end(readFileSync(file))
})

const runAsync = (command, cwd) =>
  new Promise((resolve, reject) => {
    console.log(`> ${command}`)
    spawn(command, { cwd, stdio: 'inherit', shell: true }).on('exit', (code) => (code ? reject(new Error(`${command} exited ${code}`)) : resolve()))
  })

try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const registry = `http://127.0.0.1:${server.address().port}`

  // 1. Our CLI.
  const viaCli = scaffold('via-cli')
  run(`node "${path.join(root, 'cli/index.mjs')}" init --template saas-app --registry ${registry}`, viaCli)
  run(`node "${path.join(root, 'cli/index.mjs')}" add ${items.join(' ')}`, viaCli)
  writeApp(viaCli)
  run('npm run build', viaCli)

  // 2. The official shadcn CLI against the served registry.
  const viaShadcn = scaffold('via-shadcn')
  const tsconfig = path.join(viaShadcn, 'tsconfig.json')
  const config = readFileSync(tsconfig, 'utf8').replace('"files": [],', '"files": [],\n  "compilerOptions": { "paths": { "@/*": ["./src/*"] } },')
  writeFileSync(tsconfig, config)
  writeFileSync(path.join(viaShadcn, 'components.json'), JSON.stringify({
    $schema: 'https://ui.shadcn.com/schema.json', style: 'new-york', rsc: false, tsx: true,
    tailwind: { config: '', css: 'src/index.css', baseColor: 'neutral', cssVariables: true },
    aliases: { components: '@/components', utils: '@/lib/utils', ui: '@/components/ui', lib: '@/lib', hooks: '@/hooks' },
    registries: { '@ui-system': `${registry}/{name}.json` },
  }, null, 2))
  const wanted = [...items, 'theme-provider', 'saas-app'].map((n) => `@ui-system/${n}`).join(' ')
  await runAsync(`npx --yes shadcn@latest add ${wanted} --yes`, viaShadcn)
  if (!existsSync(path.join(viaShadcn, 'src/components/ui-system/components/actions/button/button.tsx'))) throw new Error('shadcn did not write to the expected location')
  writeApp(viaShadcn)
  run('npm run build', viaShadcn)

  // 3. Next.js App Router with React Server Components.
  run('npm create next-app@latest via-next -- --ts --app --src-dir --no-tailwind --no-eslint --no-react-compiler --use-npm --import-alias "@/*" --yes', work)
  const viaNext = path.join(work, 'via-next')
  run(`node "${path.join(root, 'cli/index.mjs')}" init --template saas-app --registry ${registry}`, viaNext)
  run(`node "${path.join(root, 'cli/index.mjs')}" add ${items.join(' ')} file-manager`, viaNext)
  run(`node "${path.join(root, 'cli/index.mjs')}" tokens`, viaNext)
  writeFileSync(path.join(viaNext, 'src/app/providers.tsx'), `'use client'
import { ThemeProvider } from '../components/ui-system/design-system/themes/theme-provider'
export function Providers({ children }: { children: React.ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>
}
`)
  writeFileSync(path.join(viaNext, 'src/app/page.tsx'), `import { Providers } from './providers'
import { Button } from '../components/ui-system/components/actions/button/button'
import { SankeyChart } from '../components/ui-system/components/charts/sankey-chart/sankey-chart'
import { Kanban } from '../components/ui-system/components/data-display/kanban/kanban'
import { AnalyticsDashboard } from '../components/ui-system/screens/analytics-dashboard'
import { FileManager } from '../components/ui-system/blocks/files/file-manager'
import { SaasApp } from '../components/ui-system/templates/saas-app'

export default function Page() {
  return (
    <Providers>
      <Button>Installed</Button>
      <SankeyChart />
      <Kanban />
      <FileManager />
      <AnalyticsDashboard />
      <SaasApp />
    </Providers>
  )
}
`)
  run('npm run build', viaNext)

  const count = (dir) => readdirSync(path.join(dir, 'src/components/ui-system'), { recursive: true }).length
  console.log(`\nINSTALL TEST PASSED. cli: ${count(viaCli)} entries, shadcn: ${count(viaShadcn)} entries`)
} finally {
  server.close()
  if (!process.env.KEEP_INSTALL_TEST) rmSync(work, { recursive: true, force: true })
  else console.log(`kept ${work}`)
}
