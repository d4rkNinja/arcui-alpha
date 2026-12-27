import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/geist'
import { ThemeProvider, type ThemeState } from './design-system/themes/theme-provider'
import { defaultAccent, defaultDensity } from './design-system/tokens/tokens'
import { App } from './documentation/app'
import './documentation/global.css'

// Preview frames take their theme from the URL and never overwrite the visitor's saved choice.
const [route, search = ''] = window.location.hash.split('?')
const params = new URLSearchParams(search)
const preview = route.startsWith('#/preview/')
const fromUrl = preview
  ? ({
      appearance: params.get('theme') ?? 'system',
      accent: params.get('accent') ?? defaultAccent,
      density: params.get('density') ?? defaultDensity,
      brand: params.get('brand') ?? 'default',
      reducedMotion: params.get('motion') === 'reduced',
    } as Partial<ThemeState>)
  : undefined

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider initial={fromUrl} storageKey={preview ? null : undefined}>
      <App />
    </ThemeProvider>
  </StrictMode>,
)
