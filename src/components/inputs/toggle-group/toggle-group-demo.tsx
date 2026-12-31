import { useState } from 'react'
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Italic, Underline } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { ToggleGroup, ToggleGroupItem } from './toggle-group'
import s from './toggle-group-demo.module.css'

/** One small editor: the two toolbars sit on the page they format, so every press shows its effect right below. */
export function ToggleGroupDemo() {
  const [marks, setMarks] = useState<string[]>(['bold'])
  const [align, setAlign] = useState('left')
  return (
    <div className={s.editor} data-house="">
      <div className={s.bar}>
        <ToggleGroup type="multiple" value={marks} onValueChange={setMarks} label="Text style">
          <ToggleGroupItem value="bold" label="Bold"><Bold size={iconSize.md} aria-hidden /></ToggleGroupItem>
          <ToggleGroupItem value="italic" label="Italic"><Italic size={iconSize.md} aria-hidden /></ToggleGroupItem>
          <ToggleGroupItem value="underline" label="Underline"><Underline size={iconSize.md} aria-hidden /></ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="single" value={align} onValueChange={(next) => next && setAlign(next)} label="Alignment">
          <ToggleGroupItem value="left" label="Align left"><AlignLeft size={iconSize.md} aria-hidden /></ToggleGroupItem>
          <ToggleGroupItem value="center" label="Align center"><AlignCenter size={iconSize.md} aria-hidden /></ToggleGroupItem>
          <ToggleGroupItem value="right" label="Align right"><AlignRight size={iconSize.md} aria-hidden /></ToggleGroupItem>
          <ToggleGroupItem value="justify" label="Justify"><AlignJustify size={iconSize.md} aria-hidden /></ToggleGroupItem>
        </ToggleGroup>
      </div>
      <p className={s.text} data-align={align} data-bold={marks.includes('bold') || undefined} data-italic={marks.includes('italic') || undefined} data-underline={marks.includes('underline') || undefined}>
        Invoices now export to CSV, and your filters stay in place when you go back to a list.
      </p>
    </div>
  )
}
