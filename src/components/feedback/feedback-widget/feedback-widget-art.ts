/** Line drawings of one pot per mood, on a 24 by 24 grid. Drawn with currentColor, so the host sets the colour. */
export interface PotDrawing {
  /** Matches the mood value. */
  value: string
  /** SVG path data. */
  d: string
}

const body = 'M8 5h8M8 5C5 8 5 15 9 19h6c4-4 4-11 1-14'

export const potDrawings: PotDrawing[] = [
  { value: 'cracked', d: `${body}M12 5l-1.5 4 2 2.5-1.5 4` },
  { value: 'lopsided', d: 'M9 5h6M9 5C6 7 8 9 6.5 12 5.5 15 8 18 9.5 19.5h5c2-1.5 4-4.5 3-7.5-1-3 .5-5-2.5-7' },
  { value: 'plain', d: `${body}M9 19h6` },
  { value: 'glazed', d: `${body}M6.6 10h10.8M6.3 14h11.4` },
  { value: 'gleaming', d: `${body}M6.6 10h10.8M6.3 14h11.4M20 2v4M18 4h4` },
]

export const potPath = (value: string) => potDrawings.find((p) => p.value === value)?.d ?? body
