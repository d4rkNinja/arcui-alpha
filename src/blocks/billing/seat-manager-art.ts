/** Original line art for the warehouse seat card: a loaded pallet and an empty dock bay. Strings are inline SVG that follow the text colour and the accent. */

const open = (box: string) => `<svg viewBox="${box}" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false">`
const close = '</svg>'

/** A pallet with three stacked boxes, used beside the card title. */
export const palletMark =
  open('0 0 28 28') +
  '<rect x="4" y="8" width="9" height="7" rx="1" />' +
  '<rect x="15" y="8" width="9" height="7" rx="1" />' +
  '<rect x="9.5" y="1.5" width="9" height="6" rx="1" stroke="var(--accent)" />' +
  '<path d="M2.5 18h23v3h-23z" />' +
  '<path d="M6 21v3M14 21v3M22 21v3" />' +
  close

/** An empty bay with a painted outline, shown when no invites are waiting. */
export const emptyBay =
  open('0 0 72 40') +
  '<path d="M6 36h60" opacity="0.5" />' +
  '<path d="M12 36V10h48v26" />' +
  '<path d="M12 18h48M12 27h48" opacity="0.35" />' +
  '<path d="M28 36v-6h16v6" stroke="var(--accent)" />' +
  close
