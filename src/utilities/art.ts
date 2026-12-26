/** Generated sample artwork: small SVG scenes as data URIs, so samples need no remote images. */
const uri = (body: string, w = 640, h = 480) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const grad = (id: string, from: string, to: string, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`

const room = (wall: string, floor: string, object: string) =>
  uri(`<defs>${grad('w', wall, floor)}${grad('l', '#ffffff', wall, 1, 1)}</defs><rect width="640" height="480" fill="url(#w)"/><path d="M90 0h120l150 480H180z" fill="url(#l)" opacity=".28"/><path d="M280 0h60l180 480h-90z" fill="#fff" opacity=".12"/><rect y="370" width="640" height="110" fill="${floor}"/><ellipse cx="320" cy="388" rx="190" ry="22" fill="#000" opacity=".18"/>${object}`)

const coast = (sky: string, sea: string, land: string, sun: string) =>
  uri(`<defs>${grad('s', sky, '#f6d9b8')}${grad('m', sea, '#0d3b66')}</defs><rect width="640" height="480" fill="url(#s)"/><circle cx="470" cy="120" r="46" fill="${sun}"/><path d="M0 250 130 150l90 80 70-60 120 90z" fill="${land}" opacity=".55"/><rect y="250" width="640" height="230" fill="url(#m)"/><path d="M0 480V300c120-40 190 40 280 70 80 30 130 60 150 110z" fill="${land}"/><path d="M40 330c100-10 190 40 230 80" stroke="#f3e2c7" stroke-width="22" fill="none"/><path d="M330 290h130M400 330h170M470 370h100" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".45"/>`)

export const art = {
  chair: room('#b9774a', '#6e4a35', `<path d="M180 250c0-70 60-95 140-95s140 25 140 95v60c0 50-60 70-140 70s-140-20-140-70z" fill="#1f3fae"/><path d="M215 285c0-40 45-55 105-55s105 15 105 55v35c0 30-45 40-105 40s-105-10-105-40z" fill="#2c54d6"/>`),
  lamp: room('#1d46b5', '#6a3517', `<rect x="290" y="240" width="60" height="140" rx="26" fill="#f6dfae"/><path d="M170 250c0-90 66-150 150-150s150 60 150 150c-40 24-260 24-300 0z" fill="#fbe9c4"/><ellipse cx="320" cy="252" rx="150" ry="18" fill="#ffd28a"/>`),
  throw: room('#d9c3a3', '#a9835c', `<path d="M170 300q150-60 300 0l10 45q-160 45-320 0z" fill="#d99a22"/><path d="M185 262q135-52 270 0l8 40q-143 40-286 0z" fill="#e8ae37"/><path d="M200 228q120-44 240 0l8 36q-128 34-256 0z" fill="#f2c254"/>`),
  vase: room('#c8a988', '#8f6b4e', `<path d="M285 130h70c-8 40 30 50 30 90s-35 45-35 70 40 35 40 60-30 34-70 34-70-10-70-34 40-35 40-60-35-30-35-70 38-50 30-90z" fill="#1d2f9e"/><path d="M285 150c-4 40-30 50-22 90" stroke="#7f97ff" stroke-width="9" fill="none" stroke-linecap="round" opacity=".7"/>`),
  desk: room('#8aa1a8', '#59707a', `<rect x="180" y="290" width="280" height="14" rx="6" fill="#e9d2b0"/><path d="M200 304v80M440 304v80" stroke="#c9ab84" stroke-width="12"/><rect x="250" y="200" width="140" height="90" rx="8" fill="#20252b"/><rect x="262" y="212" width="116" height="66" rx="3" fill="#6fa8ff"/>`),
  coast: coast('#6db7e8', '#1f8fc4', '#4f7a3a', '#fff3c4'),
  dusk: coast('#7a5ba8', '#c4637a', '#2b2f57', '#ffb46b'),
  stone: coast('#c9d3da', '#8fa3ad', '#8b8272', '#f4f4ef'),
  mountains: uri(`<defs>${grad('s', '#f08a4b', '#f7c59f')}</defs><rect width="640" height="480" fill="url(#s)"/><circle cx="330" cy="200" r="60" fill="#ffd9a0"/><path d="M0 300 120 200l110 80 90-60 130 100 100-70 90 60v170H0z" fill="#8a5a7a"/><path d="M0 360 160 270l120 70 130-60 110 80 120-50v170H0z" fill="#4a4a73"/><path d="M0 420 200 340l160 70 140-50 140 60v60H0z" fill="#23284a"/>`),
}
