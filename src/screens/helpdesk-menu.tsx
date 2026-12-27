'use client'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { Check, ChevronDown } from 'lucide-react'
import { Fragment } from 'react'
import type { ReactNode } from 'react'
import styles from './helpdesk-menu.module.css'

/** One entry in a desk menu. */
export interface DeskMenuItem {
  /** Visible text. */
  label: string
  /** Called when the entry is chosen. */
  onSelect: () => void
  /** Draws a check and marks the entry as the current choice. */
  current?: boolean
  /** Draws a hairline above the entry. */
  separatorBefore?: boolean
}

export interface DeskMenuProps {
  /** Text on the button. It is also its accessible name. */
  label: string
  /** The entries. */
  items: DeskMenuItem[]
  /** Small picture before the label. */
  icon?: ReactNode
  /** Which edge of the button the list lines up with. */
  align?: 'start' | 'end'
}

/** A button that opens a short list. The list carries the house accent because it renders in a portal. */
export function DeskMenu({ label, items, icon, align = 'start' }: DeskMenuProps) {
  return (
    <Dropdown.Root>
      <Dropdown.Trigger className={styles.trigger}>
        {icon ? <span className={styles.icon} aria-hidden="true">{icon}</span> : null}
        <span className={styles.text}>{label}</span>
        <ChevronDown size={12} aria-hidden="true" />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className={styles.menu} data-house sideOffset={6} align={align} collisionPadding={12}>
          {items.map((item) => (
            <Fragment key={item.label}>
              {item.separatorBefore ? <Dropdown.Separator className={styles.separator} /> : null}
              <Dropdown.Item className={styles.item} aria-current={item.current ? 'true' : undefined} onSelect={item.onSelect}>
                <span>{item.label}</span>
                {item.current ? <Check size={14} aria-hidden="true" /> : null}
              </Dropdown.Item>
            </Fragment>
          ))}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  )
}
