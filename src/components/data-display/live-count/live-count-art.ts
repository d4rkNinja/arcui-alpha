/** Floor plan drawing for the live count card: mats, walls and small marks for each area of the gym. Path data only; colors come from CSS. */
export const FLOOR_W = 600
export const FLOOR_H = 215

/** Converts a floor plan point to the lat and lon the card reads: lon -180 to 180 runs left to right, lat 80 to -60 runs top to bottom. */
export const spot = (x: number, y: number) => ({ lat: 80 - (y / FLOOR_H) * 140, lon: (x / FLOOR_W) * 360 - 180 })
/** The reverse of spot: a lat and lon to a point on the drawing. */
export const floorPoint = (lat: number, lon: number) => ({ x: ((lon + 180) / 360) * FLOOR_W, y: ((80 - lat) / 140) * FLOOR_H })

export const floorOutline = 'M8 8H592V207H8z'
export const floorMats = ['M40 36H214V112H40z', 'M250 36H424V112H250z', 'M452 36H566V128H452z', 'M118 140H480V188H118z']
export const floorWalls: Array<{ code: string; d: string }> = [
  { code: 'SL', d: 'M20 24V190' },
  { code: 'RF', d: 'M70 20H420' },
  { code: 'AR', d: 'M450 20H574' },
  { code: 'KD', d: 'M582 50V150' },
  { code: 'TB', d: 'M130 198H470' },
]
/** Small round holds along the walls. */
export const floorHolds = 'M20 60h.01M20 90h.01M20 124h.01M20 156h.01M110 20h.01M170 20h.01M230 20h.01M300 20h.01M360 20h.01M480 20h.01M530 20h.01M582 80h.01M582 118h.01M190 198h.01M260 198h.01M330 198h.01M400 198h.01'

export const areaNames: Record<string, string> = { SL: 'Slab wall', RF: 'Roof cave', AR: 'Arete corner', KD: 'Kids wall', TB: 'Training board' }
export const areaGlyphs: Record<string, string[]> = {
  SL: ['M2 14 14 6', 'M2 14H14'],
  RF: ['M2 4H14L9 13'],
  AR: ['M8 2 3 14H13z'],
  KD: ['M6 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0', 'M4 14v-4h8v4'],
  TB: ['M3 3h10v10H3z', 'M6 6h.01M10 6h.01M8 9h.01M6 11h.01M10 11h.01'],
}
export const fallbackGlyph = ['M3 8h10']
