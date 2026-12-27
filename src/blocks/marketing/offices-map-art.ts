/** Hand-drawn pegboard scenes for the lending library branches, as SVG data URIs. Each branch has a signature tool. */
export type BranchArt = 'hammer' | 'saw' | 'spade' | 'wrench' | 'ladder' | 'drill' | 'wheel' | 'roller'

type Tone = { bg: string; fg: string; ink: string }

const tones: Record<BranchArt, Tone> = {
  hammer: { bg: '#f3e3c9', fg: '#b5651d', ink: '#4a2c12' },
  saw: { bg: '#d9e6ec', fg: '#6f8794', ink: '#1f3b49' },
  spade: { bg: '#dcebd2', fg: '#6a9a4d', ink: '#2c4a1c' },
  wrench: { bg: '#e6dcef', fg: '#8a6bb0', ink: '#3a2557' },
  ladder: { bg: '#f1d9d3', fg: '#c46a58', ink: '#5a2218' },
  drill: { bg: '#d6e8e1', fg: '#3f9c80', ink: '#154236' },
  wheel: { bg: '#f4ebc6', fg: '#c2a02a', ink: '#4f4210' },
  roller: { bg: '#dbe0f3', fg: '#5b72c4', ink: '#1d2a5c' },
}

const tools: Record<BranchArt, (t: Tone) => string> = {
  hammer: (t) =>
    `<g transform="rotate(-35 120 60)"><rect x="112" y="26" width="16" height="92" rx="5" fill="${t.ink}"/><rect x="82" y="16" width="76" height="24" rx="5" fill="${t.fg}"/></g>`,
  saw: (t) =>
    `<path d="M94 38H196L180 74H94z" fill="${t.fg}"/><path d="M94 74l9 9 9-9 9 9 9-9 9 9 9-9 9 9 9-9 9 9 4-9z" fill="${t.fg}"/>` +
    `<path d="M50 34h48v52H50a13 13 0 0 1 0-52z" fill="${t.ink}"/><circle cx="66" cy="60" r="8" fill="${t.bg}"/>`,
  spade: (t) =>
    `<path d="M94 16h52c0 30-8 50-26 58-18-8-26-28-26-58z" fill="${t.fg}"/><rect x="116" y="70" width="8" height="38" fill="${t.ink}"/><rect x="102" y="104" width="36" height="9" rx="4" fill="${t.ink}"/>`,
  wrench: (t) =>
    `<g transform="rotate(-30 120 60)"><rect x="110" y="34" width="20" height="82" rx="7" fill="${t.fg}"/><path d="M96 8h14v24h20V8h14v32a24 24 0 0 1-48 0z" fill="${t.ink}"/></g>`,
  ladder: (t) =>
    `<rect x="86" y="6" width="9" height="108" rx="3" fill="${t.ink}"/><rect x="145" y="6" width="9" height="108" rx="3" fill="${t.ink}"/>` +
    [20, 42, 64, 86].map((y) => `<rect x="95" y="${y}" width="50" height="7" fill="${t.fg}"/>`).join(''),
  drill: (t) =>
    `<rect x="64" y="32" width="88" height="32" rx="10" fill="${t.fg}"/><path d="M92 64h28l-8 46H84z" fill="${t.ink}"/><rect x="152" y="44" width="42" height="7" fill="${t.ink}"/><rect x="72" y="40" width="22" height="8" rx="3" fill="${t.bg}"/>`,
  wheel: (t) =>
    `<circle cx="120" cy="60" r="46" fill="none" stroke="${t.ink}" stroke-width="7"/><circle cx="120" cy="60" r="8" fill="${t.fg}"/>` +
    [0, 45, 90, 135].map((a) => `<line x1="120" y1="18" x2="120" y2="102" stroke="${t.fg}" stroke-width="3" transform="rotate(${a} 120 60)"/>`).join(''),
  roller: (t) =>
    `<rect x="62" y="24" width="96" height="30" rx="9" fill="${t.fg}"/><path d="M158 39h22v26h-48v14" fill="none" stroke="${t.ink}" stroke-width="6" stroke-linejoin="round"/><rect x="125" y="78" width="14" height="36" rx="6" fill="${t.ink}"/>`,
}

/** A wide drawing of one tool on a pegboard. */
export function branchArt(kind: BranchArt): string {
  const t = tones[kind]
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120">` +
    `<defs><pattern id="p" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="1.5" fill="${t.ink}" opacity=".28"/></pattern></defs>` +
    `<rect width="240" height="120" fill="${t.bg}"/><rect width="240" height="120" fill="url(#p)"/>` +
    tools[kind](t) +
    `</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
