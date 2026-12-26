'use client'
import { BookOpen, Braces } from 'lucide-react'
import { Screen, nav } from './screen-kit'
import { DocsSidebar } from '../blocks/navigation/docs-sidebar'
import { Quickstart } from '../components/special/quickstart/quickstart'
import { AskPalette } from '../components/navigation/ask-palette/ask-palette'
import { Panel } from '../components/kit/kit'
import { CodeBlock } from '../components/data-display/code-block/code-block'

const endpoint = `curl https://api.example.com/v1/orders \\\n  -H "Authorization: Bearer $API_KEY"`

/** A developer documentation site: guides, API reference and command search. */
export function DocsWebsite() {
  return <Screen brand="Docs" items={[
    nav('guides', 'Guides', <BookOpen size={16} />, <><AskPalette commands={['Installation', 'Theming', 'Motion', 'Accessibility']} /><DocsSidebar /></>),
    nav('api', 'API', <Braces size={16} />, <><Quickstart /><Panel title="List orders"><CodeBlock code={endpoint} language="bash" /></Panel></>),
  ]} />
}
