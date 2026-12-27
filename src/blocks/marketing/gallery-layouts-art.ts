/** Original artwork for the chandlery catalogue: small flat plates of boat gear, drawn as inline SVG. Colour literals live here on purpose. */
const plate = (background: string, body: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="${background}"/>${body}</svg>`)}`

export const plates = {
  lamp: plate(
    '#dbe7ec',
    '<path d="M78 56 Q100 26 122 56 Z" fill="#8a6a22"/><path d="M76 58 L124 58 L134 138 L66 138 Z" fill="#e8f2f5" stroke="#8a6a22" stroke-width="5"/><ellipse cx="100" cy="110" rx="10" ry="18" fill="#f4c54a"/><rect x="60" y="138" width="80" height="16" rx="4" fill="#c59a3b"/>',
  ),
  kettle: plate(
    '#f0e5de',
    '<path d="M70 108 Q100 40 130 108" fill="none" stroke="#1f3f5e" stroke-width="7" stroke-linecap="round"/><path d="M62 156 Q56 104 100 98 Q144 104 138 156 Z" fill="#2f5d8a"/><rect x="56" y="128" width="88" height="8" fill="#f5f7f8"/><path d="M138 120 Q168 110 162 82" fill="none" stroke="#1f3f5e" stroke-width="7" stroke-linecap="round"/>',
  ),
  compass: plate(
    '#e1e7d6',
    '<rect x="44" y="44" width="112" height="112" rx="10" fill="#8b5a2b"/><circle cx="100" cy="100" r="42" fill="#f3ead3" stroke="#5b3a1b" stroke-width="5"/><path d="M100 64 L110 100 L100 136 L90 100 Z" fill="#b53a2a"/><path d="M100 136 L90 100 L110 100 Z" fill="#2f4a6b"/><circle cx="100" cy="100" r="5" fill="#5b3a1b"/>',
  ),
  cleat: plate(
    '#ebe4d5',
    '<path d="M40 112 Q58 80 100 98 Q142 80 160 112 L148 126 Q122 104 100 118 Q78 104 52 126 Z" fill="#a8672d"/><rect x="84" y="116" width="32" height="34" fill="#82491a"/><circle cx="100" cy="132" r="5" fill="#d9a066"/>',
  ),
  flags: plate(
    '#d9e5ee',
    '<path d="M30 52 Q100 76 170 52" fill="none" stroke="#3a3f45" stroke-width="4"/><path d="M44 60 L76 66 L76 100 L44 94 Z" fill="#c23b2e"/><path d="M44 60 L60 63 L60 97 L44 94 Z" fill="#f4f4f0"/><path d="M92 68 L124 68 L124 102 L92 102 Z" fill="#2c5aa0"/><path d="M92 68 L124 68 L108 102 L92 102 Z" fill="#f2c230"/><path d="M140 66 L170 60 L170 94 L140 100 Z" fill="#f4f4f0"/><circle cx="155" cy="80" r="9" fill="#c23b2e"/>',
  ),
  tube: plate(
    '#e9dfcf',
    '<g transform="rotate(-28 100 100)"><rect x="46" y="86" width="108" height="28" fill="#3f6b5a"/><rect x="30" y="82" width="20" height="36" rx="4" fill="#244235"/><rect x="150" y="82" width="20" height="36" rx="4" fill="#244235"/><rect x="46" y="97" width="108" height="5" fill="#e9dfcf"/></g>',
  ),
}
