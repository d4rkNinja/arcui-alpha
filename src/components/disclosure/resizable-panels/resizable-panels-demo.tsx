import { Check, Clock, Eye, FileText, Folder, Lock, Pencil, ShieldCheck, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { ResizablePanel, ResizablePanels } from './resizable-panels'
import s from './resizable-panels-demo.module.css'

const query = '(max-width: 640px)'
function useCompact() {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia?.(query)
      media?.addEventListener('change', notify)
      return () => media?.removeEventListener('change', notify)
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false,
  )
}

/** A pane header whose share follows its real width, so it counts along while the divider is still in hand. */
function Share({ start }: { start: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [share, setShare] = useState(start)
  useEffect(() => {
    // The readout sits inside the pane; the pane is the direct child of the group, and its siblings are the other shares.
    const group = ref.current?.closest('[role="group"]')
    if (!group || typeof ResizeObserver === 'undefined') return
    const panes = Array.from(group.children).filter((node) => node.getAttribute('role') !== 'separator')
    const own = panes.find((node) => node.contains(ref.current))
    const observer = new ResizeObserver(() => {
      const total = panes.reduce((sum, node) => sum + node.getBoundingClientRect().width, 0)
      if (own && total > 0) setShare(Math.round(own.getBoundingClientRect().width / total * 100))
    })
    panes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [])
  return <span ref={ref}>{share}%</span>
}

/** An editor workspace in three panes, two on a phone. Drag a divider, press Enter on it to hide a side pane, double-click to reset. */
export function ResizablePanelsDemo() {
  const compact = useCompact()
  const pane = (title: string, share: number, rows: [LucideIcon, string][], main = false) => (
    <div className={s.pane} data-main={main || undefined}>
      <div className={s.head}><strong>{title}</strong><Share start={share} /></div>
      <ul>{rows.map(([Mark, label]) => <li key={label}><Mark size={iconSize.md} aria-hidden="true" /><span>{label}</span></li>)}</ul>
    </div>
  )
  return (
    <div data-house="" className={s.demo}>
      <div className={s.frame}>
        <ResizablePanels key={compact ? 'compact' : 'wide'} label="Editor workspace">
          <ResizablePanel id="sidebar" label="Files" defaultSize={compact ? 40 : 26} minSize={compact ? 96 : 132} collapsible>
            {pane('Files', compact ? 40 : 26, [[Folder, 'Website'], [FileText, 'Hero copy'], [FileText, 'Checklist']])}
          </ResizablePanel>
          <ResizablePanel id="content" label="Document" defaultSize={compact ? 60 : 44} minSize={compact ? 140 : 220}>
            {pane('Document', compact ? 60 : 44, [[Pencil, 'A calmer launch page'], [Check, 'Headline approved'], [Clock, 'Edited 12 min ago']], true)}
          </ResizablePanel>
          {!compact && (
            <ResizablePanel id="details" label="Inspector" defaultSize={30} minSize={132} collapsible>
              {pane('Inspector', 30, [[Eye, 'Visible to team'], [Lock, 'Private link'], [ShieldCheck, 'Reviewed']])}
            </ResizablePanel>
          )}
        </ResizablePanels>
      </div>
      <p className={s.note}>Sample workspace. Drag a divider, or focus it and use the arrow keys and Enter.</p>
    </div>
  )
}
