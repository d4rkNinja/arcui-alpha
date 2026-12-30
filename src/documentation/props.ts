export type PropDoc = { name: string; type: string; optional: boolean; defaultValue?: string; note?: string }

function block(source: string, open: number) {
  let depth = 0
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++
    if (source[i] === '}' && !--depth) return source.slice(open + 1, i)
  }
  return ''
}

function fields(body: string) {
  const out: { raw: string; note?: string }[] = []
  let depth = 0, current = '', note: string | undefined
  for (let i = 0; i < body.length; i++) {
    if (body.startsWith('/*', i)) {
      const end = body.indexOf('*/', i + 2)
      if (depth === 0) note = body.slice(i + 2, end).replace(/^\*/, '').replace(/\n\s*\*?/g, ' ').trim()
      i = end + 1
      continue
    }
    const c = body[i]
    if ('{(<['.includes(c)) depth++
    if ('})]'.includes(c) || (c === '>' && body[i - 1] !== '=')) depth--
    if ((c === ';' || c === '\n') && depth <= 0) {
      if (current.trim()) { out.push({ raw: current.trim(), note }); note = undefined }
      current = ''
      depth = 0
    } else current += c
  }
  if (current.trim()) out.push({ raw: current.trim(), note })
  return out
}

/** Reads the props of the exported component straight from its source, so docs cannot drift from code. */
export function parseProps(source: string, component: string): PropDoc[] {
  let body = ''
  let defaults = ''
  const signature = new RegExp(`function ${component}(?:<[^(]*>)?\\s*\\(\\s*\\{`).exec(source)
  if (signature) {
    const open = signature.index + signature[0].length - 1
    defaults = block(source, open)
    const after = source.slice(open + defaults.length + 2)
    const inline = after.match(/^\s*:\s*(?:Partial<)?\{/)
    if (inline) body = block(after, inline[0].length - 1)
  }
  if (!body) {
    const declared = new RegExp(`(?:interface ${component}(?:Content)?Props[^{]*|type ${component}Props[^=]*=\\s*)\\{`).exec(source)
    if (declared) body = block(source, declared.index + declared[0].length - 1)
  }
  return fields(body).flatMap(({ raw, note }) => {
    const m = raw.match(/^["']?([\w-]+)["']?(\?)?\s*:\s*([\s\S]+)$/)
    if (!m) return []
    const [, name, optional] = m
    const type = /^\w+$/.test(m[3].replace(/[,;]$/, '').trim()) ? m[3].replace(/[,;]$/, '').trim() : m[3]
    // Commas inside a quoted label or an array are part of the default.
    const value = defaults.match(new RegExp(`\\b${name}\\s*=\\s*(\\[[^\\]\\n]*\\]|"[^"\\n]*"|'[^'\\n]*'|[^,\\n]+)`))?.[1]?.trim()
    // A local alias of string literals reads better spelled out: `ButtonVariant` -> 'primary' | 'secondary'.
    const alias = source.match(new RegExp(`type ${type.trim()}\\s*=\\s*((?:\\s*\\|?\\s*["'][\\w-]+["'])+)`, 'm'))?.[1]
    return [{ name, type: (alias ?? type).replace(/\s+/g, ' ').replace(/^\s*\|\s*/, '').replace(/[,;]$/, '').trim(), optional: !!optional || !!value, defaultValue: value, note }]
  })
}

export const docComment = (source: string, component: string) =>
  source.match(new RegExp(`/\\*\\*((?:(?!\\*/)[\\s\\S])*)\\*/\\s*export (?:default )?(?:function|const) ${component}\\b`))?.[1]?.replace(/\n\s*\*?/g, ' ').trim()
