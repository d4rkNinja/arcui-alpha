/** RFC 6238 TOTP (SHA-1, 6 digits, 30 second step) on Web Crypto. Used by the two factor demo to check real codes. */

export const TOTP_STEP = 30

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function base32Decode(input: string) {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '')
  const out: number[] = []
  let bits = 0
  let value = 0
  for (const char of clean) {
    value = (value << 5) | ALPHABET.indexOf(char)
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return new Uint8Array(out)
}

/** The code for one time step, or null when Web Crypto is unavailable. */
export async function totpAt(secret: string, counter: number): Promise<string | null> {
  const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined
  if (!subtle) return null
  const key = await subtle.importKey('raw', base32Decode(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
  const message = new Uint8Array(8)
  let rest = counter
  for (let i = 7; i >= 0; i -= 1) {
    message[i] = rest & 0xff
    rest = Math.floor(rest / 256)
  }
  const sig = new Uint8Array(await subtle.sign('HMAC', key, message))
  const offset = sig[sig.length - 1] & 0x0f
  const binary = ((sig[offset] & 0x7f) << 24) | (sig[offset + 1] << 16) | (sig[offset + 2] << 8) | sig[offset + 3]
  return String(binary % 1_000_000).padStart(6, '0')
}

export const counterNow = (now = Date.now()) => Math.floor(now / 1000 / TOTP_STEP)

/** True when the code matches the current step or one step either side. */
export async function checkTotp(secret: string, code: string, now = Date.now()) {
  const c = counterNow(now)
  for (const step of [c, c - 1, c + 1]) {
    if ((await totpAt(secret, step)) === code) return true
  }
  return false
}
