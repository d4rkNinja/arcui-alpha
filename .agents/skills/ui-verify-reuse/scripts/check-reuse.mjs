#!/usr/bin/env node
// Component reuse: finds hand-rolled versions of things the library already provides. Plain Node, no dependencies.
//   node check-reuse.mjs [folders or files] [--strict] [--include-library]
// Advisory by default. --strict exits 1 when anything is found. Mark a deliberate case on its line or the line above:
//   reuse-ok: reason
// The library itself (components/ui-system, or src/components in this repository) is skipped unless --include-library.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const strict = args.includes('--strict')
const library = args.includes('--include-library')
const roots = args.filter((a) => !a.startsWith('--'))
const skip = new Set(['node_modules', 'dist', 'build', 'public', '.git', '.next', 'coverage', 'tests'])
const walk = (dir) => (statSync(dir).isFile() ? [dir] : readdirSync(dir).flatMap((name) => (skip.has(name) ? [] : walk(path.join(dir, name)))))
const isLibrary = (file) => /components[\\/]ui-system[\\/]|(^|[\\/])src[\\/](components|design-system)[\\/]/.test(file)

const rules = [
  [/<button\b/, 'button', 'Raw <button>. Use Button (it covers loading, outcome, icon-only and soft variants). Rows that are one big hit area are fine: mark them reuse-ok.'],
  [/<input\b[^>]*type=["']checkbox/, 'checkbox', 'Raw checkbox. Use Checkbox, or Switch when it applies at once.'],
  [/<input\b[^>]*type=["']radio/, 'radio-group', 'Raw radio. Use RadioGroup, RadioCards or SegmentedControl.'],
  [/<input\b[^>]*type=["']range/, 'slider', 'Raw range input. Use Slider or one of its variants.'],
  [/<input\b[^>]*type=["'](date|datetime-local|month)/, 'date-picker', 'Native date input. Use DatePicker or DateRangePicker.'],
  [/<input\b[^>]*type=["']file/, 'file-dropzone', 'Raw file input. Use FileDropzone or UploadQueue.'],
  [/<input\b[^>]*type=["']search/, 'search-field', 'Raw search input. Use SearchField or ExpandingSearch.'],
  [/<input\b(?![^>]*type=["'](checkbox|radio|range|date|datetime-local|month|file|search|hidden))/, 'input', 'Raw <input>. Use Input (leading, trailing, clearable, count), NumberField, PasswordField or FormField.'],
  [/<textarea\b/, 'textarea', 'Raw <textarea>. Use Textarea.'],
  [/<select\b/, 'select', 'Native <select>. Use Select, Combobox or MultiSelect.'],
  [/<dialog\b|role=["'](alert)?dialog["']/, 'dialog', 'Hand-rolled dialog. Use Dialog, Drawer, BottomSheet or InlineConfirm.'],
  [/role=["']tablist["']/, 'tabs', 'Hand-rolled tab list. Use Tabs or SegmentedControl.'],
  [/role=["']switch["']/, 'switch', 'Hand-rolled switch. Use Switch.'],
  [/role=["']menu["']/, 'dropdown-menu', 'Hand-rolled menu. Use DropdownMenu, ContextMenu or ActionMenu.'],
  [/role=["']tooltip["']/, 'tooltip', 'Hand-rolled tooltip. Use Tooltip.'],
  [/role=["']progressbar["']|<progress\b/, 'progress', 'Hand-rolled progress. Use Progress or UsageMeter.'],
  [/<table\b/, 'sortable-data-table', 'Raw <table>. Check SortableDataTable, RecordTable, TreeTable and PlanMatrix first.'],
  [/<kbd\b/, 'kbd', 'Raw <kbd>. Use Kbd.'],
  [/(?<![\w.])(window\.)?(confirm|alert)\(\s*['"`]/, 'inline-confirm', 'Browser confirm/alert. Use InlineConfirm, Dialog or Toast.'],
  [/navigator\.clipboard\.writeText/, 'copy-button', 'Hand-rolled copy. Use CopyButton (or useCopyFeedback).'],
  [/layoutId=["'{]/, 'ElasticIndicator', 'A shared-layout pill. For moving selection use <ElasticIndicator> from design-system/motion/indicator.'],
]

const files = (roots.length ? roots : [existsSync('src') ? 'src' : '.']).flatMap(walk).filter((f) => /\.(tsx|jsx)$/.test(f) && (library || !isLibrary(f)))
const found = []
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split('\n')
  lines.forEach((line, i) => {
    if (/reuse-ok: \S/.test(line) || /reuse-ok: \S/.test(lines[i - 1] ?? '')) return
    const code = line.replace(/(?<!:)\/\/.*$/, '')
    if (/^\s*(\*|\/\*)/.test(code)) return
    for (const [pattern, use, why] of rules) if (pattern.test(code)) found.push({ use, at: `${file}:${i + 1}`, why })
  })
}
for (const f of found) console.log(`${f.use}  ${f.at}  ${f.why}`)
console.log(`component reuse: ${found.length} candidates in ${files.length} files${found.length && !strict ? ' (advisory)' : ''}`)
process.exitCode = strict && found.length ? 1 : 0
