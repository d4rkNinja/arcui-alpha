'use client'
import { ChevronUp } from 'lucide-react'
import { InlineCounter } from '../../components/kit/kit'
import { iconSize } from '../../design-system/tokens/tokens'
import s from './voting-board-vote.module.css'

/** The stacked upvote box used by the voting and request boards: chevron over a rolling count, filled with the accent once voted. */
export function VoteBox({ votes, voted, label, onVote, disabled = false }: { votes: number; voted: boolean; label: string; onVote: () => void; disabled?: boolean }) {
  return (
    // reuse-ok: a two line vote tile; Button keeps its content on one line.
    <button type="button" className={s.vote} aria-pressed={voted} aria-label={label} aria-disabled={disabled || undefined} onClick={() => { if (!disabled) onVote() }}>
      <ChevronUp className={s.chevron} size={iconSize.md} aria-hidden="true" />
      <span aria-hidden="true"><InlineCounter value={votes} /></span>
    </button>
  )
}
