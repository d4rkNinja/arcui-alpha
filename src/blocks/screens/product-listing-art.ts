// Original flat product illustrations, drawn locally so the sample store needs no remote images.
export type ProductShape = 'backpack' | 'bottle' | 'mug' | 'tee' | 'sweatshirt' | 'notebook' | 'lamp' | 'beanie' | 'tote' | 'charger' | 'pen' | 'blank'

const shapes: Record<ProductShape, string> = {
  backpack: '<path d="M168 104c0-42 64-42 64 0" fill="none" stroke="D" stroke-width="12"/><path d="M118 176c0-92 164-92 164 0v132c0 18-10 28-28 28H146c-18 0-28-10-28-28Z" fill="url(#o)"/><path d="M142 232h116v74c0 8-6 14-14 14h-88c-8 0-14-6-14-14Z" fill="D" opacity=".55"/><path d="M156 248h88" stroke="L" stroke-width="6" stroke-linecap="round"/><path d="M118 196c-20 10-20 100 0 112M282 196c20 10 20 100 0 112" fill="none" stroke="D" stroke-width="12"/>',
  bottle: '<rect x="176" y="62" width="48" height="34" rx="8" fill="D"/><path d="M180 96h40v18c22 14 30 28 30 52v156c0 12-8 18-18 18h-64c-10 0-18-6-18-18V166c0-24 8-38 30-52Z" fill="url(#o)"/><rect x="150" y="196" width="100" height="74" fill="L" opacity=".75"/><path d="M168 134v176" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".35"/>',
  mug: '<path d="M262 184h18c46 0 46 90 0 90h-18" fill="none" stroke="D" stroke-width="22"/><path d="M118 150h150v158c0 18-12 28-30 28h-90c-18 0-30-10-30-28Z" fill="url(#o)"/><ellipse cx="193" cy="150" rx="75" ry="16" fill="D"/><ellipse cx="193" cy="153" rx="62" ry="10" fill="hsl(24 40% 24%)"/><path d="M140 184v112" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".3"/>',
  tee: '<path d="M148 92 92 122l-28 62 50 22 14-24v154h144V182l14 24 50-22-28-62-56-30c-12 30-92 30-104 0Z" fill="url(#o)"/><path d="M148 92c12 36 92 36 104 0" fill="none" stroke="D" stroke-width="10"/>',
  sweatshirt: '<path d="M146 90 96 112 56 292l42 10 30-112v140h144V190l30 112 42-10-40-180-50-22c-12 28-96 28-108 0Z" fill="url(#o)"/><path d="M146 90c12 34 96 34 108 0M128 308h144M58 282l42 10M342 282l-42 10" fill="none" stroke="D" stroke-width="10"/>',
  notebook: '<rect x="128" y="76" width="160" height="246" rx="14" fill="D"/><rect x="116" y="68" width="160" height="246" rx="14" fill="url(#o)"/><path d="M146 68v246" stroke="D" stroke-width="6" opacity=".6"/><rect x="172" y="118" width="76" height="40" rx="6" fill="L"/><path d="M250 68v246" stroke="hsl(24 30% 22%)" stroke-width="8"/>',
  lamp: '<ellipse cx="200" cy="328" rx="72" ry="14" fill="D"/><path d="M194 190h12v136h-12Z" fill="D"/><path d="M106 196c0-124 188-124 188 0Z" fill="url(#o)"/><ellipse cx="200" cy="196" rx="94" ry="10" fill="L"/>',
  beanie: '<circle cx="200" cy="108" r="28" fill="D"/><path d="M112 276c0-188 176-188 176 0Z" fill="url(#o)"/><rect x="104" y="262" width="192" height="64" rx="18" fill="D"/><path d="M132 270v48M166 270v48M200 270v48M234 270v48M268 270v48" stroke="L" stroke-width="6" opacity=".4"/>',
  tote: '<path d="M154 158c0-108 92-108 92 0" fill="none" stroke="D" stroke-width="13"/><path d="M106 150h188l18 182H88Z" fill="url(#o)"/><path d="M106 150h188l3 26H103Z" fill="D" opacity=".4"/><circle cx="200" cy="246" r="28" fill="none" stroke="D" stroke-width="10"/>',
  charger: '<ellipse cx="200" cy="286" rx="124" ry="48" fill="D"/><ellipse cx="200" cy="268" rx="124" ry="48" fill="url(#o)"/><ellipse cx="200" cy="268" rx="62" ry="22" fill="none" stroke="L" stroke-width="7"/><path d="M322 270c44 0 40 56 78 62" fill="none" stroke="D" stroke-width="9"/>',
  pen: '<g transform="rotate(38 200 200)"><rect x="181" y="68" width="38" height="220" rx="10" fill="url(#o)"/><path d="M181 288h38l-19 50Z" fill="L"/><path d="m193 320 7 18 7-18Z" fill="D"/><rect x="181" y="68" width="38" height="44" rx="10" fill="D"/><path d="M214 84v84" stroke="L" stroke-width="7" stroke-linecap="round"/></g>',
  blank: '<path d="M112 168 200 128l88 40v116l-88 44-88-44Z" fill="url(#o)"/><path d="m112 168 88 42 88-42M200 210v118" fill="none" stroke="D" stroke-width="7"/>',
}

/** A square illustration of one product on a soft tinted backdrop, as a data URI. */
export function productArt(shape: ProductShape, hue: number): string {
  const dark = `hsl(${hue} 34% 28%)`
  const light = `hsl(${hue} 42% 88%)`
  const body = shapes[shape].replace(/"D"/g, `"${dark}"`).replace(/"L"/g, `"${light}"`)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 34% 93%)"/><stop offset="1" stop-color="hsl(${hue} 28% 82%)"/></linearGradient><linearGradient id="o" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 40% 62%)"/><stop offset="1" stop-color="hsl(${hue} 38% 40%)"/></linearGradient></defs><rect width="400" height="400" fill="url(#b)"/><path d="M0 310h400v90H0Z" fill="hsl(${hue} 24% 78%)" opacity=".5"/><ellipse cx="206" cy="336" rx="118" ry="14" fill="hsl(${hue} 30% 25%)" opacity=".18"/>${body}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
