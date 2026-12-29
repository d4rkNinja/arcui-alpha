/** Small area marks for the sample requests, inline SVG so no asset file is needed. Colour literals live here on purpose. */

function uri(body: string, size = 16) {
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${body}</svg>`)}`
}

export type AreaMarkKind = 'sync' | 'security' | 'chat' | 'docs' | 'code' | 'mobile'

export const areaMarks: Record<AreaMarkKind, string> = {
  sync: uri('<circle cx="8" cy="8" r="7.500" fill="#5b4fc4"/><path d="M5 8a3 3 0 0 1 5.200-2M11 8a3 3 0 0 1-5.200 2" stroke="#fff" stroke-width="1.600" fill="none" stroke-linecap="round"/><path d="M10.800 3.800v2.600H8.200zM5.200 12.200V9.600h2.600z" fill="#fff"/>'),
  security: uri('<circle cx="8" cy="8" r="7.500" fill="#2368b0"/><rect x="4.500" y="7" width="7" height="5" rx="1" fill="#fff"/><path d="M6 7V5.800a2 2 0 0 1 4 0V7" stroke="#fff" stroke-width="1.500" fill="none"/>'),
  chat: uri('<circle cx="8" cy="8" r="7.500" fill="#c4487a"/><path d="M4 5h8v5H7.500L5 12v-2H4z" fill="#fff"/>'),
  docs: uri('<circle cx="8" cy="8" r="7.500" fill="#a57d14"/><path d="M5 3.800h4.200L11 5.600v6.600H5z" fill="#fff"/><path d="M6.400 7.500h3.200M6.400 9.500h3.200" stroke="#a57d14" stroke-width="1"/>'),
  code: uri('<circle cx="8" cy="8" r="7.500" fill="#2a333b"/><path d="M6.200 5.500 3.800 8l2.400 2.500M9.800 5.500 12.200 8l-2.400 2.500" stroke="#fff" stroke-width="1.500" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
  mobile: uri('<circle cx="8" cy="8" r="7.500" fill="#1d7a63"/><rect x="5.200" y="3.500" width="5.600" height="9" rx="1.300" fill="#fff"/><path d="M7 11h2" stroke="#1d7a63" stroke-width="1" stroke-linecap="round"/>'),
}
