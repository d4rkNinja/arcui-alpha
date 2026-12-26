/**
 * Minimal QR Code encoder: byte mode, error correction level M, versions 1 to 10 (up to 213 bytes).
 * Written for the two factor card so the setup code is a real, scannable otpauth QR.
 */

export interface QrMatrix {
  size: number
  modules: boolean[][]
}

/** Error correction codewords per block and block counts for level M, versions 1 to 10. */
const ECC_PER_BLOCK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5]

const bit = (value: number, i: number) => ((value >>> i) & 1) !== 0

function rawModules(version: number) {
  let result = (16 * version + 128) * version + 64
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2
    result -= (25 * align - 10) * align - 55
    if (version >= 7) result -= 36
  }
  return result
}

const dataCodewords = (version: number) => Math.floor(rawModules(version) / 8) - ECC_PER_BLOCK[version - 1] * BLOCKS[version - 1]

function gfMultiply(x: number, y: number) {
  let z = 0
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z
}

function divisor(degree: number) {
  const result = new Array<number>(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) {
      result[j] = gfMultiply(result[j], root)
      if (j + 1 < degree) result[j] ^= result[j + 1]
    }
    root = gfMultiply(root, 0x02)
  }
  return result
}

function remainder(data: number[], div: number[]) {
  const result = new Array<number>(div.length).fill(0)
  for (const b of data) {
    const factor = b ^ (result.shift() as number)
    result.push(0)
    div.forEach((coef, i) => {
      result[i] ^= gfMultiply(coef, factor)
    })
  }
  return result
}

function alignmentPositions(version: number, size: number) {
  if (version === 1) return []
  const count = Math.floor(version / 7) + 2
  const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2
  const result = [6]
  for (let pos = size - 7; result.length < count; pos -= step) result.splice(1, 0, pos)
  return result
}

function encodeData(bytes: number[], version: number) {
  const bits: number[] = []
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1)
  }
  push(0b0100, 4)
  push(bytes.length, version < 10 ? 8 : 16)
  bytes.forEach((b) => push(b, 8))
  const capacity = dataCodewords(version) * 8
  push(0, Math.min(4, capacity - bits.length))
  push(0, (8 - (bits.length % 8)) % 8)
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) push(pad, 8)
  const out = new Array<number>(bits.length / 8).fill(0)
  bits.forEach((b, i) => {
    out[i >>> 3] |= b << (7 - (i & 7))
  })
  return out
}

function interleave(data: number[], version: number) {
  const blocks = BLOCKS[version - 1]
  const eccLen = ECC_PER_BLOCK[version - 1]
  const raw = Math.floor(rawModules(version) / 8)
  const shortBlocks = blocks - (raw % blocks)
  const shortLen = Math.floor(raw / blocks)
  const div = divisor(eccLen)
  const all: number[][] = []
  for (let i = 0, k = 0; i < blocks; i += 1) {
    const length = shortLen - eccLen + (i < shortBlocks ? 0 : 1)
    const chunk = data.slice(k, k + length)
    k += length
    const ecc = remainder(chunk, div)
    if (i < shortBlocks) chunk.push(0)
    all.push(chunk.concat(ecc))
  }
  const result: number[] = []
  for (let i = 0; i < all[0].length; i += 1) {
    all.forEach((block, j) => {
      if (i !== shortLen - eccLen || j >= shortBlocks) result.push(block[i])
    })
  }
  return result
}

function penalty(m: boolean[][], size: number) {
  let score = 0
  let dark = 0
  for (let y = 0; y < size; y += 1) {
    for (let pass = 0; pass < 2; pass += 1) {
      let run = 1
      for (let i = 1; i < size; i += 1) {
        const a = pass ? m[i][y] : m[y][i]
        const b = pass ? m[i - 1][y] : m[y][i - 1]
        if (a === b) {
          run += 1
          if (run === 5) score += 3
          else if (run > 5) score += 1
        } else run = 1
      }
    }
    for (let x = 0; x < size; x += 1) {
      if (m[y][x]) dark += 1
      if (x < size - 1 && y < size - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) score += 3
    }
  }
  const total = size * size
  score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10
  return score
}

/** Encodes text as a QR matrix, or null when it does not fit version 10. */
export function encodeQr(text: string): QrMatrix | null {
  const bytes = Array.from(new TextEncoder().encode(text))
  let version = 0
  for (let v = 1; v <= 10; v += 1) {
    const need = 4 + (v < 10 ? 8 : 16) + bytes.length * 8
    if (need <= dataCodewords(v) * 8) {
      version = v
      break
    }
  }
  if (!version) return null
  const size = version * 4 + 17
  const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  const reserved = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  const set = (x: number, y: number, dark: boolean) => {
    modules[y][x] = dark
    reserved[y][x] = true
  }

  for (let i = 0; i < size; i += 1) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy))
        const x = cx + dx
        const y = cy + dy
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, dist !== 2 && dist !== 4)
      }
    }
  }
  finder(3, 3)
  finder(size - 4, 3)
  finder(3, size - 4)
  const align = alignmentPositions(version, size)
  align.forEach((cy, i) =>
    align.forEach((cx, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (i === align.length - 1 && j === 0)) return
      for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }),
  )
  const formatBits = (mask: number) => {
    const data = (0 << 3) | mask
    let rem = data
    for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
    const bits = ((data << 10) | rem) ^ 0x5412
    for (let i = 0; i <= 5; i += 1) set(8, i, bit(bits, i))
    set(8, 7, bit(bits, 6))
    set(8, 8, bit(bits, 7))
    set(7, 8, bit(bits, 8))
    for (let i = 9; i < 15; i += 1) set(14 - i, 8, bit(bits, i))
    for (let i = 0; i < 8; i += 1) set(size - 1 - i, 8, bit(bits, i))
    for (let i = 8; i < 15; i += 1) set(8, size - 15 + i, bit(bits, i))
    set(8, size - 8, true)
  }
  formatBits(0)
  if (version >= 7) {
    let rem = version
    for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
    const bits = (version << 12) | rem
    for (let i = 0; i < 18; i += 1) {
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      set(a, b, bit(bits, i))
      set(b, a, bit(bits, i))
    }
  }

  const codewords = interleave(encodeData(bytes, version), version)
  let at = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j
        const upward = ((right + 1) & 2) === 0
        const y = upward ? size - 1 - vert : vert
        if (!reserved[y][x] && at < codewords.length * 8) {
          modules[y][x] = bit(codewords[at >>> 3], 7 - (at & 7))
          at += 1
        }
      }
    }
  }

  const invert = (mask: number, x: number, y: number) => {
    switch (mask) {
      case 0: return (x + y) % 2 === 0
      case 1: return y % 2 === 0
      case 2: return x % 3 === 0
      case 3: return (x + y) % 3 === 0
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0
      case 5: return ((x * y) % 2) + ((x * y) % 3) === 0
      case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0
      default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
    }
  }
  const mask = (n: number) => {
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (!reserved[y][x] && invert(n, x, y)) modules[y][x] = !modules[y][x]
  }
  let best = 0
  let bestScore = Infinity
  for (let n = 0; n < 8; n += 1) {
    mask(n)
    formatBits(n)
    const score = penalty(modules, size)
    if (score < bestScore) {
      bestScore = score
      best = n
    }
    mask(n)
  }
  mask(best)
  formatBits(best)
  return { size, modules }
}
