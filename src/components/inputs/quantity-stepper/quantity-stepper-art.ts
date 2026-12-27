/** Small generated cheese artwork for the sample order, as SVG data URIs. */
const svg = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="112" height="112" viewBox="0 0 112 112">${body}</svg>`)}`

const board = '<rect width="112" height="112" fill="#d8c9a8"/><path d="M0 74h112v38H0z" fill="#c9b78f"/><path d="M0 74h112" stroke="#b3a075" stroke-width="2"/>'

export const cheeseArt = {
  tomme: svg(
    `${board}<ellipse cx="56" cy="62" rx="44" ry="20" fill="#8a6a3c"/><path d="M12 62v-12c0-14 20-24 44-24s44 10 44 24v12c0 11-20 20-44 20S12 73 12 62z" fill="#b99458"/><ellipse cx="56" cy="50" rx="44" ry="20" fill="#d9bb7c"/><path d="M56 50L100 50A44 20 0 0 1 56 70z" fill="#f3e2a9"/><circle cx="74" cy="58" r="3" fill="#d9bb7c"/><circle cx="84" cy="52" r="2" fill="#d9bb7c"/><path d="M24 46c8-6 18-9 28-9" stroke="#efd79b" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  ),
  curd: svg(
    `<rect width="112" height="112" fill="#cfdde0"/><path d="M0 76h112v36H0z" fill="#bccdd1"/><path d="M22 40h68l-6 52H28z" fill="#f4f1ea"/><path d="M22 40h68l-1 9H23z" fill="#dcd6c8"/><ellipse cx="56" cy="40" rx="34" ry="7" fill="#fbf9f4"/><circle cx="44" cy="38" r="6" fill="#fffdf8"/><circle cx="58" cy="36" r="7" fill="#fffdf8"/><circle cx="70" cy="39" r="5" fill="#fffdf8"/><path d="M34 64h44" stroke="#6a8f6b" stroke-width="5" stroke-linecap="round"/>`,
  ),
  blue: svg(
    `${board}<ellipse cx="56" cy="62" rx="44" ry="20" fill="#7d7a6e"/><path d="M12 62v-12c0-14 20-24 44-24s44 10 44 24v12c0 11-20 20-44 20S12 73 12 62z" fill="#9b9a8c"/><ellipse cx="56" cy="50" rx="44" ry="20" fill="#e7e4d6"/><path d="M30 48l8 4M44 40l4 9M60 38l-3 10M72 44l-8 6M82 52l-9 2M50 56l8-3" stroke="#4d6f86" stroke-width="3" stroke-linecap="round"/><circle cx="38" cy="58" r="2.5" fill="#6f93a8"/><circle cx="68" cy="58" r="2.5" fill="#6f93a8"/>`,
  ),
}
