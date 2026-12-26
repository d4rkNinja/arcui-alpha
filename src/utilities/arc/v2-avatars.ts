// Vendored from Arc (https://uiarc.dev), MIT. See THIRD_PARTY_NOTICES.md.
// Changed: avatars are generated locally as SVG data URIs instead of loading remote photos.
/** Stable order for numbered seats and stacks. Keep existing indices when adding artwork. */
const people = [
  "emma-collins", "marcus-johnson", "jasmine-brooks", "olivia-bennett",
  "sofia-ramirez", "ryan-sullivan", "hannah-walsh", "chloe-nguyen",
  "ava-mitchell", "daniel-kim", "jordan-reyes", "mateo-alvarez",
  "tyler-hayes", "andre-williams", "nathan-cole", "diane-foster",
];

const initialsAvatar = (name: string, hue: number, size: number) => {
  const initials = name.split("-").map(word => word[0]?.toUpperCase() ?? "").slice(0, 2).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 96 96"><rect width="96" height="96" fill="hsl(${hue} 45% 82%)"/><text x="48" y="60" text-anchor="middle" font-family="sans-serif" font-size="34" fill="hsl(${hue} 50% 22%)">${initials}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

export const v2Avatars = people.map((id, index) => initialsAvatar(id, (index * 47) % 360, 96));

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
  return initialsAvatar(id, ((index % people.length) * 47) % 360, size);
}
