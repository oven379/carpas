import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const root = new URL('../../', import.meta.url)
test('у каждой статьи есть обложка, alt и категория', () => {
  const posts = readFileSync(new URL('src/blog/posts.jsx', root), 'utf8')
  const covers = readFileSync(new URL('src/blog/blogCovers.js', root), 'utf8')
  const slugs = [...posts.matchAll(/\n\s*slug:\s*'([^']+)'/g)].map(m => m[1])
  const covered = [...covers.matchAll(/'([^']+)': \{ src: cover\d+, alt: "[^"]+", category: '[^']+' \}/g)].map(m => m[1])
  assert.deepEqual(covered.sort(), slugs.sort())
  for (const match of covers.matchAll(/from '\.\.\/assets\/([^']+)\?url'/g)) assert.ok(existsSync(new URL('src/assets/' + match[1], root)), match[1])
})
