'use client'
import { Bell } from 'lucide-react'
import type { ReactNode } from 'react'
import { AppShell, type NavItem } from '../blocks/navigation/app-shell'
import { Popover, PopoverContent, PopoverTrigger } from '../components/overlays/popover/popover'
import { Button } from '../components/actions/button/button'
import { Pill } from '../components/kit/kit'

/** Shared chrome for screens: brand, navigation, a notification popover and a visible demo-data label. */
export function Screen({ brand, items }: { brand: string; items: NavItem[] }) {
  return (
    <AppShell
      brand={brand}
      items={items}
      actions={
        <>
          <Pill>Demo data</Pill>
          <Popover>
            <PopoverTrigger asChild><Button iconOnly variant="ghost" aria-label="Notifications"><Bell size={16} /></Button></PopoverTrigger>
            <PopoverContent aria-label="Notifications">No new notifications.</PopoverContent>
          </Popover>
        </>
      }
    />
  )
}
export const nav = (id: string, label: string, icon: ReactNode, content: ReactNode, group?: string): NavItem => ({ id, label, icon, content, group })
