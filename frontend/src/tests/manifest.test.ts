import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

test('the web app manifest is named lean-todo', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.json', 'utf8'))
  expect(manifest).toMatchObject({ name: 'lean-todo', short_name: 'lean-todo' })
})
