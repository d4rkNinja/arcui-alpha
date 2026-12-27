const svg = (body: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${body}</svg>`)}`

/** Four small scenes from the apiary for the log: a brood frame, a shelf of honey jars, hive boxes in a meadow and a smoker. */
export const logPhotos = [
  svg(
    '<rect width="120" height="120" fill="#f3e2b3"/>' +
    '<rect x="8" y="14" width="104" height="92" rx="4" fill="#c98a2b"/>' +
    '<g fill="#e8b74e" stroke="#a86f1c" stroke-width="2">' +
    '<path d="M30 30 l9 5 v10 l-9 5 l-9 -5 v-10 Z"/><path d="M52 30 l9 5 v10 l-9 5 l-9 -5 v-10 Z"/><path d="M74 30 l9 5 v10 l-9 5 l-9 -5 v-10 Z"/><path d="M96 30 l9 5 v10 l-9 5 l-9 -5 v-10 Z"/>' +
    '<path d="M41 52 l9 5 v10 l-9 5 l-9 -5 v-10 Z"/><path d="M63 52 l9 5 v10 l-9 5 l-9 -5 v-10 Z"/><path d="M85 52 l9 5 v10 l-9 5 l-9 -5 v-10 Z"/>' +
    '<path d="M30 74 l9 5 v10 l-9 5 l-9 -5 v-10 Z"/><path d="M52 74 l9 5 v10 l-9 5 l-9 -5 v-10 Z"/><path d="M74 74 l9 5 v10 l-9 5 l-9 -5 v-10 Z"/>' +
    '</g>' +
    '<ellipse cx="62" cy="64" rx="6" ry="4" fill="#3b2a12"/><path d="M60 60 v8 M64 60 v8" stroke="#f3e2b3" stroke-width="1.5"/>',
  ),
  svg(
    '<rect width="120" height="120" fill="#efe6d2"/>' +
    '<rect x="0" y="88" width="120" height="8" fill="#7a5a34"/>' +
    '<rect x="0" y="40" width="120" height="6" fill="#7a5a34"/>' +
    '<g fill="#d9942a"><rect x="12" y="52" width="22" height="34" rx="4"/><rect x="42" y="52" width="22" height="34" rx="4"/><rect x="72" y="52" width="22" height="34" rx="4"/></g>' +
    '<g fill="#5a3d1c"><rect x="14" y="46" width="18" height="6" rx="2"/><rect x="44" y="46" width="18" height="6" rx="2"/><rect x="74" y="46" width="18" height="6" rx="2"/></g>' +
    '<g fill="#f6e7c1"><rect x="16" y="62" width="14" height="12" rx="2"/><rect x="46" y="62" width="14" height="12" rx="2"/><rect x="76" y="62" width="14" height="12" rx="2"/></g>' +
    '<g fill="#d9942a"><rect x="100" y="14" width="14" height="26" rx="3"/><rect x="82" y="14" width="14" height="26" rx="3"/></g>',
  ),
  svg(
    '<rect width="120" height="120" fill="#cfe6d9"/>' +
    '<rect y="76" width="120" height="44" fill="#6f9a52"/>' +
    '<g fill="#f2efe4" stroke="#8a8272" stroke-width="2"><rect x="14" y="56" width="26" height="12"/><rect x="14" y="68" width="26" height="12"/><rect x="48" y="62" width="26" height="12"/><rect x="48" y="74" width="26" height="12"/><rect x="48" y="50" width="26" height="12"/><rect x="82" y="60" width="26" height="12"/><rect x="82" y="72" width="26" height="12"/></g>' +
    '<g fill="#d94f7a"><circle cx="20" cy="100" r="3"/><circle cx="58" cy="104" r="3"/><circle cx="96" cy="98" r="3"/></g>' +
    '<circle cx="96" cy="22" r="10" fill="#f4d35e"/>',
  ),
  svg(
    '<rect width="120" height="120" fill="#e4e1d8"/>' +
    '<rect x="34" y="52" width="36" height="46" rx="6" fill="#8d8f93"/>' +
    '<rect x="30" y="44" width="44" height="12" rx="4" fill="#5d5f63"/>' +
    '<path d="M70 62 L102 38 L108 48 L74 74 Z" fill="#6b4a2a"/>' +
    '<path d="M44 44 Q40 24 52 14" fill="none" stroke="#a9a9a6" stroke-width="6" stroke-linecap="round"/>' +
    '<circle cx="52" cy="76" r="8" fill="#c14a2f"/>',
  ),
]
