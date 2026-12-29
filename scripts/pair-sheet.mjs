// Contact sheet of reference/ours pairs. Usage: node scripts/pair-sheet.mjs out.png name1 name2 ...
import { chromium } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
const [out, ...names] = process.argv.slice(2)
const img = (f) => existsSync(f) ? `<img src="data:image/png;base64,${readFileSync(f).toString('base64')}">` : '<i>no capture</i>'
const html = `<style>body{margin:0;background:#777;font:13px sans-serif;width:1600px;display:grid;grid-template-columns:1fr 1fr;gap:6px}
figure{margin:0;background:#fff;padding:4px}figcaption{font-weight:600}div{display:grid;grid-template-columns:2fr 3fr;gap:4px;align-items:start}img{max-width:100%;max-height:420px}</style>` +
  names.map((n) => `<figure><figcaption>${n} (reference | ours)</figcaption><div>${img(`evidence/compare/${n}/ref-light-1280.png`)}${img(`evidence/compare/${n}/ours-light-1280.png`)}</div></figure>`).join('')
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 400 } })
await p.setContent(html); await p.screenshot({ path: out, fullPage: true }); await b.close()
