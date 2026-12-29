/** Sample board pictures: original flat compositions as SVG data URIs. Colors are literal because this is artwork. */
const uri = (w: number, h: number, body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

export interface MoodboardPhoto {
  src: string
  alt: string
  width: number
  height: number
}

const sky = (id: string, from: string, to: string) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`

const picture = (alt: string, width: number, height: number, body: string): MoodboardPhoto => ({ alt, width, height, src: uri(width, height, body) })

const steps = Array.from({ length: 8 }, (_, i) => `<path d="M${40 + i * 44} ${400 - i * 40}h44v${i * 40}h-44z" fill="#e58f7d"/><path d="M${40 + i * 44} ${400 - i * 40}h44v10h-44z" fill="#f6b4a2"/>`).join('')
const stripes = Array.from({ length: 12 }, (_, i) => `<path d="M200 190L${(200 + 150 * Math.cos((i * Math.PI) / 6)).toFixed(1)} ${(190 + 150 * Math.sin((i * Math.PI) / 6)).toFixed(1)}A150 150 0 0 1 ${(200 + 150 * Math.cos(((i + 1) * Math.PI) / 6)).toFixed(1)} ${(190 + 150 * Math.sin(((i + 1) * Math.PI) / 6)).toFixed(1)}Z" fill="${i % 2 ? '#f4ead8' : '#e4572e'}"/>`).join('')
const ripples = Array.from({ length: 26 }, (_, i) => `<path d="M${(i * 97) % 380} ${(i * 61) % 390 + 10}q18 -12 36 0t36 0" fill="none" stroke="#bff1ee" stroke-width="3" opacity=".55"/>`).join('')
const windows = Array.from({ length: 20 }, (_, i) => `<rect x="${44 + (i % 4) * 84}" y="${44 + Math.floor(i / 4) * 78}" width="56" height="52" rx="6" fill="${[2, 7, 9, 14].includes(i) ? '#ffd37a' : '#27415f'}"/>`).join('')
const tiles = Array.from({ length: 16 }, (_, i) => {
  const x = (i % 4) * 100
  const y = Math.floor(i / 4) * 100
  return `<rect x="${x}" y="${y}" width="100" height="100" fill="#f3eee2"/><circle cx="${x}" cy="${y}" r="70" fill="#2f5da8"/><circle cx="${x + 100}" cy="${y + 100}" r="70" fill="#2f5da8"/><circle cx="${x + 50}" cy="${y + 50}" r="17" fill="#e8b23a"/>`
}).join('')

export const moodboardPhotos: MoodboardPhoto[] = [
  picture('Pink stair tower against a clear sky', 400, 400, `${sky('a', '#2467c9', '#7fb3ee')}<rect width="400" height="400" fill="url(#a)"/>${steps}<circle cx="96" cy="92" r="34" fill="#fff3d6"/>`),
  picture('Striped parasol seen from above', 400, 400, `<rect width="400" height="400" fill="#e9cfa2"/><ellipse cx="232" cy="222" rx="150" ry="146" fill="#b99367" opacity=".55"/>${stripes}<circle cx="200" cy="190" r="12" fill="#5c3b28"/>`),
  picture('Low sun over dark water', 440, 340, `${sky('b', '#e8582c', '#ffc163')}<rect width="440" height="340" fill="url(#b)"/><circle cx="220" cy="168" r="54" fill="#fff0b8"/><rect y="200" width="440" height="140" fill="#3a2a4d"/><path d="M170 214h100M184 236h72M160 262h120M196 292h50" stroke="#ffc163" stroke-width="7" stroke-linecap="round" opacity=".8"/>`),
  picture('Pool water with a steel ladder', 400, 400, `<rect width="400" height="400" fill="#127f8f"/>${ripples}<path d="M0 290L150 400H0Z" fill="#eadbc0"/><path d="M74 330V190q0-34 30-34t30 30M128 372V232q0-34 30-34t30 30" fill="none" stroke="#e8eef0" stroke-width="12" stroke-linecap="round"/>`),
  picture('Arched doorway in an ochre wall', 340, 440, `<rect width="340" height="440" fill="#d98a2b"/><path d="M70 440V190a100 100 0 0 1 200 0v250z" fill="#8a3f1c"/><path d="M96 440V198a74 74 0 0 1 148 0v242z" fill="#1f4a52"/><path d="M170 124v316" stroke="#173a40" stroke-width="5"/><path d="M0 0h340L0 250Z" fill="#f2ab47" opacity=".6"/>`),
  picture('Apartment windows at dusk', 380, 440, `<rect width="380" height="440" fill="#c9d3dd"/>${windows}`),
  picture('Folded dunes in afternoon light', 440, 340, `${sky('c', '#9fd0e6', '#eaf4f2')}<rect width="440" height="340" fill="url(#c)"/><path d="M0 210Q110 110 250 196T440 170V340H0Z" fill="#e7a961"/><path d="M0 268Q150 170 300 262T440 250V340H0Z" fill="#c97c3f"/><path d="M90 340Q230 250 440 312V340Z" fill="#9c5530"/>`),
  picture('Blue vase on a sunlit table', 340, 420, `<rect width="340" height="420" fill="#efe2cc"/><rect y="300" width="340" height="120" fill="#c79a6b"/><path d="M180 312l140 60H210l-70-52z" fill="#8d6a48" opacity=".45"/><path d="M148 110h44v50c46 24 58 66 46 110-8 30-30 48-68 48s-60-18-68-48c-12-44 0-86 46-110z" fill="#1f49b6"/><path d="M122 210c-10 34-6 62 14 82" stroke="#8fb0ff" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M170 112c-8-46-40-62-70-70M170 112c10-52 44-70 76-84" stroke="#3f6b3a" stroke-width="6" fill="none"/><circle cx="100" cy="44" r="18" fill="#f28c28"/><circle cx="246" cy="30" r="14" fill="#f2b134"/>`),
  picture('Blue and ochre floor tiles', 400, 400, tiles),
  picture('Sailing boat seen from the air', 400, 400, `<rect width="400" height="400" fill="#14486b"/>${ripples}<path d="M196 70c48 62 52 172 24 256h-48c-28-84-24-194 24-256z" fill="#f4efe4"/><path d="M196 110l-92 150h92z" fill="#ffffff"/><path d="M204 130l66 116h-66z" fill="#e4572e"/><path d="M180 330q-10 40-40 70M214 330q10 40 40 70" stroke="#d5ecf2" stroke-width="6" fill="none" opacity=".7"/>`),
  picture('Red mountain ridges under a pale sky', 440, 340, `${sky('d', '#f6d9c4', '#fbf1e4')}<rect width="440" height="340" fill="url(#d)"/><path d="M0 230l110-130 80 90 70-70 180 150v70H0Z" fill="#c2553a"/><path d="M110 100l80 90-40 20-20-34z" fill="#e07a54"/><path d="M0 290l140-90 130 90 90-50 80 60v40H0Z" fill="#6f2f3a"/>`),
  picture('Curved white balcony with a red towel', 340, 440, `<rect width="340" height="440" fill="#1748a8"/><path d="M0 70h120c120 0 170 70 170 150H0Z" fill="#f7f4ee"/><path d="M0 220h290v36H0Z" fill="#d9d4ca"/><path d="M0 330h250c34 0 56 26 56 60v50H0Z" fill="#f7f4ee"/><path d="M178 214h70l-8 150-62-14z" fill="#d6382c"/><rect x="40" y="112" width="74" height="108" fill="#22324f"/>`),
]
