import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { FaqSection } from '../src/blocks/marketing/faq-section/faq-section'
import { MarketingSite } from '../src/templates/marketing-site'
import { DocsStarter } from '../src/templates/docs-starter'

describe('pass2 blocks-pages', () => {
  it('server markup of a marketing section is never hidden waiting for a scroll reveal', () => {
    const html = renderToString(<FaqSection />)
    expect(html).toContain('Frequently asked questions')
    expect(html).not.toContain('data-reveal="waiting"')
  })

  it('the site layout shows one page and marks it current', () => {
    render(<MarketingSite />)
    const nav = screen.getByRole('navigation', { name: 'Site' })
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe('Product')
  })

  it('the docs page fills the site frame', () => {
    vi.stubGlobal('scrollTo', () => {})
    const { container } = render(<DocsStarter />)
    expect(container.querySelector('[data-flush]')).not.toBeNull()
    vi.unstubAllGlobals()
  })
})
