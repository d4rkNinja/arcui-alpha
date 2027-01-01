/** A drawn dining room for the sample venue: tall windows over the harbour at dusk. Colours are literals because they are artwork. */
const scene = (() => {
  const windows = [20, 148, 276]
    .map(
      (x) =>
        `<g><rect x="${x}" y="78" width="104" height="244" rx="52" fill="url(#dusk)"/>` +
        `<rect x="${x}" y="232" width="104" height="90" fill="#2c4a63"/>` +
        `<path d="M${x + 12} 250h34M${x + 56} 264h30M${x + 22} 282h42M${x + 62} 300h26" stroke="#f3b98a" stroke-width="2" stroke-linecap="round" opacity=".55"/>` +
        `<path d="M${x + 52} 78v244M${x} 168h104" stroke="#2f2a2b" stroke-width="4" opacity=".8"/></g>`,
    )
    .join('')
  const lamps = [72, 200, 328]
    .map(
      (x) =>
        `<path d="M${x} 0v96" stroke="#1d191a" stroke-width="2"/><path d="M${x - 18} 118a18 20 0 0 1 36 0z" fill="#d9a066"/><circle cx="${x}" cy="124" r="6" fill="#ffe8bd"/><circle cx="${x}" cy="124" r="22" fill="#ffd79a" opacity=".18"/>`,
    )
    .join('')
  const tables = [78, 322]
    .map(
      (x) =>
        `<path d="M${x - 46} 396h92" stroke="#e9dccb" stroke-width="12" stroke-linecap="round"/><path d="M${x} 402v62M${x - 22} 466h44" stroke="#1d191a" stroke-width="6" stroke-linecap="round"/>` +
        `<path d="M${x - 10} 390v-20a10 8 0 0 0 20 0" fill="none" stroke="#e9dccb" stroke-width="2" opacity=".7"/>` +
        `<path d="M${x - 64} 372v96M${x - 64} 420h26v48M${x + 64} 372v96M${x + 64} 420h-26v48" stroke="#1d191a" stroke-width="6" stroke-linecap="round" fill="none"/>`,
    )
    .join('')
  return (
    '<defs><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a6c93"/><stop offset=".45" stop-color="#c98a8a"/><stop offset=".65" stop-color="#f3b98a"/></linearGradient></defs>' +
    '<rect width="400" height="480" fill="#43383a"/>' +
    windows +
    '<circle cx="200" cy="214" r="17" fill="#ffe0b0"/>' +
    '<rect y="322" width="400" height="8" fill="#2f2a2b"/><rect y="330" width="400" height="150" fill="#57453f"/>' +
    lamps +
    tables
  )
})()

export const venueArt = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="960" viewBox="0 0 400 480" preserveAspectRatio="xMidYMid slice">${scene}</svg>`)}`
