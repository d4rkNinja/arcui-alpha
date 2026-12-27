/** Floor plan of the main building, drawn as plain outlines. Colours and strokes come from the stylesheet. */
export const floorViewBox = '0 0 640 400'

const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`

/** Room id, room name and outline. */
export const floorRooms: [string, string, string][] = [
  ['AS', 'Aster studio', 'M20 20h150v150h-110v-40h-40Z'],
  ['BS', 'Birch studio', box(170, 20, 130, 150)],
  ['CS', 'Cedar studio', box(300, 20, 110, 150)],
  ['BR', 'Barre room', box(410, 20, 100, 150)],
  ['AB', 'Aerial bay', box(510, 20, 110, 150)],
  ['DS', 'Dune studio', box(20, 230, 110, 150)],
  ['ES', 'Ember studio', box(130, 230, 110, 150)],
  ['TW', 'Tap workshop', box(240, 230, 100, 150)],
  ['WH', 'Warm up hall', box(340, 230, 100, 150)],
  ['PL', 'Pilates loft', box(440, 230, 90, 150)],
  ['KC', 'Kids corner', box(530, 230, 90, 150)],
]

/** Corridor boards, the stair run and the outer wall. */
export const floorDecor: string[] = [
  'M10 10H630V390H10Z',
  'M20 200H620',
  'M300 182h20M300 190h20M300 198h20M300 206h20M300 214h20',
  'M570 182v36M580 182v36',
]
