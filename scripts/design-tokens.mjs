/** Generate both design exports from the CSS source; --check never writes. */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const css = fs.readFileSync(path.join(root, 'src/design/theme.css'), 'utf8')
const vars = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()]))
function resolve(value, seen = new Set()) {
  return value.replace(/var\(--([\w-]+)\)/g, (original, key) => {
    if (!vars[key] || seen.has(key)) return original
    return resolve(vars[key], new Set([...seen, key]))
  })
}
function classify(key, value) {
  if (/^#[0-9a-f]{3,8}$/i.test(value)) return 'color'
  if (key.startsWith('font-weight')) return 'fontWeight'
  if (key.startsWith('font-sans')) return 'fontFamily'
  if (/^-?[\d.]+px$/.test(value)) return 'dimension'
  if (/^[\d.]+ms$/.test(value)) return 'duration'
  if (/^[\d.]+$/.test(value)) return 'number'
  return 'other'
}
const dtcg = { $description: 'Generated from src/design/theme.css. Run npm run design:tokens. CSS expressions are preserved as other tokens.' }
const studio = { carpas: {} }
for (const [key, raw] of Object.entries(vars)) {
  const value = resolve(raw)
  const type = classify(key, value)
  dtcg[key] = { $type: type, $value: ['number', 'fontWeight'].includes(type) ? Number(value) : value, $description: `CSS --${key}` }
  studio.carpas[key] = { type: ({ dimension: 'sizing', fontFamily: 'fontFamilies', fontWeight: 'fontWeights', duration: 'other' })[type] || type, value: dtcg[key].$value }
}
let failed = false
for (const [name, data] of Object.entries({ 'carpas.tokens.json': dtcg, 'carpas.tokens-studio.json': studio })) {
  const file = path.join(root, 'design-system/tokens', name)
  const content = JSON.stringify(data, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== content) { console.error(`Stale tokens: ${name}. Run npm run design:tokens`); failed = true }
  } else fs.writeFileSync(file, content)
}
if (failed) process.exitCode = 1
else console.log(`Design tokens ${process.argv.includes('--check') ? 'match' : 'generated from'} theme.css (${Object.keys(vars).length} tokens)`)
