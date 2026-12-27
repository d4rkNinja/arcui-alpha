'use client'
import { ChevronDown, type LucideIcon } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '../components/overlays/popover/popover'
import { cx } from '../utilities/cx'
import styles from './crm-workspace-menu.module.css'

export type MenuOption = { id: string; label: string }

export interface FilterMenuProps {
  /** Text on the trigger. */
  label: string
  /** Icon before the label. */
  icon: LucideIcon
  /** Choices in the menu. */
  options: MenuOption[]
  /** Ids that are checked. */
  selected: string[]
  /** Called with the new checked ids. */
  onChange: (selected: string[]) => void
  /** Shows the checked count as a badge and tints the trigger. Off for column pickers. */
  badge?: boolean
  /** Hides the trigger's chevron. */
  bare?: boolean
}

/** A framed trigger that opens a popover of checkboxes. */
export function FilterMenu({ label, icon: Icon, options, selected, onChange, badge = true, bare }: FilterMenuProps) {
  const on = badge && selected.length > 0
  return (
    <Popover>
      <PopoverTrigger className={cx(styles.trigger, on && styles.triggerOn)} aria-label={on ? `${label}, ${selected.length} selected` : label}>
        <Icon size={14} aria-hidden />
        {label}
        {on && <span className={styles.badge} aria-hidden>{selected.length}</span>}
        {!bare && <ChevronDown size={12} aria-hidden />}
      </PopoverTrigger>
      <PopoverContent aria-label={label} data-house="">
        <div className={styles.menu} role="group" aria-label={label}>
          {options.map((o) => (
            <label key={o.id} className={styles.option}>
              <input type="checkbox" checked={selected.includes(o.id)} onChange={(e) => onChange(e.target.checked ? [...selected, o.id] : selected.filter((x) => x !== o.id))} />
              {o.label}
            </label>
          ))}
          {badge && selected.length > 0 && <button type="button" className={styles.reset} onClick={() => onChange([])}>Clear</button>}
        </div>
      </PopoverContent>
    </Popover>
  )
}
