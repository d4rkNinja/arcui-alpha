/** Artwork for the band office mailbox: an empty folder shows a music stand with a blank page. */
const stand = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 96" fill="none">
<g stroke="#9aa0ab" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
<path d="M44 10h72l-6 52H50z"/>
<path d="M80 62v22"/>
<path d="M80 84l-20 8M80 84l20 8M80 84v8"/>
<path d="M44 62h72" stroke-dasharray="3 5"/>
</g>
<g stroke="#c4c8d0" stroke-width="1" stroke-linecap="round"><path d="M56 24h48M55 32h50M54 40h52M53 48h54"/></g>
<g fill="#d98a3d"><circle cx="124" cy="22" r="5"/><path d="M129 22V6l8 4"/></g>
</svg>`

/** A data URI for the empty folder picture. */
export const emptyStandArt = `data:image/svg+xml,${encodeURIComponent(stand)}`
