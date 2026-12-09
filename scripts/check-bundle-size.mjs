// Fails when the ui bundle outgrows its budget, so a heavy dependency cannot
// slip in unnoticed. Run after `npm run build:ui`.
//
// Budgets are gzip sizes of the JavaScript the browser downloads. They sit
// about 10% above the size when they were set, so a deliberate dependency
// bump fits and an accidental import (a second language model, a whole
// icon set) does not. Raise a budget in the same PR that justifies it.
import { readdirSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

const BUDGET_KB = { js: 420 } // measured: 380 kB gzip; roughly 41% react-dom, 33% tinyld (language model), 26% framer-motion

const dir = fileURLToPath(new URL('../ui/dist/assets/', import.meta.url))
let files
try {
  files = readdirSync(dir)
} catch {
  console.error(`No build found in ${dir}. Run "npm run build:ui" first.`)
  process.exit(1)
}

const js = files.filter(f => f.endsWith('.js'))
if (js.length === 0) {
  console.error('No JavaScript in the ui build.')
  process.exit(1)
}

const kb = js.reduce((sum, f) => sum + gzipSync(readFileSync(dir + f)).length, 0) / 1024
console.log(`ui JavaScript: ${kb.toFixed(0)} kB gzip (budget ${BUDGET_KB.js} kB)`)
if (kb > BUDGET_KB.js) {
  console.error('Over budget. Find what grew (build with --sourcemap) before raising the budget.')
  process.exit(1)
}
