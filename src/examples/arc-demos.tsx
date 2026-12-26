/** Live demos for the vendored (free, MIT) items. Original items render with their own sample defaults. */
import { useState, type ComponentType } from 'react'
import { Heart, Star, ThumbsUp } from 'lucide-react'
import { Button } from '../components/actions/button/button'
import { ActionButton } from '../components/actions/action-button/action-button'
import { ActionSwap } from '../components/actions/action-swap/action-swap'
import { ButtonGroup } from '../components/actions/button-group/button-group'
import { ConfirmMorph } from '../components/actions/confirm-morph/confirm-morph'
import { CopyButton } from '../components/actions/copy-button/copy-button'
import { FloatingButtonGroup } from '../components/actions/floating-button-group/floating-button-group'
import { HoldToConfirm } from '../components/actions/hold-to-confirm/hold-to-confirm'
import { IconMorph } from '../components/actions/icon-morph/icon-morph'
import { Reactions } from '../components/actions/reactions/reactions'
import { SplitButton } from '../components/actions/split-button/split-button'
import { SwipeActions, SwipeActionsRow } from '../components/actions/swipe-actions/swipe-actions'
import { ThemeSwitch } from '../components/actions/theme-switch/theme-switch'
import * as Inputs from './demo-imports'
import { Accordion } from '../components/disclosure/accordion/accordion'
import { ExpandableCard } from '../components/disclosure/expandable-card/expandable-card'
import { ExpandableText } from '../components/disclosure/expandable-text/expandable-text'
import { ResizablePanel, ResizablePanels } from '../components/disclosure/resizable-panels/resizable-panels'
import { ScrollArea } from '../components/disclosure/scroll-area/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/disclosure/tabs/tabs'
import { Breadcrumb } from '../components/navigation/breadcrumb/breadcrumb'
import { Pagination } from '../components/navigation/pagination/pagination'
import * as Over from './demo-overlays'
import * as Data from './demo-data'

const useToggle = () => useState(false)

function Theme({ variant }: { variant?: 'rise' | 'split' }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  return <ThemeSwitch theme={theme} variant={variant} onThemeChange={(next) => setTheme(next)} />
}

export const arcDemos: Record<string, ComponentType> = {
  button: () => <Button>Save changes</Button>,
  'action-button': () => <ActionButton label="Sync" onAction={() => new Promise<void>((r) => setTimeout(r, 500))} />,
  'action-swap': () => <ActionSwap states={[{ id: 'follow', label: 'Follow' }, { id: 'following', label: 'Following' }]} />,
  'button-group': () => <ButtonGroup label="Edit" items={[{ id: 'copy', label: 'Copy' }, { id: 'paste', label: 'Paste' }, { id: 'cut', label: 'Cut' }]} />,
  'confirm-morph': () => <ConfirmMorph label="Delete draft" />,
  'copy-button': () => <CopyButton value="npm i motion" />,
  'floating-button-group': () => <FloatingButtonGroup label="Tools" items={[{ id: 'a', label: 'Bold' }, { id: 'b', label: 'Italic' }, { id: 'c', label: 'Link' }]} />,
  'hold-to-confirm': () => <HoldToConfirm label="Hold to delete project" confirmedLabel="Deleted" onConfirm={() => {}} />,
  'icon-morph': function Demo() {
    const [on, set] = useToggle()
    return <Button iconOnly variant="secondary" aria-label="Toggle menu" aria-pressed={on} onClick={() => set(!on)}><IconMorph name="menu" state={on} /></Button>
  },
  reactions: () => <Reactions options={[{ id: 'like', label: 'Like', icon: ThumbsUp }, { id: 'love', label: 'Love', icon: Heart }, { id: 'star', label: 'Star', icon: Star }]} />,
  'split-button': () => <SplitButton label="Publish" actions={[{ label: 'Schedule' }, { label: 'Save draft' }]} />,
  'swipe-actions': () => (
    <SwipeActions label="Messages">
      <SwipeActionsRow label="Message from Ana" trailing={[{ label: 'Archive', icon: <Star size={16} />, onSelect: () => {} }]}>Ana: Are we still on?</SwipeActionsRow>
    </SwipeActions>
  ),
  'theme-switch': () => <Theme />,
  'theme-switch-rise': () => <Theme variant="rise" />,
  'theme-switch-split': () => <Theme variant="split" />,
  accordion: () => <Accordion items={[{ title: 'What is included?', content: 'Components, blocks, screens and templates.' }, { title: 'Can I theme it?', content: 'Yes. One token file drives everything.' }]} />,
  'expandable-card': () => <ExpandableCard title="Release notes">Motion presets and density modes are now available.</ExpandableCard>,
  'expandable-text': () => <ExpandableText>{'Long form text clamps to a few lines and glides open when you ask for more. '.repeat(8)}</ExpandableText>,
  'resizable-panels': () => (
    <ResizablePanels>
      <ResizablePanel id="files" label="Files" defaultSize={35}>Files</ResizablePanel>
      <ResizablePanel id="preview" label="Preview" defaultSize={65}>Preview</ResizablePanel>
    </ResizablePanels>
  ),
  'scroll-area': () => <ScrollArea style={{ maxHeight: '8rem' }} label="Notes">{Array.from({ length: 20 }, (_, i) => <p key={i}>Line {i + 1}</p>)}</ScrollArea>,
  tabs: () => (
    <Tabs defaultValue="a">
      <TabsList aria-label="Sections"><TabsTrigger value="a">Overview</TabsTrigger><TabsTrigger value="b">Activity</TabsTrigger></TabsList>
      <TabsContent value="a">Overview panel</TabsContent>
      <TabsContent value="b">Activity panel</TabsContent>
    </Tabs>
  ),
  breadcrumb: () => <Breadcrumb items={[{ label: 'Home', href: '#home' }, { label: 'Projects', href: '#projects' }, { label: 'Atlas' }]} />,
  pagination: function Demo() {
    const [page, setPage] = useState(1)
    return <Pagination page={page} pageCount={12} onPageChange={setPage} />
  },
  ...Inputs.inputDemos,
  ...Over.overlayDemos,
  ...Data.dataDemos,
}
