const uri = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`

/** Shared frame: sky above a ground band, 160 by 176, drawn to be cropped to fit. */
function scene(sky: string, ground: string, body: string): string {
  return uri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 176" preserveAspectRatio="xMidYMid slice">` +
      `<rect width="160" height="176" fill="${sky}"/><rect y="112" width="160" height="64" fill="${ground}"/>${body}</svg>`,
  )
}

const beanPoles =
  `<g stroke="#7a5a3a" stroke-width="3" stroke-linecap="round"><path d="M80 24 40 140"/><path d="M80 24 120 140"/><path d="M80 24 80 150"/></g>` +
  `<g fill="#4f8a3c"><circle cx="70" cy="62" r="6"/><circle cx="90" cy="78" r="6"/><circle cx="62" cy="96" r="7"/><circle cx="98" cy="108" r="7"/><circle cx="80" cy="124" r="7"/></g>` +
  `<g fill="#d8563a"><circle cx="76" cy="46" r="3"/><circle cx="92" cy="94" r="3"/><circle cx="66" cy="112" r="3"/></g>`

const tomatoRow = [30, 64, 98, 132]
  .map((x) => `<path d="M${x} 150V58" stroke="#7a5a3a" stroke-width="3"/><circle cx="${x}" cy="76" r="9" fill="#cf4a35"/><circle cx="${x + 8}" cy="102" r="9" fill="#d9573d"/><circle cx="${x - 7}" cy="126" r="9" fill="#cf4a35"/><path d="M${x - 14} 62q14-14 28 0" stroke="#4f8a3c" stroke-width="5" fill="none"/>`)
  .join('')

const compostBays = [12, 58, 104]
  .map((x, i) => `<rect x="${x}" y="70" width="44" height="70" fill="${['#8a6a46', '#6f5236', '#9a7a52'][i]}"/><path d="M${x} 86h44M${x} 102h44M${x} 118h44" stroke="#4b3622" stroke-width="2"/><rect x="${x + 6}" y="${126 - i * 12}" width="32" height="${14 + i * 12}" fill="#4a3a28"/>`)
  .join('')

const waterButt =
  `<rect x="52" y="52" width="56" height="84" rx="8" fill="#4d7f9a"/><path d="M52 76h56M52 112h56" stroke="#2f5d75" stroke-width="3"/>` +
  `<rect x="46" y="46" width="68" height="10" rx="4" fill="#2f5d75"/><rect x="104" y="118" width="14" height="6" fill="#d7a43b"/><path d="M118 121h16v22" stroke="#d7a43b" stroke-width="4" fill="none"/>` +
  `<path d="M80 12v34" stroke="#8a8f94" stroke-width="5"/>`

const shed =
  `<rect x="26" y="70" width="108" height="70" fill="#b5875a"/><path d="M18 74 80 36l62 38Z" fill="#6a4a34"/>` +
  `<path d="M26 90h108M26 110h108M26 128h108" stroke="#8c6640" stroke-width="2"/>` +
  `<rect x="64" y="94" width="32" height="46" fill="#3f5f4a"/><circle cx="90" cy="118" r="2.5" fill="#e8d9a8"/><rect x="104" y="84" width="20" height="18" fill="#cfe3ea"/>`

const sunflowers = [28, 62, 98, 132]
  .map((x, i) => {
    const y = [50, 36, 60, 44][i]
    const petals = Array.from({ length: 8 }, (_, k) => `<ellipse cx="${x}" cy="${y - 13}" rx="4.5" ry="9" fill="#e8b92f" transform="rotate(${k * 45} ${x} ${y})"/>`).join('')
    return `<path d="M${x} ${y}V150" stroke="#4f8a3c" stroke-width="4"/><path d="M${x} 100q-16-4-18-18 14 2 18 18Z" fill="#4f8a3c"/>${petals}<circle cx="${x}" cy="${y}" r="8" fill="#5a3c22"/>`
  })
  .join('')

const polytunnel =
  `<path d="M14 140V98a66 52 0 0 1 132 0v42Z" fill="#e9f1ee" fill-opacity=".75" stroke="#8aa9a0" stroke-width="3"/>` +
  `<path d="M47 140V80M80 140V50M113 140V80" stroke="#8aa9a0" stroke-width="2"/>` +
  `<g fill="#5f9a46"><rect x="26" y="120" width="108" height="8" rx="3"/><circle cx="40" cy="112" r="6"/><circle cx="64" cy="110" r="6"/><circle cx="88" cy="112" r="6"/><circle cx="112" cy="110" r="6"/></g>`

/** Seven small drawings from one plot, shaped to crop into index cards. */
export const folderArt = {
  beans: scene('#cfe3ea', '#8aa56b', beanPoles),
  tomatoes: scene('#d9e8ee', '#93ad72', tomatoRow),
  compost: scene('#dbe6ee', '#9bb07a', compostBays),
  butt: scene('#d4e5ec', '#8fab70', waterButt),
  shed: scene('#d8e7ee', '#8fa86f', shed),
  sunflowers: scene('#e4eef0', '#98ae75', sunflowers),
  tunnel: scene('#d3e4ea', '#8da870', polytunnel),
}
