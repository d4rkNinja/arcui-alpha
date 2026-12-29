import { createContext, useContext } from 'react'

export type ShellState = {
  /** The sidebar is folded to its icons. Sidebar slots render their icon-only form. */
  rail: boolean
  /** The slot is rendered inside the phone menu sheet. */
  inSheet: boolean
  /** Closes the phone menu sheet, after a slot has taken the person somewhere. */
  closeSheet: () => void
}

export const ShellContext = createContext<ShellState>({ rail: false, inSheet: false, closeSheet: () => {} })

/** State of the surrounding AppShell, for anything placed in its sidebar slots. */
export const useShell = () => useContext(ShellContext)
