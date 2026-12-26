// Regenerates tokens.css beside a tokens.ts, here or in any project that installed the library.
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** `dir` is the design-system directory containing tokens/ and typography/. */
export async function writeCss(dir) {
  const load = (file) => import(pathToFileURL(path.join(dir, file)).href)
  const [tokens, { buildCss }, { type }] = await Promise.all([load('tokens/tokens.ts'), load('tokens/build-css.ts'), load('typography/type-styles.ts')])
  const out = path.join(dir, 'tokens/tokens.css')
  writeFileSync(out, buildCss(tokens, type))
  return out
}
