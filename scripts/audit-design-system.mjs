/** Static regression guard against committed source; no mutable exception baseline. */
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const committed = {}
const literals = source => [...source.matchAll(/#[\da-fA-F]{3,8}\b|rgba?\([^)]*\)|(?:font-size\s*:\s*[\d.]+(?:px|rem)|fontSize\s*:\s*\d+)|font-family[ \t]*:[ \t]*(?![ \t]*var\()[^;}\n]+|font-weight\s*:\s*\d+|fontWeight\s*:\s*\d+/g)]
function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]) }
const findings = {}
const inventory = []
for (const file of walk(path.join(root, 'src')).filter(f => /\.(css|jsx|tsx)$/.test(f))) {
  const relative = path.relative(root, file)
  const source = fs.readFileSync(file, 'utf8')
  if (relative !== 'src/design/theme.css') {
    const matches = literals(source)
    const prior = spawnSync('git', ['show', `HEAD:${relative}`], { cwd: root, encoding: 'utf8' })
    if (prior.status === 0) for (const [value] of literals(prior.stdout)) { const key = `${relative}: ${value}`; committed[key] = (committed[key] || 0) + 1 }
    for (const [value] of matches) { const key = `${relative}: ${value}`; findings[key] = (findings[key] || 0) + 1 }
  }
  if (/\.[jt]sx$/.test(file)) {
    const count = pattern => [...source.matchAll(pattern)].length
    const native = count(/<(?:button|input|select|textarea)\b/g)
    const shared = count(/<(?:Button|Input|Select|PasswordInput|PhoneRuInput|Field|Checkbox|Radio|Switch|IconButton|AppDialog|ComboBox|Card|Pill|SectionTabs)\b/g)
    if (native || shared) inventory.push({ file: relative, native, shared })
  }
}
const routes = [...fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8').matchAll(/path=["']([^"']+)["']/g)].map(m => m[1])
const additions = Object.entries(findings).filter(([key, count]) => count > (committed[key] || 0))
if (additions.length) { console.error('New literal styles outside theme:', additions); process.exitCode = 1 }
else console.log(`No new literal color/type drift against HEAD (${Object.keys(findings).length} existing artwork/layout literals).`)
if (process.argv.includes('--inventory')) {
  fs.writeFileSync(path.join(root, 'design-system/control-inventory.json'), JSON.stringify({ scope: 'Static JSX/TSX counts; native controls may use shared CSS adapters. Not runtime coverage.', routes, controls: inventory }, null, 2) + '\n')
  console.log(`Inventory: ${routes.length} route declarations, ${inventory.length} control-bearing files`)
}
