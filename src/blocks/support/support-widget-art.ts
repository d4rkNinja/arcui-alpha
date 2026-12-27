/** Hand drawn narrowboat on a canal, used as the picture on the sample hire page. Colours are literals because this is artwork. */
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 132" role="img" aria-label="A narrowboat moored beside a towpath">
<rect width="320" height="132" fill="#e8efe6"/>
<rect y="70" width="320" height="62" fill="#9fc3c4"/>
<path d="M0 78h320M0 92h320M0 108h320" stroke="#7fa9ab" stroke-width="1" stroke-dasharray="14 10" fill="none"/>
<path d="M0 70c40-10 70-4 110-12s90-8 130-2 60 8 80 4v16H0z" fill="#7ea36a"/>
<path d="M24 70v-22M32 70V44M40 70V50M280 70V46M289 70V52" stroke="#4e7a45" stroke-width="3" stroke-linecap="round"/>
<path d="M60 84h196l-10 22H78z" fill="#1f4e5f"/>
<rect x="84" y="62" width="120" height="24" rx="2" fill="#b4372f"/>
<rect x="84" y="58" width="120" height="6" fill="#7d2420"/>
<rect x="96" y="68" width="16" height="10" fill="#f3e7c0"/>
<rect x="120" y="68" width="16" height="10" fill="#f3e7c0"/>
<rect x="144" y="68" width="16" height="10" fill="#f3e7c0"/>
<rect x="168" y="68" width="16" height="10" fill="#f3e7c0"/>
<rect x="212" y="70" width="28" height="16" fill="#e0b84a"/>
<rect x="152" y="46" width="8" height="12" fill="#2b2b2b"/>
<path d="M156 44c-4-6 4-8 0-14M158 40c4-5-2-8 2-13" stroke="#ffffff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>
<path d="M60 106c60 6 130 6 196 0" stroke="#ffffff" stroke-width="2" fill="none" opacity=".5"/>
</svg>`

export const narrowboatArt = `data:image/svg+xml,${encodeURIComponent(svg)}`
