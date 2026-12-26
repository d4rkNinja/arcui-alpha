/** Small generated food artwork for the sample menu, as SVG data URIs. */
const svg = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="112" height="112" viewBox="0 0 112 112">${body}</svg>`)}`

const table = '<rect width="112" height="112" fill="#3a2c24"/><path d="M0 0h112v40C70 30 30 50 0 38z" fill="#4b392e"/>'

export const menuArt = {
  salmon: svg(
    `${table}<circle cx="56" cy="58" r="46" fill="#d9d2c5"/><circle cx="56" cy="58" r="36" fill="#ece6da"/><path d="M26 62c6-18 30-26 54-18 8 3 10 12 4 18-10 12-44 14-58 0z" fill="#d9763b"/><path d="M34 60c10-10 26-12 40-8M38 68c10-6 24-8 36-4" stroke="#f1a15f" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="30" cy="34" r="6" fill="#6b8a3a"/><circle cx="82" cy="36" r="5" fill="#8aa04a"/><circle cx="84" cy="84" r="5" fill="#5f7d33"/><circle cx="44" cy="86" r="4" fill="#c64f2d"/>`,
  ),
  plate: svg(
    `${table}<circle cx="30" cy="32" r="20" fill="#ece6da"/><circle cx="82" cy="34" r="20" fill="#ece6da"/><circle cx="32" cy="82" r="20" fill="#ece6da"/><circle cx="82" cy="82" r="20" fill="#ece6da"/><circle cx="30" cy="32" r="9" fill="#b43f56"/><circle cx="82" cy="34" r="9" fill="#e4a24a"/><circle cx="32" cy="82" r="9" fill="#7a9b45"/><circle cx="82" cy="82" r="9" fill="#d67a5e"/><circle cx="56" cy="56" r="5" fill="#f2d98c"/>`,
  ),
  wine: svg(
    `<rect width="112" height="112" fill="#cfd2d4"/><path d="M0 70h112v42H0z" fill="#b8bcbf"/><path d="M44 12h24l-2 26c18 8 26 22 26 44 0 16-12 24-36 24s-36-8-36-24c0-22 8-36 26-44z" fill="#e8eaec" opacity=".9"/><path d="M24 70c10-6 22 2 32 0s22-6 32 0c2 20-8 30-32 30S22 90 24 70z" fill="#6e1630"/><path d="M52 14h8" stroke="#fff" stroke-width="3" opacity=".7"/>`,
  ),
}
