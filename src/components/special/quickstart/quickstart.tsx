'use client'
import { iconSize } from "../../../design-system/tokens/tokens";
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, Copy, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx, seeded } from '../../../utilities/cx'
import { tabMarks } from './quickstart-art'
import styles from './quickstart.module.css'

export type QuickstartPackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun'
export type QuickstartStep = 'install' | 'key' | 'code'

export interface QuickstartFramework {
  id: string
  label: string
  /** Packages for a package manager install, or a file and code for a script tag. */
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
  /** One tab per framework. */
  frameworks?: QuickstartFramework[]
  /** Controls the selected framework id. */
  framework?: string
  /** Framework selected on mount when uncontrolled. */
  defaultFramework?: string
  /** Called when someone picks another framework. */
  onFrameworkChange?: (id: string) => void
  /** Controls the package manager used in the install step. */
  packageManager?: QuickstartPackageManager
  /** Package manager selected on mount when uncontrolled. */
  defaultPackageManager?: QuickstartPackageManager
  /** Called when the package manager changes. */
  onPackageManagerChange?: (id: QuickstartPackageManager) => void
  /** Controlled key. When set, the snippets show it and the Create key button is hidden. */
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
    install: { packages: '@beacon/next' },
    key: { file: '.env.local', code: 'NEXT_PUBLIC_BEACON_KEY={{key}}' },
    code: {
      file: 'app/layout.tsx',
      code: 'import { Beacon } from "@beacon/next";\n\nexport default function Layout({ children }) {\n  return (\n    <body>{children}<Beacon /></body>\n  );\n}',
    },
  },
  {
    id: 'react', label: 'React',
    install: { packages: '@beacon/react' },
    key: { file: '.env', code: 'VITE_BEACON_KEY={{key}}' },
    code: {
      file: 'src/main.tsx',
      code: 'import { BeaconProvider } from "@beacon/react";\n\nroot.render(\n  <BeaconProvider>\n    <App />\n  </BeaconProvider>\n);',
    },
  },
  {
    id: 'node', label: 'Node',
    install: { packages: '@beacon/node' },
    key: { file: '.env', code: 'BEACON_KEY={{key}}' },
    code: {
      file: 'src/server.ts',
      code: 'import { Beacon } from "@beacon/node";\n\nconst beacon = new Beacon(process.env.BEACON_KEY);\n\nawait beacon.track("signup", {\n  plan: "team",\n});',
    },
  },
  {
    id: 'html', label: 'HTML',
    install: { file: 'index.html', code: '<script src="https://cdn.beacon.example/v1.js"></script>' },
    key: { file: 'index.html', code: '<script>beacon.init("{{key}}");</script>' },
    code: {
      file: 'index.html',
      code: '<button id="upgrade">Upgrade</button>\n<script>\n  upgrade.onclick = () => {\n    beacon.track("upgrade_clicked");\n  };\n</script>',
    },
  },
]

const managers: Array<{ id: QuickstartPackageManager; verb: string }> = [
  { id: 'npm', verb: 'npm install' },
  { id: 'pnpm', verb: 'pnpm add' },
  { id: 'yarn', verb: 'yarn add' },
  { id: 'bun', verb: 'bun add' },
]

const Mark = ({ id }: { id: string }) => (
  <svg className={styles.mark} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    {(tabMarks[id] ?? ['M3 8h10']).map((d) => <path key={d} d={d} />)}
  </svg>
)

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
    <motion.span className={cx(styles.keyChip, fresh && styles.keyFresh)} initial={false} animate={{ width: `${value.length}ch` }} transition={reduced ? transitions.instant : transitions.layout}>
      <motion.span key={value} className={styles.keyText} initial={wipe} animate={{ clipPath: 'inset(0 0% 0 0)' }} transition={transitions.page}>{value}</motion.span>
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

function Tabs<T extends string>({ items, value, onChange, label, className, tabClass, thumbClass, iconOnlyNarrow }: { items: Array<{ id: T; label: string; icon?: ReactNode }>; value: T; onChange: (id: T) => void; label: string; className?: string; tabClass?: string; thumbClass?: string; iconOnlyNarrow?: boolean }) {
  const uid = useId()
  const [keyboard, setKeyboard] = useState(false)
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const move = (e: KeyboardEvent, index: number) => {
    const forward = e.key === 'ArrowRight' || e.key === 'ArrowDown'
    const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp'
    const next = forward ? (index + 1) % items.length : back ? (index - 1 + items.length) % items.length : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    setKeyboard(true)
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
            onClick={() => { setKeyboard(false); onChange(it.id) }}
            onKeyDown={(e) => move(e, i)}
          >
            {it.icon}<span className={iconOnlyNarrow ? styles.tabLabel : undefined}>{it.label}</span>
          </button>
        )
      })}
      <ElasticIndicator selector='[aria-selected="true"]' instant={keyboard} className={cx(styles.thumb, thumbClass)} />
    </div>
  )
}

/** A code area that eases to the height of what it holds, so switching framework never jumps. */
function Grow({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  useEffect(() => {
    const node = inner.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setHeight(node.offsetHeight || 'auto'))
    ro.observe(node)
    return () => ro.disconnect()
  }, [])
  return (
    <motion.div className={styles.blockBody} initial={false} animate={{ height }} transition={reduced ? transitions.instant : transitions.collapse}>
      <div ref={inner}>{children}</div>
    </motion.div>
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
          {copied ? <Check size={iconSize.sm} aria-hidden="true" /> : <Copy size={iconSize.sm} aria-hidden="true" />}
        </motion.span>
      </AnimatePresence>
      <span className={styles.srOnly} role="status">{copied ? 'Copied' : ''}</span>
    </button>
  )
}

/** A get started card: framework tabs, three numbered steps with highlighted snippets, and Create key, which wipes a fresh key into the placeholder. */
export function Quickstart({
  title = 'Set up Beacon',
  description = 'Install the SDK and send your first event.',
  version = null,
  frameworks = sampleFrameworks,
  framework,
  defaultFramework,
  onFrameworkChange,
  packageManager,
  defaultPackageManager = 'npm',
  onPackageManagerChange,
  apiKey,
  keyPlaceholder = 'SAMPLE_KEY',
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
        key = `bcn_${Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rnd() * 36)]).join('')}`
      }
      if (ctl.signal.aborted || !alive.current) return
      setGenerated(key)
      setFresh(true)
      setPhase('idle')
      setStatus(generateKey ? 'New key pasted into step 2' : 'New key pasted into step 2. Simulated, nothing was sent')
      onKeyGenerated?.(key)
    } catch {
      if (ctl.signal.aborted || !alive.current) return
      setPhase('error')
      setStatus('The key was not created')
    }
  }, [generateKey, onKeyGenerated, reduced, wait])

  if (!fw) return null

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
        {done[step] ? <Check size={iconSize.md} aria-hidden="true" /> : icon}
      </motion.span>
    </AnimatePresence>
  )

  return (
    <section data-house className={cx(styles.card, className)} aria-label={typeof title === 'string' ? title : 'Quickstart'}>
      <header className={styles.band}>
        <div className={styles.bandText}>
          <h3 className={styles.title}>{title}</h3>
          {description ? <p className={styles.description}>{description}</p> : null}
        </div>
        {version ? <span className={styles.version}>{version}</span> : null}
      </header>

      <div className={styles.body}>
        <Tabs
          items={frameworks.map((f) => ({ id: f.id, label: f.label, icon: <Mark id={f.id} /> }))}
          value={fw.id}
          onChange={pickFramework}
          label="Framework"
          className={styles.fwTabs}
          tabClass={styles.fwTab}
          thumbClass={styles.fwThumb}
        />

        <div role="tabpanel" aria-label={`${fw.label} setup`} className={styles.content}>
          <ol className={styles.steps}>
            <li className={styles.step}>
              <div className={styles.stepBand}>
                <span className={styles.stepIcon} aria-hidden="true">{stepIcon('install', 1)}</span>
                <div className={styles.stepText}>
                  <h4 className={styles.stepTitle}>Install{done.install ? <span className={styles.srOnly}>, done</span> : null}</h4>
                  <motion.p key={`d1-${fw.id}`} className={styles.stepDesc} {...fade}>{'packages' in fw.install ? 'Add the SDK to your project' : 'One script tag, no build step'}</motion.p>
                </div>
                <div className={styles.stepTools}>
                  <CopyIcon value={cmd} label="Copy the install line" onCopied={() => markDone('install', cmd)} />
                </div>
              </div>
              <div className={styles.block}>
              <div className={styles.subRow}>
                {'packages' in fw.install ? (
                  <Tabs items={managers.map((m) => ({ id: m.id, label: m.id, icon: <Mark id={m.id} /> }))} value={pm} onChange={pickManager} label="Install with" className={styles.pmTabs} tabClass={styles.pmTab} thumbClass={styles.pmThumb} iconOnlyNarrow />
                ) : (
                  <span className={styles.file}>{fw.install.file}</span>
                )}
              </div>
              <Grow>
                <motion.div key={`${fw.id}-${pm}`} {...fade}>
                  {'packages' in fw.install ? (
                    <pre className={styles.pre} tabIndex={0} aria-label="Install line">
                      <code><span className={styles.lineText}><span className={styles.tCmd}>{cmd.split(' ')[0]}</span> <span className={styles.tSub}>{cmd.split(' ')[1]}</span> <span className={styles.tString}>{cmd.split(' ').slice(2).join(' ')}</span></span></code>
                    </pre>
                  ) : (
                    <CodeBody code={fw.install.code} file={fw.install.file} keyValue={keyValue} fresh={fresh} reduced={reduced} numbered={false} />
                  )}
                </motion.div>
              </Grow>
              </div>
            </li>

            <li className={styles.step}>
              <div className={styles.stepBand}>
                <span className={styles.stepIcon} aria-hidden="true">{stepIcon('key', 2)}</span>
                <div className={styles.stepText}>
                  <h4 className={styles.stepTitle}>Add your key{done.key ? <span className={styles.srOnly}>, done</span> : null}</h4>
                  <p className={cx(styles.stepDesc, phase === 'error' && styles.descError)}>
                    <motion.span key={phase === 'error' ? 'err' : hasKey ? 'key' : 'demo'} className={styles.descInner} {...fade}>
                      {phase === 'error' ? <><AlertCircle size={iconSize.sm} aria-hidden="true" />The key was not created</> : apiKey !== undefined ? 'Your key' : generated ? (generateKey ? 'Your new key' : 'New sample key') : 'Sample key'}
                    </motion.span>
                  </p>
                </div>
                <div className={styles.stepTools}>
                  {apiKey === undefined ? (
                    <button type="button" className={styles.generate} onClick={() => void generate()} aria-busy={phase === 'pending'} disabled={phase === 'pending'}>
                      <motion.span key={phase} className={styles.generateInner} {...fade}>
                        {phase === 'pending' ? <Loader2 size={iconSize.sm} className={styles.spin} aria-hidden="true" /> : null}
                        {phase === 'pending' ? 'Generating' : phase === 'error' ? 'Try again' : 'Create key'}
                      </motion.span>
                    </button>
                  ) : null}
                  <CopyIcon value={resolved(fw.key.code)} label="Copy the key lines" onCopied={() => markDone('key', resolved(fw.key.code))} />
                </div>
              </div>
              <div className={styles.block}>
              <div className={styles.subRow}>
                <motion.span key={`f2-${fw.id}`} className={styles.file} {...fade}>{fw.key.file}</motion.span>
              </div>
              <Grow>
                <motion.div key={fw.id} {...fade}>
                  <CodeBody code={fw.key.code} file={fw.key.file} keyValue={keyValue} fresh={fresh} reduced={reduced} numbered={false} />
                </motion.div>
              </Grow>
              </div>
            </li>

            <li className={styles.step}>
              <div className={styles.stepBand}>
                <span className={styles.stepIcon} aria-hidden="true">{stepIcon('code', 3)}</span>
                <div className={styles.stepText}>
                  <h4 className={styles.stepTitle}>Send an event{done.code ? <span className={styles.srOnly}>, done</span> : null}</h4>
                  <p className={styles.stepDesc}>Ship it and watch it arrive</p>
                </div>
                <div className={styles.stepTools}>
                  <CopyIcon value={resolved(fw.code.code)} label="Copy the example" onCopied={() => markDone('code', resolved(fw.code.code))} />
                </div>
              </div>
              <div className={styles.block}>
              <div className={styles.subRow}>
                <motion.span key={`f3-${fw.id}`} className={styles.file} {...fade}>{fw.code.file}</motion.span>
              </div>
              <Grow>
                <motion.div key={fw.id} {...fade}>
                  <CodeBody code={fw.code.code} file={fw.code.file} keyValue={keyValue} fresh={fresh} reduced={reduced} numbered={fw.code.code.includes('\n')} />
                </motion.div>
              </Grow>
              </div>
            </li>
          </ol>
        </div>
      </div>
      <span id={`${uid}-live`} className={styles.srOnly} role="status" aria-live="polite">{status}</span>
    </section>
  )
}

export function QuickstartDemo() {
  return (
    <div data-house className={styles.demo}>
      <Quickstart />
      <p className={styles.demoNote}>Sample onboarding. Keys and copies stay in this preview.</p>
    </div>
  )
}
