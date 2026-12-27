/** Small generated artwork for the sample cheese counter, as SVG data URIs. */
const svg = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">${body}</svg>`)}`

const slate = '<rect width="128" height="128" fill="#cdd3d0"/><path d="M0 84h128v44H0z" fill="#bcc4c0"/>'

export const counterArt = {
  tomme: svg(
    `${slate}<ellipse cx="64" cy="72" rx="48" ry="22" fill="#7f6238"/><path d="M16 72V58c0-15 22-27 48-27s48 12 48 27v14c0 12-22 22-48 22S16 84 16 72z" fill="#b08d52"/><ellipse cx="64" cy="58" rx="48" ry="22" fill="#d6b778"/><path d="M64 58H112A48 22 0 0 1 64 80z" fill="#f1dfa3"/><circle cx="84" cy="66" r="3" fill="#d6b778"/><circle cx="94" cy="60" r="2" fill="#d6b778"/>`,
  ),
  goat: svg(
    `<rect width="128" height="128" fill="#d9d6c9"/><path d="M0 88h128v40H0z" fill="#c8c4b4"/><rect x="18" y="46" width="92" height="40" rx="20" fill="#f6f3ea"/><path d="M18 66c0-11 9-20 20-20h52c11 0 20 9 20 20v4c0 8-9 16-20 16H38C27 86 18 78 18 70z" fill="#e8e3d4"/><path d="M18 60c10-8 22-12 34-12h30c10 0 20 4 28 12v6c-8-6-18-8-28-8H52c-12 0-24 4-34 10z" fill="#6c6a68"/><path d="M40 52c6-3 12-4 18-4" stroke="#8a8886" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  ),
  butter: svg(
    `<rect width="128" height="128" fill="#d6e0dd"/><path d="M0 88h128v40H0z" fill="#c3d0cc"/><path d="M20 62l18-22h66l-14 22z" fill="#f8e6a0"/><path d="M20 62h70v32H20z" fill="#f2d675"/><path d="M90 62l14-22v32l-14 22z" fill="#e2c05a"/><path d="M28 74h54M28 82h40" stroke="#d9b94f" stroke-width="3" stroke-linecap="round"/><path d="M48 50l22-2" stroke="#fff4c4" stroke-width="3" stroke-linecap="round"/>`,
  ),
  yogurt: svg(
    `<rect width="128" height="128" fill="#e0dacb"/><path d="M0 92h128v36H0z" fill="#d0c9b6"/><path d="M36 38h56l-6 58H42z" fill="#f4f1ea"/><path d="M36 38h56l-2 14H38z" fill="#4f7d8c"/><ellipse cx="64" cy="38" rx="28" ry="6" fill="#f9f7f2"/><path d="M46 70h36" stroke="#4f7d8c" stroke-width="5" stroke-linecap="round"/><path d="M50 82h28" stroke="#c8c1ae" stroke-width="4" stroke-linecap="round"/>`,
  ),
}
