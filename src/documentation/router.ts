import { useSyncExternalStore } from 'react'

const subscribe = (fn: () => void) => {
  window.addEventListener('hashchange', fn)
  return () => window.removeEventListener('hashchange', fn)
}

/** Hash routes work on any static host, including GitHub Pages, with no server rules. */
export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '')
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?')
  return { segments: path.split('/').filter(Boolean), query: new URLSearchParams(query) }
}
