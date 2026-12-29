/** Sample cover studies for the trail: original flat compositions as SVG data URIs. Colors are literal because this is artwork. */
const cover = (alt: string, body: string) => ({
  alt,
  src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="400" viewBox="0 0 320 400" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`,
})

const dots = Array.from({ length: 48 }, (_, i) => `<circle cx="${44 + (i % 6) * 46}" cy="${52 + Math.floor(i / 6) * 42}" r="${4 + ((i % 6) + Math.floor(i / 6)) * 1.3}" fill="#1b1b1b"/>`).join('')
const bands = ['#1f4e79', '#2f6f95', '#4e93ad', '#8dbfc4', '#e9d8a6', '#ee9b00', '#ca6702', '#ae2012'].map((c, i) => `<rect y="${i * 50}" width="320" height="50" fill="${c}"/>`).join('')

export const trailArt = [
  cover('Orange half circle on cream', '<rect width="320" height="400" fill="#f3ead9"/><path d="M40 240a120 120 0 0 1 240 0z" fill="#e4572e"/><rect x="40" y="264" width="240" height="22" fill="#1d3557"/><rect x="40" y="304" width="150" height="22" fill="#1d3557"/>'),
  cover('Stacked blue and amber bands', bands),
  cover('Green arches', '<rect width="320" height="400" fill="#12463d"/><path d="M40 400V180a120 120 0 0 1 240 0v220z" fill="#1f6f5f"/><path d="M84 400V196a76 76 0 0 1 152 0v204z" fill="#59b39a"/><path d="M126 400V214a34 34 0 0 1 68 0v186z" fill="#f0e6cf"/>'),
  cover('Black dot grid on yellow', `<rect width="320" height="400" fill="#f4c430"/>${dots}`),
  cover('Pink and violet circles', '<rect width="320" height="400" fill="#2c1e4a"/><circle cx="130" cy="160" r="106" fill="#e56b9f"/><circle cx="206" cy="250" r="94" fill="#7b5cd6" opacity=".88"/><circle cx="246" cy="82" r="30" fill="#ffd9a0"/>'),
  cover('Diagonal stripes in red and white', '<rect width="320" height="400" fill="#f7f1e8"/><path d="M0 70L70 0h70L0 140zM0 250L250 0h70L0 320zM0 400L320 80v70L70 400zM180 400l140-140v70l-70 70z" fill="#d1495b"/>'),
  cover('Mountain silhouette under a white sun', '<rect width="320" height="400" fill="#f2a65a"/><circle cx="220" cy="110" r="48" fill="#fff6e0"/><path d="M0 290l110-130 70 80 50-46 90 100v106H0z" fill="#772f1a"/><path d="M0 350l130-80 190 90v40H0z" fill="#3d1608"/>'),
  cover('Nested squares in teal', '<rect width="320" height="400" fill="#e8f1ef"/><rect x="34" y="74" width="252" height="252" fill="#0f766e"/><rect x="76" y="116" width="168" height="168" fill="#5eead4"/><rect x="118" y="158" width="84" height="84" fill="#134e4a"/>'),
]
