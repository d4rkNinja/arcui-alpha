/** Product artwork for the sample store, drawn as SVG data URIs: a lit sweep, a table edge and a contact shadow. */
const svg = (wall: [string, string], floor: [string, string], shadow: { cx: number; rx: number }, body: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">` +
      `<defs><linearGradient id="w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${wall[0]}"/><stop offset="1" stop-color="${wall[1]}"/></linearGradient>` +
      `<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${floor[0]}"/><stop offset="1" stop-color="${floor[1]}"/></linearGradient>` +
      `<radialGradient id="s"><stop offset="0" stop-color="#000" stop-opacity=".38"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>` +
      `<rect width="400" height="300" fill="url(#w)"/><path d="M250 0h90L190 214h-90z" fill="#fff" opacity=".09"/>` +
      `<rect y="214" width="400" height="86" fill="url(#f)"/>` +
      `<ellipse cx="${shadow.cx}" cy="240" rx="${shadow.rx}" ry="16" fill="url(#s)"/>${body}</svg>`,
  )}`

export const storeArt = {
  lamp: svg(
    ['#2f6158', '#1d423c'], ['#c79a6b', '#a97d52'], { cx: 196, rx: 96 },
    `<ellipse cx="190" cy="235" rx="52" ry="11" fill="#b9bfc1"/><ellipse cx="190" cy="231" rx="52" ry="11" fill="#e4e8e9"/>` +
      `<path d="M190 228L152 148l66-66" fill="none" stroke="#dfe3e4" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<circle cx="152" cy="148" r="9" fill="#9aa1a4"/><path d="M204 66l48-16 46 58-92 30z" fill="#eef1f1"/><path d="M252 50l46 58-30 10z" fill="#c9cfd1"/>` +
      `<ellipse cx="252" cy="123" rx="48" ry="11" transform="rotate(-18 252 123)" fill="#ffe6ad"/>`,
  ),
  bottle: svg(
    ['#eadfcb', '#d6c4a5'], ['#c3ab87', '#a88f6b'], { cx: 214, rx: 72 },
    `<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3c7286"/><stop offset=".35" stop-color="#6ba3b5"/><stop offset="1" stop-color="#2b566a"/></linearGradient></defs>` +
      `<path d="M174 108c0-14 12-22 12-30v-8h28v8c0 8 12 16 12 30v122c0 6-5 10-11 10h-30c-6 0-11-4-11-10z" fill="url(#b)"/>` +
      `<rect x="182" y="46" width="36" height="26" rx="6" fill="#35383b"/><rect x="182" y="46" width="12" height="26" rx="4" fill="#55595d"/>` +
      `<rect x="184" y="112" width="6" height="104" rx="3" fill="#fff" opacity=".35"/>`,
  ),
  mug: svg(
    ['#e7b9a0', '#cf8f73'], ['#b06f55', '#935842'], { cx: 204, rx: 92 },
    `<path d="M236 134h16c22 0 32 14 32 30s-10 32-32 34h-18v-17h16c11-1 17-8 17-17s-6-14-17-14h-14z" fill="#e9e3d7"/>` +
      `<path d="M138 112h108v98c0 17-14 30-31 30h-46c-17 0-31-13-31-30z" fill="#f6f2e9"/>` +
      `<path d="M212 112h34v98c0 17-14 30-31 30h-8c10-8 15-18 15-32z" fill="#ded6c6"/>` +
      `<ellipse cx="192" cy="112" rx="54" ry="11" fill="#fffdf7"/><ellipse cx="192" cy="113" rx="45" ry="7" fill="#5a3524"/>` +
      `<path d="M176 92c-9-12 8-20 0-34M204 90c-8-10 7-17 0-28" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/>`,
  ),
  headphones: svg(
    ['#c3cbdc', '#9ca8c2'], ['#8490ab', '#6c7894'], { cx: 200, rx: 116 },
    `<path d="M128 178v-30c0-52 30-94 72-94s72 42 72 94v30" fill="none" stroke="#2b2f36" stroke-width="15" stroke-linecap="round"/>` +
      `<path d="M140 112c12-30 34-47 60-47s48 17 60 47" fill="none" stroke="#50565f" stroke-width="7" stroke-linecap="round"/>` +
      `<rect x="100" y="152" width="52" height="86" rx="25" fill="#343941"/><rect x="138" y="160" width="20" height="70" rx="10" fill="#1d2025"/>` +
      `<rect x="248" y="152" width="52" height="86" rx="25" fill="#343941"/><rect x="242" y="160" width="20" height="70" rx="10" fill="#1d2025"/>` +
      `<rect x="108" y="166" width="7" height="50" rx="3.5" fill="#fff" opacity=".22"/><rect x="286" y="166" width="7" height="50" rx="3.5" fill="#fff" opacity=".14"/>`,
  ),
}
