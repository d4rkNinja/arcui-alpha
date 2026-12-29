const svg = (body: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#eef1ef"/>${body}</svg>`)}`

/** Four simple product shots for the sample photo entry: a lamp, a mug, a notebook and headphones. */
export const feedPhotos = [
  svg('<path d="M34 96h44" stroke="#33413d" stroke-width="9" stroke-linecap="round"/><path d="M54 94V62l20-24" fill="none" stroke="#33413d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M64 30l24 18c-7 12-21 10-28 4z" fill="#2f6f5e"/>'),
  svg('<rect x="32" y="40" width="46" height="54" rx="8" fill="#2f6f5e"/><path d="M78 52h6a13 13 0 0 1 0 26h-6" fill="none" stroke="#2f6f5e" stroke-width="7"/><path d="M46 28q-5-7 0-13M62 28q-5-7 0-13" fill="none" stroke="#8b9692" stroke-width="3" stroke-linecap="round"/>'),
  svg('<rect x="32" y="22" width="56" height="76" rx="6" fill="#c8a46a"/><rect x="42" y="22" width="4" height="76" fill="#8a6d3f"/><rect x="54" y="38" width="24" height="14" rx="2" fill="#f7f3ea"/>'),
  svg('<path d="M28 70V60a32 32 0 0 1 64 0v10" fill="none" stroke="#33413d" stroke-width="7" stroke-linecap="round"/><rect x="20" y="66" width="20" height="30" rx="8" fill="#33413d"/><rect x="80" y="66" width="20" height="30" rx="8" fill="#33413d"/>'),
]
