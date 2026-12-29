/**
 * Drawn pictures for the sample moodboard, 320 by 368, as SVG data URIs so the samples need no remote images.
 * Colors are literals because this is artwork.
 */
const scene = (sky: [string, string], body: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 368" preserveAspectRatio="xMidYMid slice">` +
      `<defs><linearGradient id="k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>` +
      `<rect width="320" height="368" fill="url(#k)"/>${body}</svg>`,
  )}`

export const folderArt = {
  coast: scene(['#7db4dc', '#f3e6cf'], '<circle cx="232" cy="92" r="34" fill="#fff3d1"/><rect y="222" width="320" height="146" fill="#1f6f8b"/><path d="M0 222c60-40 96-10 130 0H0z" fill="#3d6b52"/><path d="M0 290c80-22 150 16 230 0s70-8 90-4v82H0z" fill="#e8c999"/><path d="M0 290c80-22 150 16 230 0s70-8 90-4" fill="none" stroke="#fff" stroke-width="5"/>'),
  dunes: scene(['#f2a66a', '#fbe3b4'], '<circle cx="90" cy="120" r="44" fill="#fff1c9"/><path d="M0 230c90-70 170-40 240 0s60 10 80-6v144H0z" fill="#d9874f"/><path d="M0 292c110-60 190 30 320-30v106H0z" fill="#a95733"/>'),
  towers: scene(['#b9c9d8', '#eef0ee'], '<rect x="36" y="120" width="72" height="248" fill="#34495e"/><rect x="124" y="64" width="80" height="304" fill="#c4553d"/><rect x="220" y="164" width="68" height="204" fill="#e0b04a"/><g fill="#fff" opacity=".55">' + Array.from({ length: 8 }, (_, i) => `<rect x="52" y="${142 + i * 28}" width="40" height="10"/><rect x="142" y="${88 + i * 34}" width="44" height="14"/><rect x="234" y="${186 + i * 24}" width="40" height="9"/>`).join('') + '</g>'),
  meadow: scene(['#a8d4e6', '#f4f1d8'], '<path d="M0 236c70-64 150-64 220-10s80 10 100 0v142H0z" fill="#7ea75a"/><path d="M0 286c90-44 200-10 320-46v128H0z" fill="#4f7d43"/><g fill="#f4d35e">' + Array.from({ length: 26 }, (_, i) => `<circle cx="${(i * 89) % 320}" cy="${296 + ((i * 37) % 64)}" r="${3 + (i % 3)}"/>`).join('') + '</g>'),
  night: scene(['#131b3a', '#4a4f7d'], '<circle cx="224" cy="96" r="30" fill="#f3efdc"/><g fill="#fff">' + Array.from({ length: 34 }, (_, i) => `<circle cx="${(i * 97) % 320}" cy="${(i * 53) % 220}" r="${1 + (i % 2)}" opacity="${0.4 + (i % 4) / 8}"/>`).join('') + '</g><path d="M0 300 90 178l58 72 60-92 112 142v68H0z" fill="#0d1228"/>'),
  still: scene(['#e9ded0', '#d9c8b4'], '<rect y="262" width="320" height="106" fill="#b89a7c"/><path d="M92 262c-34-20-40-96 10-116v-30h34v30c50 20 44 96 10 116z" fill="#2f6f66"/><circle cx="214" cy="226" r="40" fill="#cf5b3c"/><circle cx="254" cy="246" r="22" fill="#e3a83f"/><path d="M119 118c-4-40 14-70 40-84M119 118c0-34-20-52-44-62" stroke="#5d6b45" stroke-width="5" fill="none"/>'),
  arches: scene(['#f6c9a8', '#f8e6d2'], '<rect y="300" width="320" height="68" fill="#c98a68"/><path d="M28 300V150a62 62 0 01124 0v150h-30V156a32 32 0 00-64 0v144z" fill="#b5573c"/><path d="M168 300V150a62 62 0 01124 0v150h-30V156a32 32 0 00-64 0v144z" fill="#d9775a"/>'),
} as const
