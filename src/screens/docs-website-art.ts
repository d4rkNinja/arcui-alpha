/** Original drawings for the tram museum docs site. */

const wrap = (body: string, size: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="#7a4a1d" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
  )}`

/** A tram seen from the side under its wire, used as the site mark. */
export const tramLogo = wrap('<path d="M2 4h20M12 4v3"/><rect x="4" y="7" width="16" height="9" rx="2"/><path d="M4 11h16M9 7v4M15 7v4M7 19h2M15 19h2"/><circle cx="8" cy="18.5" r="0.4"/><circle cx="16" cy="18.5" r="0.4"/>', 24)

/** A line of track with a passing loop, shown in the empty search state. */
export const loopTrack = wrap('<path d="M2 18h5c4 0 3-8 8-8h7M2 21h20"/><circle cx="15" cy="10" r="1.2" fill="#7a4a1d"/>', 28)
