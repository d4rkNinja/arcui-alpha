// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.
// Changed: avatars are generated locally as satin orb SVG data URIs instead of loading remote photos.
import { portrait, staticColor } from '../../design-system/tokens/tokens';

/** Stable order for numbered seats and stacks. Keep existing indices when adding artwork. */
const people = [
  "emma-collins", "marcus-johnson", "jasmine-brooks", "olivia-bennett",
  "sofia-ramirez", "ryan-sullivan", "hannah-walsh", "chloe-nguyen",
  "ava-mitchell", "daniel-kim", "jordan-reyes", "mateo-alvarez",
  "tyler-hayes", "andre-williams", "nathan-cole", "diane-foster",
];

const orbAvatar = (_name: string, hue: number, size: number) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 96 96"><defs><radialGradient id="o" cx="36%" cy="30%" r="78%"><stop offset="0" stop-color="hsl(${hue} ${portrait.light})"/><stop offset=".42" stop-color="hsl(${(hue + 24) % 360} ${portrait.mid})"/><stop offset=".8" stop-color="hsl(${(hue + 56) % 360} ${portrait.shade})"/><stop offset="1" stop-color="hsl(${(hue + 80) % 360} ${portrait.rim})"/></radialGradient></defs><rect width="96" height="96" fill="url(#o)"/><ellipse cx="54" cy="70" rx="30" ry="14" fill="hsl(${(hue + 150) % 360} ${portrait.reflected})" opacity="${portrait.reflectionOpacity}"/><ellipse cx="34" cy="26" rx="14" ry="9" fill="${staticColor.white}" opacity="${portrait.highlightOpacity}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};
export const v2Avatars = people.map((id, index) => orbAvatar(id, (200 + index * 67) % 360, 96));

/** Use a stable person ID, full name or integer seat. Request 192 for display above 48 CSS px. */
export function v2Avatar(seed: string | number, size: 96 | 192 = 96): string {
  let index: number;
  let id: string;
  if (typeof seed === "number") {
    index = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) : 0;
    id = people[index % people.length];
  } else {
    id = seed.trim().toLowerCase().replace(/\s+/g, "-");
    index = people.indexOf(id);
    if (index < 0) {
      index = 0;
      for (const char of id) index = (Math.imul(index, 31) + char.charCodeAt(0)) >>> 0;
    }
  }
  return orbAvatar(id, (200 + (index % people.length) * 67) % 360, size);
}
