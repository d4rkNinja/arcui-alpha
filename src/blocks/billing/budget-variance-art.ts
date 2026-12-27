/** Round marks for the cost centres of a lifeboat station, drawn as inline SVG data addresses. */
const mark = (fill: string, glyph: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="${fill}"/><g fill="none" stroke="white" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${glyph}</g></svg>`)}`

const marks = [
  // Boat hull with a mast.
  mark('#1f5f7a', '<path d="M4 14h16l-3 5H7z"/><path d="M12 14V5l5 6"/>'),
  // Life ring.
  mark('#b4532a', '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.800"/><path d="M7 7l2.800 2.800M17 7l-2.800 2.800M7 17l2.800-2.800M17 17l-2.800-2.800"/>'),
  // Cross inside a box.
  mark('#8c2f4a', '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M12 8.500v7M8.500 12h7"/>'),
  // Lighthouse.
  mark('#3f6b3a', '<path d="M9 19l1-11h4l1 11z"/><path d="M10 8l2-3 2 3"/><path d="M5 11l3 1M19 11l-3 1"/>'),
  // Anchor.
  mark('#5b4a8c', '<circle cx="12" cy="6" r="1.800"/><path d="M12 8v11M7 12h10M5 14c0 3 3 5 7 5s7-2 7-5"/>'),
  // Coin slot.
  mark('#7a6420', '<circle cx="12" cy="12" r="7"/><path d="M12 8v8M9.500 10c0-1 1-1.500 2.500-1.500s2.500.600 2.500 1.500-1 1.300-2.500 1.500-2.500.600-2.500 1.500 1 1.500 2.500 1.500 2.500-.500 2.500-1.500"/>'),
]

/** A mark for a cost centre. Known words pick their own glyph; any other name gets a stable one. */
export function centreArt(name: string): string {
  const n = name.toLowerCase()
  if (/boat|engine|vehicle|fuel/.test(n)) return marks[0]
  if (/surviv|gear|kit|rope/.test(n)) return marks[1]
  if (/aid|medic/.test(n)) return marks[2]
  if (/station|house|hut|base/.test(n)) return marks[3]
  if (/train|course/.test(n)) return marks[4]
  if (/fund|donat/.test(n)) return marks[5]
  let sum = 0
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i)
  return marks[sum % marks.length]
}
