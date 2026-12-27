/** Hand drawn scene for the sample pool log: a tide pool at first light with a starfish, an anemone and a sea slug. */

function starfish(cx: number, cy: number, outer: number, inner: number): string {
  const points: string[] = []
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner
    const angle = (Math.PI / 5) * i - Math.PI / 2
    points.push(`${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`)
  }
  return `<polygon points="${points.join(' ')}" fill="#e07a4f" stroke="#a9502e" stroke-width="2" stroke-linejoin="round"/>`
}

function anemone(cx: number, cy: number): string {
  let out = ''
  for (let i = 0; i < 11; i += 1) {
    const angle = Math.PI + (Math.PI / 10) * i
    const x2 = cx + Math.cos(angle) * 26
    const y2 = cy + Math.sin(angle) * 26
    out += `<path d="M${cx} ${cy} L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="#d96ba0" stroke-width="4" stroke-linecap="round"/>`
  }
  return `${out}<ellipse cx="${cx}" cy="${cy}" rx="14" ry="7" fill="#b84f86"/>`
}

const scene = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 210">
<rect width="480" height="210" fill="#2b4a5e"/>
<path d="M0 0h480v54c-60 14-110 6-170 18S120 70 0 56z" fill="#4a4a52"/>
<path d="M0 210v-40c70-14 130 2 200-6s190 6 280-8v54z" fill="#3b3b44"/>
<ellipse cx="240" cy="118" rx="196" ry="64" fill="#3f8f9b"/>
<ellipse cx="240" cy="118" rx="152" ry="44" fill="#5fb3ba"/>
<ellipse cx="200" cy="104" rx="60" ry="9" fill="none" stroke="#bfe6e8" stroke-width="2"/>
<ellipse cx="300" cy="130" rx="46" ry="7" fill="none" stroke="#bfe6e8" stroke-width="2"/>
${starfish(166, 124, 24, 10)}
${anemone(300, 140)}
<ellipse cx="372" cy="98" rx="20" ry="8" fill="#8a5fd0"/>
<path d="M386 92l6-8M390 95l7-5" stroke="#8a5fd0" stroke-width="2.5" stroke-linecap="round"/>
<circle cx="430" cy="30" r="16" fill="#f3c97a"/>
</svg>`

/** The pool log photo as an image source. */
export const POOL_PHOTO = `data:image/svg+xml,${encodeURIComponent(scene)}`
