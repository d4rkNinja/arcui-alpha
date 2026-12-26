'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, Copy, KeyRound, Loader2, Package, Rocket } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx, seeded } from '../../../utilities/cx'
import styles from './quickstart.module.css'

export type QuickstartPackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun'
export type QuickstartStep = 'install' | 'key' | 'code'

export interface QuickstartFramework {
  id: string
  label: string
  /** Packages for a package manager install, or a file and code for a CDN tag. */
  install: { packages: string } | { file: string; code: string }
  /** Where the API key goes. Write {{key}} for the key. */
  key: { file: string; code: string }
  /** The code that ships. Write {{key}} for the key if it is needed. */
  code: { file: string; code: string }
}

export interface QuickstartProps {
  /** Card title. */
  title?: ReactNode
  /** One line under the title. */
  description?: ReactNode
  /** Muted label at the top right, such as the SDK version. */
  version?: ReactNode
  /** One entry per tab. */
  frameworks?: QuickstartFramework[]
  /** Controls the selected framework id. */
  framework?: string
  /** Framework selected on mount when uncontrolled. */
  defaultFramework?: string
  /** Called when someone picks another framework tab. */
  onFrameworkChange?: (id: string) => void
  /** Controls the package manager used in step 1. */
  packageManager?: QuickstartPackageManager
  /** Package manager selected on mount when uncontrolled. */
  defaultPackageManager?: QuickstartPackageManager
  /** Called when the package manager changes. */
  onPackageManagerChange?: (id: QuickstartPackageManager) => void
  /** Controlled key. When set, the snippets show it and the Generate key button is hidden. */
  apiKey?: string
  /** Shown, tinted, wherever {{key}} appears until a key exists. */
  keyPlaceholder?: string
  /** Creates a real key. Resolve with the key; reject to show the error state. Simulated when left out. */
  generateKey?: (signal: AbortSignal) => Promise<string>
  /** Called with each new key. */
  onKeyGenerated?: (key: string) => void
  /** Called after a copy with the exact clipboard text. */
  onCopy?: (step: QuickstartStep, value: string) => void
  /** Extra class on the card. */
  className?: string
}

export const sampleFrameworks: QuickstartFramework[] = [
  {
    id: 'next', label: 'Next.js',
    install: { packages: '@lumen/next' },
    key: { file: '.env.local', code: 'NEXT_PUBLIC_LUMEN_KEY={{key}}' },
    code: {
      file: 'app/layout.tsx',
      code: 'import { Lumen } from "@lumen/next";\n\nexport default function RootLayout({ children }) {\n  return (\n    <html lang="en">\n      <body>{children}<Lumen /></body>\n    </html>\n  );\n}',
    },
  },
  {
    id: 'react', label: 'React',
    install: { packages: '@lumen/react' },
    key: { file: '.env', code: 'VITE_LUMEN_KEY={{key}}' },
    code: {
      file: 'src/main.tsx',
      code: 'import { LumenProvider } from "@lumen/react";\n\ncreateRoot(document.getElementById("root")).render(\n  <LumenProvider apiKey={import.meta.env.VITE_LUMEN_KEY}>\n    <App />\n  </LumenProvider>\n);',
    },
  },
  {
    id: 'vue', label: 'Vue',
    install: { packages: '@lumen/vue' },
    key: { file: '.env', code: 'VITE_LUMEN_KEY={{key}}' },
    code: {
      file: 'src/main.ts',
      code: 'import { createApp } from "vue";\nimport { Lumen } from "@lumen/vue";\n\ncreateApp(App)\n  .use(Lumen, { apiKey: import.meta.env.VITE_LUMEN_KEY })\n  .mount("#app");',
    },
  },
  {
    id: 'html', label: 'HTML',
    install: { file: 'index.html', code: '<script src="https://cdn.lumen.example/lumen.js"></script>' },
    key: { file: 'index.html', code: '<script>Lumen.init("{{key}}");</script>' },
    code: {
      file: 'index.html',
      code: '<body>\n  <button id="buy">Buy</button>\n  <script>\n    Lumen.track("page_view");\n  </script>\n</body>',
    },
  },
]

const managers: Array<{ id: QuickstartPackageManager; verb: string }> = [
  { id: 'npm', verb: 'npm install' },
  { id: 'pnpm', verb: 'pnpm add' },
  { id: 'yarn', verb: 'yarn add' },
  { id: 'bun', verb: 'bun add' },
]

/* Generic marks, drawn in currentColor. They are not any vendor's logo. */
const Mark = ({ children }: { children: ReactNode }) => (
  <svg className={styles.mark} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
)
const marks: Record<string, ReactNode> = {
  next: <Mark><circle cx="8" cy="8" r="6.2" /><path d="M6 11V5l4.2 6V5" /></Mark>,
  react: <Mark><ellipse cx="8" cy="8" rx="6.4" ry="2.6" /><ellipse cx="8" cy="8" rx="6.4" ry="2.6" transform="rotate(60 8 8)" /><ellipse cx="8" cy="8" rx="6.4" ry="2.6" transform="rotate(120 8 8)" /></Mark>,
  vue: <Mark><path d="M1.8 3h3.2L8 8.2 11 3h3.2L8 13.6z" /></Mark>,
  html: <Mark><path d="M3 2l.9 10.6L8 14l4.1-1.4L13 2zM5.4 6h5.2M5.6 8.6l2.4.9 2.4-.9" /></Mark>,
  npm: <Mark><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M5.5 11V6h3v5M8.5 6h2" /></Mark>,
  pnpm: <Mark><rect x="2" y="2" width="4" height="4" /><rect x="6" y="6" width="4" height="4" /><rect x="10" y="10" width="4" height="4" /><rect x="10" y="2" width="4" height="4" /><rect x="2" y="10" width="4" height="4" /></Mark>,
  yarn: <Mark><circle cx="8" cy="8" r="6.2" /><path d="M5 6.5c1.5 3 3.5 4 6 4M6 5c0 3 2 5.5 5 6" /></Mark>,
  bun: <Mark><path d="M2.5 8.6C2.5 5.5 5 3 8 3s5.5 2.5 5.5 5.6c0 2.6-2.4 4.4-5.5 4.4s-5.5-1.8-5.5-4.4z" /><path d="M6 9.5c.6.6 1.4.6 2 0M8 9.5c.6.6 1.4.6 2 0" /></Mark>,
}

/* A small regex tokenizer: comments, strings, tags, keywords and capitalized names. */
const token = /(\/\/.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(<\/?[A-Za-z][\w.]*)|\b(import|from|export|default|function|return|const|let|new|await|async)\b|(\b[A-Z][A-Za-z0-9]*\b)/g
const classes = [styles.tComment, styles.tString, styles.tTag, styles.tKeyword, styles.tName]

function highlightLine(line: string, key: number): ReactNode {
  const out: ReactNode[] = []
  let last = 0
  for (const m of line.matchAll(token)) {
    const at = m.index ?? 0
    if (at > last) out.push(line.slice(last, at))
    const group = [1, 2, 3, 4, 5].find((g) => m[g] !== undefined) ?? 1
    out.push(<span key={at} className={classes[group - 1]}>{m[0]}</span>)
    last = at + m[0].length
  }
  if (last < line.length) out.push(line.slice(last))
  return <span key={key}>{out}</span>
}

function KeyChip({ value, fresh, reduced }: { value: string; fresh: boolean; reduced: boolean }) {
  const wipe = fresh && !reduced ? { clipPath: 'inset(0 100% 0 0)' } : undefined
  return (
    <motion.span className={cx(styles.keyChip, fresh && styles.keyFresh)} initial={false} animate={{ width: `${value.length}ch` }} transition={reduced ? { duration: 0 } : transitions.layout}>
      <motion.span key={value} className={styles.keyText} initial={wipe} animate={{ clipPath: 'inset(0 0% 0 0)' }} transition={{ duration: duration.considered * 1.2, ease: easing.enter }}>{value}</motion.span>
    </motion.span>
  )
}

function CodeBody({ code, file, keyValue, fresh, reduced, numbered }: { code: string; file: string; keyValue: string; fresh: boolean; reduced: boolean; numbered: boolean }) {
  const lines = code.split('\n')
  const env = /(^|\/)\.env/.test(file)
  return (
    <pre className={cx(styles.pre, numbered && styles.numbered)} tabIndex={0} aria-label={file}>
      <code>
        {lines.map((line, i) => {
          const parts = line.split('{{key}}')
          const nodes: ReactNode[] = []
          parts.forEach((part, p) => {
            if (env && p === 0) {
              const eq = part.indexOf('=')
              nodes.push(eq > 0 ? <span key={`e${p}`}><span className={styles.tEnv}>{part.slice(0, eq)}</span>={part.slice(eq + 1)}</span> : part)
            } else nodes.push(highlightLine(part, p))
            if (p < parts.length - 1) nodes.push(<KeyChip key={`k${p}`} value={keyValue} fresh={fresh} reduced={reduced} />)
          })
          return (
            <span key={i} className={styles.codeLine}>
              {numbered ? <span className={styles.lineNo} aria-hidden="true">{i + 1}</span> : null}
              <span className={styles.lineText}>{nodes.length ? nodes : ' '}</span>
            </span>
          )
        })}
      </code>
    </pre>
  )
}

function Tabs<T extends string>({ items, value, onChange, label, className, tabClass, iconOnlyNarrow }: { items: Array<{ id: T; label: string; icon?: ReactNode }>; value: T; onChange: (id: T) => void; label: string; className?: string; tabClass?: string; iconOnlyNarrow?: boolean }) {
  const uid = useId()
  const reduced = useReducedMotion()
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const move = (e: KeyboardEvent, index: number) => {
    const next = e.key === 'ArrowRight' ? (index + 1) % items.length : e.key === 'ArrowLeft' ? (index - 1 + items.length) % items.length : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    onChange(items[next].id)
    refs.current[next]?.focus()
  }
  return (
    <div role="tablist" aria-label={label} className={className}>
      {items.map((it, i) => {
        const selected = it.id === value
        return (
          <button
            key={it.id}
            ref={(el) => { refs.current[i] = el }}
            id={`${uid}-${it.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-label={iconOnlyNarrow ? it.label : undefined}
            tabIndex={selected ? 0 : -1}
            className={cx(tabClass, selected && styles.tabOn)}
            onClick={() => onChange(it.id)}
            onKeyDown={(e) => move(e, i)}
          >
            {selected ? <motion.span layoutId={`${uid}-thumb`} className={styles.thumb} transition={reduced ? { duration: 0 } : transitions.layout} /> : null}
            <span className={styles.tabInner}>{it.icon}<span className={iconOnlyNarrow ? styles.tabLabel : undefined}>{it.label}</span></span>
          </button>
        )
      })}
    </div>
  )
}

function CopyIcon({ value, label, onCopied }: { value: string; label: string; onCopied: () => void }) {
  const [copied, setCopied] = useState(false)
  const later = useTimeout()
  const reduced = useReducedMotion()
  return (
    <button
      type="button"
      className={styles.copy}
      aria-label={label}
      onClick={async () => {
        try { await navigator.clipboard?.writeText(value) } catch { /* clipboard can be blocked; still confirm */ }
        setCopied(true)
        onCopied()
        later(() => setCopied(false), 1600)
      }}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={copied ? 'ok' : 'copy'} className={styles.copyGlyph} initial={reduced ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        </motion.span>
      </AnimatePresence>
      <span className={styles.srOnly} role="status">{copied ? 'Copied' : ''}</span>
    </button>
  )
}

/** A get started card for SDK onboarding: framework tabs, three steps (install, add a key, ship), highlighted code with copy buttons and a Generate key button that wipes the new key into place. */
export function Quickstart({
  title = 'Set up Lumen',
  description,
  version = null,
  frameworks = sampleFrameworks,
  framework,
  defaultFramework,
  onFrameworkChange,
  packageManager,
  defaultPackageManager = 'npm',
  onPackageManagerChange,
  apiKey,
  keyPlaceholder = 'DEMO_KEY',
  generateKey,
  onKeyGenerated,
  onCopy,
  className,
}: QuickstartProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [fwInner, setFwInner] = useState(defaultFramework ?? frameworks[0]?.id ?? '')
  const [pmInner, setPmInner] = useState<QuickstartPackageManager>(defaultPackageManager)
  const fwId = framework ?? fwInner
  const pm = packageManager ?? pmInner
  const fw = frameworks.find((f) => f.id === fwId) ?? frameworks[0]
  const [generated, setGenerated] = useState<string | null>(null)
  const [fresh, setFresh] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'pending' | 'error'>('idle')
  const [done, setDone] = useState<Record<QuickstartStep, boolean>>({ install: false, key: false, code: false })
  const [status, setStatus] = useState('')
  const abort = useRef<AbortController | null>(null)
  const alive = useRef(true)
  const counter = useRef(0)
  const wait = useTimeout()

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      abort.current?.abort()
    }
  }, [])

  const keyValue = apiKey ?? generated ?? keyPlaceholder
  const hasKey = apiKey !== undefined || generated !== null

  const pickFramework = (id: string) => {
    if (framework === undefined) setFwInner(id)
    onFrameworkChange?.(id)
    setStatus(`${frameworks.find((f) => f.id === id)?.label ?? id} selected`)
  }
  const pickManager = (id: QuickstartPackageManager) => {
    if (packageManager === undefined) setPmInner(id)
    onPackageManagerChange?.(id)
  }

  const generate = useCallback(async () => {
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setPhase('pending')
    setStatus('Generating a key')
    try {
      let key: string
      if (generateKey) key = await generateKey(ctl.signal)
      else {
        await new Promise<void>((resolve) => wait(resolve, reduced ? 0 : 800))
        counter.current += 1
        const rnd = seeded(97 + counter.current * 31)
        key = `lmn_${Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rnd() * 36)]).join('')}`
      }
      if (ctl.signal.aborted || !alive.current) return
      setGenerated(key)
      setFresh(true)
      setPhase('idle')
      setStatus(generateKey ? 'New key added to step 2' : 'New key added to step 2. Simulated, nothing was sent')
      onKeyGenerated?.(key)
    } catch {
      if (ctl.signal.aborted || !alive.current) return
      setPhase('error')
      setStatus('Could not create a key')
    }
  }, [generateKey, onKeyGenerated, reduced, wait])

  if (!fw) return null

  const longest = (pick: (f: QuickstartFramework) => string) => Math.max(1, ...frameworks.map((f) => pick(f).split('\n').length))
  const cmd = 'packages' in fw.install ? `${managers.find((m) => m.id === pm)?.verb ?? 'npm install'} ${fw.install.packages}` : fw.install.code
  const resolved = (code: string) => code.replace('{{key}}', keyValue)
  const markDone = (step: QuickstartStep, value: string) => {
    setDone((d) => ({ ...d, [step]: true }))
    onCopy?.(step, value)
  }
  const fade = { initial: reduced ? (false as const) : { opacity: 0, y: 2 }, animate: { opacity: 1, y: 0 }, transition: transitions.enter }
  const stepIcon = (step: QuickstartStep, icon: ReactNode) => (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span key={done[step] ? 'done' : 'todo'} className={styles.stepIconInner} initial={reduced ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
        {done[step] ? <Check size={14} aria-hidden="true" /> : icon}
      </motion.span>
    </AnimatePresence>
  )

  return (
    <section className={cx(styles.card, className)} aria-label={typeof title === 'string' ? title : 'Quickstart'}>
      <header className={styles.head}>
        <div className={styles.headText}>
          <h3 className={styles.title}>{title}</h3>
          {description ? <p className={styles.description}>{description}</p> : null}
        </div>
        {version ? <span className={styles.version}>{version}</span> : null}
      </header>

      <Tabs
        items={frameworks.map((f) => ({ id: f.id, label: f.label, icon: marks[f.id] }))}
        value={fw.id}
        onChange={pickFramework}
        label="Framework"
        className={styles.fwTabs}
        tabClass={styles.fwTab}
      />

      <div role="tabpanel" aria-label={`${fw.label} setup`}>
        <ol className={styles.steps}>
          <li className={styles.step}>
            <span className={styles.stepIcon} aria-hidden="true">{stepIcon('install', <Package size={14} />)}</span>
            <div className={styles.stepBody}>
              <div className={styles.stepHead}>
                <div>
                  <h4 className={styles.stepTitle}>Install{done.install ? <span className={styles.srOnly}>, done</span> : null}</h4>
                  <motion.p key={`d1-${fw.id}`} className={styles.stepDesc} {...fade}>{'packages' in fw.install ? 'Add the SDK' : 'Add the script'}</motion.p>
                </div>
              </div>
              <div className={styles.block}>
                <div className={styles.blockHead}>
                  {'packages' in fw.install ? (
                    <Tabs items={managers.map((m) => ({ id: m.id, label: m.id, icon: marks[m.id] }))} value={pm} onChange={pickManager} label="Package manager" className={styles.pmTabs} tabClass={styles.pmTab} iconOnlyNarrow />
                  ) : (
                    <span className={styles.file}>{fw.install.file}</span>
                  )}
                  <CopyIcon value={cmd} label="Copy install command" onCopied={() => markDone('install', cmd)} />
                </div>
                <div className={styles.blockBody}>
                  <motion.div key={`${fw.id}-${pm}`} {...fade}>
                    {'packages' in fw.install ? (
                      <pre className={styles.pre} tabIndex={0} aria-label="Install command">
                        <code><span className={styles.lineText}><span className={styles.tCmd}>{cmd.split(' ')[0]}</span> <span className={styles.tSub}>{cmd.split(' ')[1]}</span> <span className={styles.tString}>{cmd.split(' ').slice(2).join(' ')}</span></span></code>
                      </pre>
                    ) : (
                      <CodeBody code={fw.install.code} file={fw.install.file} keyValue={keyValue} fresh={fresh} reduced={reduced} numbered={false} />
                    )}
                  </motion.div>
                </div>
              </div>
            </div>
          </li>

          <li className={styles.step}>
            <span className={styles.stepIcon} aria-hidden="true">{stepIcon('key', <KeyRound size={14} />)}</span>
            <div className={styles.stepBody}>
              <div className={styles.stepHead}>
                <div>
                  <h4 className={styles.stepTitle}>Add your key{done.key ? <span className={styles.srOnly}>, done</span> : null}</h4>
                  <p className={cx(styles.stepDesc, phase === 'error' && styles.descError)}>
                    <motion.span key={phase === 'error' ? 'err' : hasKey ? 'key' : 'demo'} className={styles.descInner} {...fade}>
                      {phase === 'error' ? <><AlertCircle size={13} aria-hidden="true" />Could not create a key</> : apiKey !== undefined ? 'Your key' : generated ? 'Your new key' : 'Demo key'}
                    </motion.span>
                  </p>
                </div>
                {apiKey === undefined ? (
                  <button type="button" className={styles.generate} onClick={() => void generate()} aria-busy={phase === 'pending'} disabled={phase === 'pending'}>
                    <motion.span key={phase} className={styles.generateInner} {...fade}>
                      {phase === 'pending' ? <Loader2 size={14} className={styles.spin} aria-hidden="true" /> : null}
                      {phase === 'pending' ? 'Generating' : phase === 'error' ? 'Try again' : 'Generate key'}
                    </motion.span>
                  </button>
                ) : null}
              </div>
              <div className={styles.block}>
                <div className={styles.blockHead}>
                  <motion.span key={`f2-${fw.id}`} className={styles.file} {...fade}>{fw.key.file}</motion.span>
                  <CopyIcon value={resolved(fw.key.code)} label="Copy key snippet" onCopied={() => markDone('key', resolved(fw.key.code))} />
                </div>
                <div className={styles.blockBody}>
                  <motion.div key={fw.id} {...fade}>
                    <CodeBody code={fw.key.code} file={fw.key.file} keyValue={keyValue} fresh={fresh} reduced={reduced} numbered={false} />
                  </motion.div>
                </div>
              </div>
            </div>
          </li>

          <li className={styles.step}>
            <span className={styles.stepIcon} aria-hidden="true">{stepIcon('code', <Rocket size={14} />)}</span>
            <div className={styles.stepBody}>
              <div className={styles.stepHead}>
                <div>
                  <h4 className={styles.stepTitle}>Ship{done.code ? <span className={styles.srOnly}>, done</span> : null}</h4>
                  <p className={styles.stepDesc}>Deploy your app</p>
                </div>
              </div>
              <div className={styles.block}>
                <div className={styles.blockHead}>
                  <motion.span key={`f3-${fw.id}`} className={styles.file} {...fade}>{fw.code.file}</motion.span>
                  <CopyIcon value={resolved(fw.code.code)} label="Copy code" onCopied={() => markDone('code', resolved(fw.code.code))} />
                </div>
                <div className={styles.blockBody} style={{ '--lines': longest((f) => f.code.code) } as CSSProperties}>
                  <motion.div key={fw.id} {...fade}>
                    <CodeBody code={fw.code.code} file={fw.code.file} keyValue={keyValue} fresh={fresh} reduced={reduced} numbered={fw.code.code.includes('\n')} />
                  </motion.div>
                </div>
              </div>
            </div>
          </li>
        </ol>
      </div>
      <span id={`${uid}-live`} className={styles.srOnly} role="status" aria-live="polite">{status}</span>
    </section>
  )
}
