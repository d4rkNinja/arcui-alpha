/** Small inline pictures of Harbourlight fair goods for the promo code demo. Each is a data URI so no file is fetched. */
const wrap = (body: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48"><rect width="48" height="48" fill="#1f2a44"/>${body}</svg>`,
  )}`

/** A paper lantern balloon with a glowing window, for the evening lift pass. */
export const lanternArt = wrap(
  '<ellipse cx="24" cy="21" rx="12" ry="14" fill="#f2a541"/><ellipse cx="24" cy="21" rx="6" ry="14" fill="#ffd98a"/><path d="M12 21h24" stroke="#c0601f" stroke-width="1.2"/><rect x="19" y="36" width="10" height="4" fill="#5a3a22"/><path d="M20 34l-1 2m10-2 1 2" stroke="#ffd98a" stroke-width="1"/><circle cx="8" cy="8" r="1" fill="#fff"/><circle cx="41" cy="12" r="1" fill="#fff"/><circle cx="38" cy="40" r="1" fill="#fff"/>',
)

/** A spool of ribbon with a bow, for the tail ribbon kit. */
export const ribbonArt = wrap(
  '<rect x="14" y="12" width="20" height="24" rx="2" fill="#2a9d8f"/><rect x="12" y="10" width="24" height="4" fill="#e9c46a"/><rect x="12" y="34" width="24" height="4" fill="#e9c46a"/><path d="M24 36c-6 4-2 8-8 8m8-8c6 4 2 8 8 8" fill="none" stroke="#e76f51" stroke-width="2.5" stroke-linecap="round"/><path d="M16 20h16M16 26h16" stroke="#1f6f66" stroke-width="1.2"/>',
)

/** A teapot with steam rising, for the pilot breakfast table. */
export const breakfastArt = wrap(
  '<path d="M12 24h20v8a6 6 0 0 1-6 6h-8a6 6 0 0 1-6-6Z" fill="#e76f51"/><path d="M32 26h4a3 3 0 0 1 0 8h-4" fill="none" stroke="#e76f51" stroke-width="2"/><rect x="10" y="22" width="24" height="3" fill="#f4a261"/><path d="M17 18c-2-3 2-4 0-8m6 8c-2-3 2-4 0-8m6 8c-2-3 2-4 0-8" fill="none" stroke="#cfd8ea" stroke-width="1.4" stroke-linecap="round"/>',
)

/** Kept so earlier imports still resolve. */
export const dayPassArt = lanternArt
/** Kept so earlier imports still resolve. */
export const rideArt = ribbonArt
/** Kept so earlier imports still resolve. */
export const workshopArt = breakfastArt
