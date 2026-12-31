/** Hash routing owns the URL, so in-page links scroll to an id instead of changing the hash. */
export function go(id: string) {
  const node = document.getElementById(id)
  if (!node) return
  const still = document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  node.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
  // Move focus so keyboard and screen reader users land in the section.
  window.setTimeout(() => node.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true }), still ? 0 : 450)
}
