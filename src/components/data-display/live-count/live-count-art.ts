/** A dotted world map for the live visitors card, as land spans on a 5 degree grid. Path data only; colours come from CSS. */
export const MAP_W = 72
export const MAP_H = 27

/** Longitude and latitude to a point on the grid. */
export const mapPoint = (lat: number, lon: number) => ({ x: (lon + 180) / 5, y: (80 - lat) / 5 })

/** One entry per row from 80 degrees north, listing the first and last land column of each span. */
const land = [
  '16-22 25-32 39-40 55-57', '11-20 25-32 47-64', '3-8 9-23 26-30 31-33 38-42 43-71', '3-23 26-27 37-41 42-70', '4-17 20-23 34-35 37-39 40-68',
  '10-24 34-36 37-64 67-68', '11-23 35-63', '11-22 34-35 38-45 46-62 64-65', '12-21 34-35 40-40 42-44 46-59 61-61 63-64', '12-20 34-42 43-60 62-62',
  '14-17 19-19 33-42 43-47 48-59', '14-16 20-20 33-43 44-47 50-53 55-58', '16-17 33-43 45-46 51-52 55-57 60-60', '18-19 33-45 51-52 56-57 60-61', '21-23 34-44 52-52 56-56 61-61',
  '20-25 38-44 56-59', '20-27 38-43 56-59 63-65', '20-28 39-43 57-58 64-65', '21-28 39-43 45-45 62-64', '22-28 38-43 45-45 60-65',
  '22-27 39-42 45-45 58-65', '22-26 39-42 58-66', '22-25 39-41 59-62 63-65', '22-23 64-65 71-71', '21-22 65-65 70-71',
  '21-22 69-69', '21-22',
]

/** Every land cell as a zero length segment, drawn as dots by a round line cap. */
export const landPath = land.map((row, y) => row.split(' ').map((span) => {
  const [a, b] = span.split('-').map(Number)
  return Array.from({ length: b - a + 1 }, (_, i) => `M${a + i + 0.5} ${y + 0.5}h0`).join('')
}).join('')).join('')

export const cities = [
  { city: 'Berlin', country: 'DE', lat: 52, lon: 13 },
  { city: 'San Francisco', country: 'US', lat: 37, lon: -122 },
  { city: 'Bengaluru', country: 'IN', lat: 13, lon: 77 },
  { city: 'Amsterdam', country: 'NL', lat: 52, lon: 4 },
  { city: 'São Paulo', country: 'BR', lat: -23, lon: -46 },
  { city: 'Tokyo', country: 'JP', lat: 36, lon: 139 },
  { city: 'New York', country: 'US', lat: 41, lon: -74 },
  { city: 'London', country: 'GB', lat: 51, lon: -1 },
  { city: 'Sydney', country: 'AU', lat: -33, lon: 150 },
  { city: 'Lagos', country: 'NG', lat: 7, lon: 4 },
  { city: 'Toronto', country: 'CA', lat: 44, lon: -79 },
  { city: 'Singapore', country: 'SG', lat: 2, lon: 103 },
]
