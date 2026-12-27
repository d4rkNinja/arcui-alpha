/** Small clock scenes for the link preview cards, drawn as inline SVG data URIs. */
const svg = (body: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

/** A belfry with a round clock face and a hanging bell. */
const belfry = svg(
  '<rect width="320" height="200" fill="#1f2a3d"/>' +
    '<circle cx="240" cy="44" r="18" fill="#f3e3b3"/>' +
    '<rect x="112" y="40" width="96" height="160" fill="#4a5a78"/>' +
    '<path d="M104 44 L160 6 L216 44 Z" fill="#33415c"/>' +
    '<circle cx="160" cy="86" r="26" fill="#f3e3b3" stroke="#2b3550" stroke-width="4"/>' +
    '<path d="M160 86 V68 M160 86 L173 94" stroke="#2b3550" stroke-width="4" stroke-linecap="round" fill="none"/>' +
    '<rect x="138" y="128" width="44" height="72" rx="22" fill="#1f2a3d"/>' +
    '<path d="M148 150 Q148 134 160 134 Q172 134 172 150 L176 166 H144 Z" fill="#d9a441"/>' +
    '<circle cx="160" cy="170" r="4" fill="#8a5d12"/>' +
    '<g fill="#f3e3b3"><circle cx="40" cy="30" r="2"/><circle cx="80" cy="64" r="1.5"/><circle cx="286" cy="110" r="2"/><circle cx="26" cy="120" r="1.5"/></g>',
)

/** A sundial plate with a long shadow and hour marks. */
const sundial = svg(
  '<rect width="320" height="200" fill="#e9dcc0"/>' +
    '<ellipse cx="160" cy="124" rx="118" ry="52" fill="#c8b48a"/>' +
    '<ellipse cx="160" cy="118" rx="108" ry="44" fill="#f2e8cf" stroke="#8a7650" stroke-width="3"/>' +
    '<g stroke="#8a7650" stroke-width="3" stroke-linecap="round"><path d="M60 118 H76"/><path d="M244 118 H260"/><path d="M160 78 V88"/><path d="M92 90 L100 98"/><path d="M228 90 L220 98"/></g>' +
    '<path d="M160 118 L160 54 L206 118 Z" fill="#4b6a62"/>' +
    '<path d="M160 118 L206 118 L252 150 L190 150 Z" fill="#3a4f49" opacity="0.35"/>' +
    '<circle cx="262" cy="36" r="20" fill="#e8a33d"/>',
)

/** An orrery: a brass sun with rings and two small planets. */
const orrery = svg(
  '<rect width="320" height="200" fill="#2d2540"/>' +
    '<g fill="none" stroke="#c9a24d" stroke-width="2"><ellipse cx="160" cy="100" rx="130" ry="46"/><ellipse cx="160" cy="100" rx="86" ry="30"/><ellipse cx="160" cy="100" rx="130" ry="46" transform="rotate(-24 160 100)"/></g>' +
    '<circle cx="160" cy="100" r="22" fill="#f0b94a"/>' +
    '<circle cx="62" cy="86" r="9" fill="#7fb4a7"/>' +
    '<circle cx="232" cy="124" r="12" fill="#c76f5a"/>' +
    '<circle cx="246" cy="116" r="3.5" fill="#ece0c4"/>' +
    '<g fill="#ece0c4"><circle cx="30" cy="30" r="1.5"/><circle cx="290" cy="40" r="2"/><circle cx="140" cy="176" r="1.5"/><circle cx="270" cy="170" r="1.5"/></g>',
)

export const linkArt = { belfry, sundial, orrery }
