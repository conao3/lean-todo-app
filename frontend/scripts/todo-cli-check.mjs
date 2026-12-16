import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const executable = fileURLToPath(new URL('../../backend/.lake/build/bin/todo', import.meta.url))
const empty = { items: [], nextId: 0 }

function run(input) {
  const result = spawnSync(executable, { input, encoding: 'utf8', timeout: 5_000 })
  assert.ifError(result.error)
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

function send(state, command) {
  return run(JSON.stringify({ state, command }))
}

function step(state, command) {
  const result = send(state, command)
  assert.equal(result.ok, true, result.error)
  return result.state
}

test('clear-completed keeps active items in order, is idempotent, and never reuses ids', () => {
  let state = empty
  for (const title of ['First', 'Second', 'Third']) state = step(state, { type: 'add', title })
  const original = state
  state = step(state, { type: 'toggle', id: 1 })
  assert.deepEqual(step(state, { type: 'toggle', id: 1 }), original)

  state = step(state, { type: 'clearCompleted' })
  assert.deepEqual(state, { items: [original.items[0], original.items[2]], nextId: 3 })
  assert.deepEqual(step(state, { type: 'clearCompleted' }), state)
  for (const type of ['toggle', 'remove']) assert.deepEqual(step(state, { type, id: 1 }), state)
  assert.equal(step(state, { type: 'add', title: 'Fourth' }).items[0].id, 3)
})

test('the CLI agrees with frontend title normalization and limits', () => {
  const title = '\uFEFF\u0085  Read \t books　'
  assert.equal(step(empty, { type: 'add', title }).items[0].title, 'Read \t books')
  assert.equal(step(empty, { type: 'add', title: '📚'.repeat(200) }).items[0].title, '📚'.repeat(200))
  for (const badTitle of ['', ' \u0085　\uFEFF ', '📚'.repeat(201)]) {
    assert.equal(send(empty, { type: 'add', title: badTitle }).ok, false)
  }
})

test('the CLI rejects malformed requests and invalid state', () => {
  assert.equal(run('not JSON').ok, false)
  assert.equal(send(empty, { type: 'toggle', id: -1 }).ok, false)
  assert.equal(send(empty, { type: 'remove', id: 0.5 }).ok, false)
  assert.equal(send(empty, { type: 'unknown' }).ok, false)
  const item = { id: 0, title: 'Synthetic', done: false }
  assert.equal(send({ items: [item], nextId: 0 }, { type: 'clearCompleted' }).ok, false)
  assert.equal(send({ items: [item, item], nextId: 1 }, { type: 'clearCompleted' }).ok, false)
})
