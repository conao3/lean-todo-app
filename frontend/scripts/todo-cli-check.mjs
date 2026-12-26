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
  assert.equal(
    step(empty, { type: 'add', title: '📚'.repeat(200) }).items[0].title,
    '📚'.repeat(200),
  )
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

test('checked-in artifacts match the compiled Lean contract', () => {
  const script = fileURLToPath(new URL('./contract.mjs', import.meta.url))
  const check = spawnSync(process.execPath, [script, '--check'], { encoding: 'utf8' })
  assert.ifError(check.error)
  assert.equal(check.status, 0, check.stderr)
})

test('rejects unsafe identifiers, noncanonical snapshots and capacity overflow', () => {
  const item = { id: 0, title: 'first', done: true }
  const clear = { type: 'clearCompleted' }
  const add = { type: 'add', title: 'more' }
  const max = Number.MAX_SAFE_INTEGER
  assert.equal(send({ items: [], nextId: max }, add).ok, false)
  assert.equal(send({ items: [], nextId: max + 1 }, clear).ok, false)
  assert.equal(send(empty, { type: 'remove', id: max + 1 }).ok, false)
  assert.equal(send(empty, { ...clear, extra: true }).ok, false)
  for (const title of [' a', 'a\u0085', '', 'a\0b', 'a'.repeat(201)]) {
    assert.equal(send({ items: [{ ...item, title }], nextId: 1 }, clear).ok, false)
  }
  const items = Array.from({ length: 1000 }, (_, id) => ({ ...item, id }))
  assert.equal(send({ items, nextId: 1000 }, add).ok, false)
  assert.deepEqual(step({ items, nextId: 1000 }, clear), { items: [], nextId: 1000 })
  items.push({ ...item, id: 1000 })
  assert.equal(send({ items, nextId: 1001 }, clear).ok, false)
})

test('JSON integers are exact and SQLite booleans are restricted to 0 and 1', () => {
  const input = (n) => `{"state":{"items":[],"nextId":${n}},"command":{"type":"clearCompleted"}}`
  assert.deepEqual(run(input('1.0')).state, { items: [], nextId: 1 })
  assert.equal(run(input('1.00000000000000001')).ok, false)
  const restore = (done, title = 'test') => {
    const result = spawnSync(executable, ['--restore'], {
      input: JSON.stringify({ items: [{ id: 0, title, done }], nextId: 1 }),
      encoding: 'utf8',
    })
    assert.equal(result.status, 0, result.stderr)
    return JSON.parse(result.stdout)
  }
  assert.equal(restore(1).state.items[0].done, true)
  assert.equal(restore(0).state.items[0].done, false)
  assert.equal(restore(1, ' padded').ok, false)
  for (const bad of [true, 2, -1, '0', null]) assert.equal(restore(bad).ok, false)
})
