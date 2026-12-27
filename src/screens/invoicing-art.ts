/** Artwork for the invoice ledger, drawn for the Tallow Lane bookshop. */
const uri = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`

/** A leaning stack of three books with a bookmark ribbon. */
export const shopMark = uri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none">' +
    '<rect x="6" y="28" width="28" height="6" rx="1.5" fill="#7a4a2b"/>' +
    '<rect x="9" y="21" width="24" height="6" rx="1.5" fill="#2f5d50" transform="rotate(-3 21 24)"/>' +
    '<rect x="8" y="14" width="22" height="6" rx="1.5" fill="#b5532f" transform="rotate(2 19 17)"/>' +
    '<path d="M25 14v9l2-1.6 2 1.6v-9z" fill="#e8c36a"/>' +
    '<path d="M10 31h20" stroke="#f3e6cf" stroke-width="1" stroke-linecap="round"/>' +
    '</svg>',
)

/** An arched cellar door at the top of a short flight of steps, shown when no invoice matches. */
export const cellarDoor = uri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 96" fill="none">' +
    '<path d="M30 80V38a30 30 0 0 1 60 0v42z" fill="#5b3a24"/>' +
    '<path d="M38 80V39a22 22 0 0 1 44 0v41z" fill="#7a4a2b"/>' +
    '<path d="M60 17v63M38 48h44" stroke="#4a2e1c" stroke-width="2"/>' +
    '<circle cx="71" cy="58" r="2.5" fill="#e8c36a"/>' +
    '<path d="M20 84h80M14 90h92" stroke="#8c8577" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M44 29l16-9 16 9" stroke="#e8c36a" stroke-width="1.5" stroke-linecap="round"/>' +
    '</svg>',
)
