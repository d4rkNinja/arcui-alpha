import { useState, type ComponentType } from 'react'
import { Button } from '../components/actions/button/button'
import { BottomSheet } from '../components/overlays/bottom-sheet/bottom-sheet'
import { ContextMenu } from '../components/overlays/context-menu/context-menu'
import { Dialog, DialogContent, DialogTrigger } from '../components/overlays/dialog/dialog'
import { Drawer, DrawerContent, DrawerTrigger } from '../components/overlays/drawer/drawer'
import { DropdownMenu } from '../components/overlays/dropdown-menu/dropdown-menu'
import { HoverCard } from '../components/overlays/hover-card/hover-card'
import { Popover, PopoverContent, PopoverTrigger } from '../components/overlays/popover/popover'
import { Tooltip } from '../components/overlays/tooltip/tooltip'
import { UserMenu } from '../components/overlays/user-menu/user-menu'
import { Alert } from '../components/feedback/alert/alert'
import { AnnouncementBar } from '../components/feedback/announcement-bar/announcement-bar'
import { CookieConsent } from '../components/feedback/cookie-consent/cookie-consent'
import { Countdown } from '../components/feedback/countdown/countdown'
import { EmptyState } from '../components/feedback/empty-state/empty-state'
import { OnboardingChecklist } from '../components/feedback/onboarding-checklist/onboarding-checklist'
import { Progress } from '../components/feedback/progress/progress'
import { Skeleton } from '../components/feedback/skeleton/skeleton'
import { Stepper } from '../components/feedback/stepper/stepper'
import Toast from '../components/feedback/toast/toast'
import { ToastStack, ToastStackProvider, useToastStack } from '../components/feedback/toast-stack/toast-stack'
import { UsageMeter } from '../components/feedback/usage-meter/usage-meter'

function Push() {
  const toasts = useToastStack()
  return <Button variant="secondary" onClick={() => toasts.toast({ title: 'Saved', description: 'Your changes are live.' })}>Show toast</Button>
}

export const overlayDemos: Record<string, ComponentType> = {
  'bottom-sheet': function Demo() {
    const [open, set] = useState(false)
    return (<><Button variant="secondary" onClick={() => set(true)}>Open sheet</Button><BottomSheet title="Details" open={open} onOpenChange={set}>Sheet content</BottomSheet></>)
  },
  'context-menu': () => <ContextMenu items={[{ id: 'open', label: 'Open' }, { id: 'delete', label: 'Delete', destructive: true }]}><button type="button">Right click or press Shift F10 here</button></ContextMenu>,
  dialog: () => <Dialog><DialogTrigger asChild><Button>Open dialog</Button></DialogTrigger><DialogContent title="Rename project" description="Choose a short name.">Dialog body</DialogContent></Dialog>,
  drawer: () => <Drawer><DrawerTrigger asChild><Button>Open drawer</Button></DrawerTrigger><DrawerContent title="Filters">Drawer body</DrawerContent></Drawer>,
  'dropdown-menu': () => <DropdownMenu label="Actions" items={[{ label: 'Duplicate' }, { label: 'Archive' }, { label: 'Delete', destructive: true, separatorBefore: true }]} />,
  'hover-card': () => <HoverCard content="Ana leads design."><a href="#ana">Ana Ruiz</a></HoverCard>,
  popover: () => <Popover><PopoverTrigger asChild><Button variant="secondary">Open popover</Button></PopoverTrigger><PopoverContent aria-label="Info">Anchored information.</PopoverContent></Popover>,
  tooltip: () => <Tooltip content="Copy link"><Button variant="secondary">Hover me</Button></Tooltip>,
  'user-menu': () => <UserMenu user={{ name: 'Ana Ruiz', email: 'ana@example.com', plan: 'Team' }} />,
  alert: () => <Alert title="Payment method expires soon" tone="warning">Update it to avoid interruption.</Alert>,
  'announcement-bar': () => <AnnouncementBar messages={[{ id: '1', message: 'Version 1.0 is out.' }, { id: '2', message: 'New charts added.' }]} />,
  'cookie-consent': () => <CookieConsent />,
  countdown: function Demo() {
    const [target] = useState(() => Date.now() + 86_400_000)
    return <Countdown target={target} />
  },
  'empty-state': () => <EmptyState title="No projects yet" description="Create one to get started." action={<Button>New project</Button>} />,
  'onboarding-checklist': () => <OnboardingChecklist title="Get set up" steps={[{ id: 'a', title: 'Create a project' }, { id: 'b', title: 'Invite your team' }]} />,
  progress: () => <Progress value={62} label="Upload" showValue />,
  skeleton: () => <Skeleton loading lines={3} avatar />,
  stepper: () => <Stepper current={1} steps={[{ id: 'a', label: 'Account' }, { id: 'b', label: 'Profile' }, { id: 'c', label: 'Done' }]} />,
  toast: function Demo() {
    const [open, set] = useState(false)
    return (<><Button variant="secondary" onClick={() => set(true)}>Show toast</Button><Toast title="Report ready" open={open} onOpenChange={set} /></>)
  },
  'toast-stack': () => <ToastStackProvider><Push /><ToastStack /></ToastStackProvider>,
  'usage-meter': () => <UsageMeter label="Storage" limit={100} segments={[{ id: 'a', label: 'Files', value: 40 }, { id: 'b', label: 'Media', value: 25 }]} />,
}
