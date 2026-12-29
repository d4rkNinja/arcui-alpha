import { StrictMode, Suspense, lazy, useEffect, useReducer } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/geist'
import { ThemeProvider, type ThemeState } from './design-system/themes/theme-provider'
import { defaultAccent, defaultDensity } from './design-system/tokens/tokens'
import './documentation/global.css'

// Preview frames take their theme from the URL and never overwrite the visitor's saved choice.
const parseHash = () => {
  const [route, search = ''] = window.location.hash.split('?')
  const params = new URLSearchParams(search)
  return { route, params, preview: route.startsWith('#/preview/') }
}
const previewTheme = (params: URLSearchParams) =>
  ({
    appearance: params.get('theme') ?? 'system',
    accent: params.get('accent') ?? defaultAccent,
    density: params.get('density') ?? defaultDensity,
    brand: params.get('brand') ?? 'default',
    reducedMotion: params.get('motion') === 'reduced',
  }) as Partial<ThemeState>

// Kept on the container so a dev server hot update reuses the root instead of creating a second one.
const container = document.getElementById('root') as HTMLElement & { reactRoot?: ReturnType<typeof createRoot> }
const root = (container.reactRoot ??= createRoot(container))

// Hash-only navigation never reloads the page, so the light preview path re-parses the route on every hashchange.
function PreviewRoot() {
  const [, force] = useReducer((x: number) => x + 1, 0)
  useEffect(() => {
    window.addEventListener('hashchange', force)
    return () => window.removeEventListener('hashchange', force)
  }, [])
  const { route, params } = parseHash()
  const name = route.replace('#/preview/', '')
  const key = `${name}?${params}`
  return (
    <StrictMode>
      <ThemeProvider key={key} initial={previewTheme(params)} storageKey={null}>
        <PreviewBoundary name={name} view={params.get('view')} />
      </ThemeProvider>
    </StrictMode>
  )
}

// The preview module is code-split; the boundary suspends while it loads.
const PreviewLazy = lazy(async () => ({ default: (await import('./documentation/preview')).Preview }))
function PreviewBoundary(props: { name: string; view: string | null }) {
  return (
    <Suspense fallback={null}>
      <PreviewLazy {...props} />
    </Suspense>
  )
}

/**
 * Preview frames boot a light path: only the demo, its tokens and the motion engine.
 * The documentation chrome loads separately, so an embedded preview never pays for it.
 */
async function boot() {
  if (parseHash().preview) {
    root.render(<PreviewRoot />)
    return
  }
  const { App } = await import('./documentation/app')
  root.render(
    <StrictMode>
      <ThemeProvider initial={{ appearance: 'dark', accent: 'blue' }}>
        <App />
      </ThemeProvider>
    </StrictMode>,
  )
}

void boot()
