// Writes src/design-system/tokens/tokens.css from the single token source.
import { writeCss } from '../cli/write-css.mjs'
import { root } from '../cli/registry.mjs'
import path from 'node:path'

await writeCss(path.join(root, 'src/design-system'))
console.log('tokens.css written')
