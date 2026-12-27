/** Drawn artwork for the cabin board preview: a grey cabin docked at a valley platform at dusk, with the cable rising to a far tower. Colors are literals because this is artwork. */
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3f7a"/><stop offset=".6" stop-color="#b98aa6"/><stop offset="1" stop-color="#f3c79a"/></linearGradient>
<linearGradient id="hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a5b86"/><stop offset="1" stop-color="#34385c"/></linearGradient>
</defs>
<rect width="640" height="360" fill="url(#sky)"/>
<circle cx="500" cy="92" r="30" fill="#fff0c2" opacity=".8"/>
<path d="M0 220 80 170 150 205 240 140 330 200 420 150 520 205 640 160V360H0z" fill="url(#hill)" opacity=".8"/>
<path d="M0 285 120 250 220 275 330 240 450 275 640 245V360H0z" fill="#262a48"/>
<path d="M120 70 640 20" stroke="#1b1e33" stroke-width="3" fill="none"/>
<path d="M600 22V250" stroke="#1b1e33" stroke-width="6"/>
<path d="M580 250 600 40 620 250" stroke="#1b1e33" stroke-width="3" fill="none"/>
<rect x="30" y="190" width="300" height="12" fill="#1b1e33"/>
<rect x="50" y="202" width="14" height="108" fill="#1b1e33"/><rect x="296" y="202" width="14" height="108" fill="#1b1e33"/>
<path d="M20 190 180 150 340 190z" fill="#c8402f"/>
<circle cx="180" cy="116" r="30" fill="none" stroke="#1b1e33" stroke-width="6"/>
<path d="M150 116H210M180 86V146" stroke="#1b1e33" stroke-width="3"/>
<path d="M180 116 640 40" stroke="#1b1e33" stroke-width="3" fill="none"/>
<path d="M180 116V158" stroke="#1b1e33" stroke-width="4"/>
<path d="M118 158H242L232 188H128z" fill="#c4ccd6"/>
<path d="M118 158H242V166H118z" fill="#c8402f"/>
<rect x="132" y="170" width="28" height="14" fill="#ffd27a"/><rect x="168" y="170" width="28" height="14" fill="#ffd27a"/><rect x="204" y="170" width="24" height="14" fill="#ffd27a"/>
<rect x="0" y="310" width="640" height="50" fill="#1b1e33"/>
<circle cx="60" cy="300" r="4" fill="#ffd27a"/><circle cx="300" cy="300" r="4" fill="#ffd27a"/>
</svg>`

export const cabinArt = `data:image/svg+xml,${encodeURIComponent(svg)}`
