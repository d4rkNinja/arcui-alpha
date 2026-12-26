/** Generated moodboard artwork: small flat SVG scenes as data URIs. Original illustrations, no photographs. */
const uri = (w: number, h: number, body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const ripples = (w: number, h: number, base: string, line: string) => {
  let d = ''
  for (let y = 14; y < h; y += 22) for (let x = (y / 22) % 2 ? 0 : 20; x < w; x += 44) d += `M${x} ${y}q11-9 22 0t22 0`
  return `<rect width="${w}" height="${h}" fill="${base}"/><path d="${d}" stroke="${line}" stroke-width="2.5" fill="none" opacity=".55"/>`
}

export interface MoodboardPhoto {
  src: string
  alt: string
  width: number
  height: number
}

export const moodboardPhotos: MoodboardPhoto[] = [
  {
    alt: 'Orange umbrella and striped loungers beside a pool',
    width: 400,
    height: 400,
    src: uri(400, 400, `${ripples(400, 400, '#0d4fb8', '#5da2ff')}<path d="M0 0h330c-60 90-80 220-200 270S0 330 0 330z" fill="#d8c3a8"/><circle cx="120" cy="120" r="92" fill="#f06a12"/><path d="M120 28v184M60 52l120 136M180 52L60 188M28 120h184" stroke="#fbe0c8" stroke-width="3" opacity=".7"/><circle cx="120" cy="120" r="7" fill="#8a3a07"/><g transform="rotate(-24 200 310)"><rect x="150" y="270" width="150" height="46" rx="8" fill="#f5e9da"/><path d="M165 270v46M195 270v46M225 270v46M255 270v46M285 270v46" stroke="#e86a22" stroke-width="12"/></g>`),
  },
  {
    alt: 'Pink concrete stairs against a blue sky',
    width: 400,
    height: 440,
    src: uri(400, 440, `<rect width="400" height="440" fill="#0f55d6"/><path d="M0 0h260v70H120v70h200v-70h80v440H190v-90h70v-70H0z" fill="#e9858a"/><path d="M0 70h120v70H0z" fill="#f2a4a4"/><path d="M0 210h260v70H100v80h90v80H0z" fill="#d9707a"/><path d="M320 70h80v370h-80z" fill="#b95a68"/>`),
  },
  {
    alt: 'A surfer on the sea at sunset',
    width: 400,
    height: 300,
    src: uri(400, 300, `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ee7a1a"/><stop offset="1" stop-color="#f7b860"/></linearGradient></defs><rect width="400" height="170" fill="url(#s)"/><circle cx="210" cy="140" r="26" fill="#fff0b8"/><rect y="168" width="400" height="132" fill="#0c3a63"/><path d="M0 188h400M0 212h400M0 240h400" stroke="#f2933a" stroke-width="3" opacity=".6"/><path d="M280 190l10-24 8 24z" fill="#0a1a2a"/>`),
  },
  {
    alt: 'A blue armchair against an orange wall',
    width: 300,
    height: 400,
    src: uri(300, 400, `<rect width="300" height="400" fill="#d86a1a"/><path d="M180 0c40 40 80 70 120 80V0z" fill="#8a3a07" opacity=".6"/><path d="M200 0c-10 50 20 90 50 120" stroke="#8a3a07" stroke-width="12" fill="none" opacity=".5"/><rect y="320" width="300" height="80" fill="#e9a35c"/><path d="M60 230c0-50 30-80 100-80s110 30 110 90v70H60z" fill="#1c3bc8"/><rect x="40" y="260" width="60" height="100" rx="30" fill="#2b52e6"/><path d="M60 360h210" stroke="#c4c8d4" stroke-width="8"/>`),
  },
  {
    alt: 'Golden sea cliffs and a gull above the water',
    width: 400,
    height: 440,
    src: uri(400, 440, `<defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ec3e8"/><stop offset="1" stop-color="#e8e4dc"/></linearGradient></defs><rect width="400" height="440" fill="url(#c)"/><path d="M0 130l90-20 60 40 40-10 30 50 20 120H0z" fill="#d8a64a"/><path d="M40 220l70-30 50 60v190H0V260z" fill="#c68a2e"/><path d="M0 260c50 30 90 80 90 180H0z" fill="#e9c27a"/><rect x="180" y="250" width="220" height="190" fill="#0e5a96"/><path d="M200 300q40-10 80 0t80 0M190 350q50-10 100 0t100 0" stroke="#5cb0e0" stroke-width="3" fill="none"/><path d="M270 70q14-12 28 0 14-12 28 0" stroke="#fff" stroke-width="3" fill="none"/>`),
  },
  {
    alt: 'A yellow convertible parked by an orange wall',
    width: 440,
    height: 330,
    src: uri(440, 330, `<rect width="440" height="330" fill="#d9611a"/><path d="M0 0c60 20 120 10 200 50 40 20 80 10 140 0L440 0z" fill="#8a3a07" opacity=".55"/><rect y="230" width="440" height="100" fill="#8e8d94"/><path d="M0 250h440M0 280h440M0 310h440" stroke="#6d6c73" stroke-width="2"/><path d="M50 215c0-30 20-40 50-42l70-26 50 4 40 30 100 4c20 8 30 18 30 40v20H50z" fill="#f2b81a"/><path d="M175 147l36-36 36 36z" fill="#2a2a2e" opacity=".5"/><circle cx="130" cy="240" r="32" fill="#1c1c20"/><circle cx="130" cy="240" r="16" fill="#d8d8de"/><circle cx="350" cy="240" r="32" fill="#1c1c20"/><circle cx="350" cy="240" r="16" fill="#d8d8de"/>`),
  },
  {
    alt: 'A red towel hanging over a white balcony',
    width: 300,
    height: 340,
    src: uri(300, 340, `<rect width="300" height="340" fill="#0c33b8"/><path d="M0 90c0-60 60-90 120-90h40v340H0z" fill="#f4f2ee"/><path d="M0 110h160" stroke="#d8d4ce" stroke-width="6"/><rect x="40" y="130" width="30" height="50" rx="6" fill="#2a3a52"/><path d="M60 210h180v22H60z" fill="#e8e6e2"/><path d="M110 200l60-8 10 100-62 8z" fill="#c83018"/><path d="M0 250h300v90H0z" fill="#e8e6e2"/>`),
  },
  {
    alt: 'A sailboat leaving a white wake on dark blue water',
    width: 400,
    height: 460,
    src: uri(400, 460, `${ripples(400, 460, '#0a3a80', '#2f7ad0')}<path d="M280 70l40-8v110l-40 20z" fill="#f4f6fa"/><path d="M250 110l20 90-70-10z" fill="#e4e8f0"/><path d="M230 210c-60 50-120 120-230 250h160c60-70 120-150 120-250z" fill="#e8f2ff" opacity=".65"/>`),
  },
  {
    alt: 'Steel ladder rails over rippling turquoise pool water',
    width: 360,
    height: 400,
    src: uri(360, 400, `${ripples(360, 400, '#10a8b8', '#9ae8ee')}<rect width="130" height="400" fill="#d8c4a6"/><path d="M80 120c0-40 50-40 50 0v90M40 130c0-44 50-44 50 0v120" stroke="#c4cad4" stroke-width="12" fill="none" stroke-linecap="round"/>`),
  },
  {
    alt: 'Red and white striped beach huts on sand',
    width: 340,
    height: 380,
    src: uri(340, 380, `<rect width="340" height="380" fill="#1c5fb8"/><rect y="240" width="340" height="140" fill="#e4c898"/><path d="M0 240h340v14H0z" fill="#6cb0d8"/><path d="M40 90l50-24 90 18 60 40v140H40z" fill="#f4f0e8"/><path d="M60 100v150M90 92v158M120 90v160M150 96v154M180 104v146M210 112v138" stroke="#d8302c" stroke-width="14"/>`),
  },
  {
    alt: 'Oranges in a steel bowl on a blue table',
    width: 400,
    height: 400,
    src: uri(400, 400, `<rect width="400" height="400" fill="#c97a42"/><path d="M0 0h200l-60 140H0z" fill="#8a4a1c" opacity=".5"/><ellipse cx="200" cy="330" rx="230" ry="80" fill="#1630b4"/><path d="M90 230h220c-10 70-60 95-110 95s-100-25-110-95z" fill="#c8cdd8"/><path d="M110 240h180" stroke="#fff" stroke-width="6" opacity=".7"/><circle cx="150" cy="210" r="42" fill="#f58a1a"/><circle cx="230" cy="190" r="46" fill="#f89a28"/><circle cx="270" cy="228" r="36" fill="#ec7810"/><circle cx="195" cy="236" r="34" fill="#f58a1a"/><path d="M180 150c20-30 50-30 66-10" stroke="#3c7a2a" stroke-width="10" fill="none" stroke-linecap="round"/>`),
  },
  {
    alt: 'A red and white lighthouse against a blue sky',
    width: 340,
    height: 420,
    src: uri(340, 420, `<rect width="340" height="420" fill="#0b45b0"/><path d="M120 120h100l20 300H100z" fill="#f4f6fa"/><path d="M114 160h112v34H114zM108 240h124v34H108z" fill="#d8302c"/><rect x="130" y="80" width="80" height="40" fill="#d8302c"/><path d="M120 80l50-40 50 40z" fill="#2a2a2e"/><rect y="360" width="340" height="60" fill="#f4f6fa"/>`),
  },
  {
    alt: 'A blue glass vase beside a sunlit window',
    width: 380,
    height: 400,
    src: uri(380, 400, `<rect width="380" height="400" fill="#e0b88a"/><rect x="20" y="20" width="150" height="260" fill="#10307a"/><path d="M20 150h150M95 20v260" stroke="#e8d2b4" stroke-width="10"/><rect y="300" width="380" height="100" fill="#c49060"/><path d="M230 170c-10 40 30 40 30 90s-40 60-40 100h110c0-40-40-50-40-100s40-50 30-90z" fill="#1c40c8" opacity=".9"/>`),
  },
]
