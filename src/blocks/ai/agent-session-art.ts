/** Small drawings for the agent session card: the workshop assistant's face. Colour literals live here on purpose. */
const wrap = (inner: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="#6b7280" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`,
  )}`

/** A sock puppet head with button eyes and a stitched smile, used as the model mark. */
export const assistantMark: string = wrap(
  '<path d="M6 28V14c0-6 4-10 10-10s10 4 10 10v14z"/><circle cx="12" cy="14" r="1.8" fill="#6b7280"/><circle cx="20" cy="14" r="1.8" fill="#6b7280"/><path d="M11 21q5 4 10 0"/><path d="M4 18l2-1M28 18l-2-1"/>',
)
