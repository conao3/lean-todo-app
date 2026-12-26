import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from 'vitest'
import { ddl } from '#/server/ddl.gen'
import { openDatabase } from '#/server/persistence'
import { createTodoStore, runTodoExecutable } from '#/server/todo-store'
import {
  MAX_TODOS,
  parseCommand,
  parseLeanResponse,
  type Command,
  type Request,
  type Response,
} from '#/todo'

const binary = resolve('../backend/.lake/build/bin/todo')
const integration = test.skipIf(!existsSync(binary))
const run = (input: string) => runTodoExecutable(binary, input)

test('SQLite enforces the fields and ordering of a verified snapshot', () => {
  const db = new DatabaseSync(':memory:')
  try {
    db.exec(ddl)
    db.exec('UPDATE todo_state SET nextId = 3')
    const insert = db.prepare('INSERT INTO todos VALUES (?, ?, ?, ?)')
    insert.run(0, '📚'.repeat(200), 1, 0)
    for (const row of [
      [0, 'duplicate', 0, 1],
      [1, 'position', 0, 0],
      [1, 'full', 0, 1000],
      [3, 'future', 0, 1],
      [-1, 'negative', 0, 1],
      [1, 'bool', 2, 1],
      [1, '', 0, 1],
      [1, 'a\0b', 0, 1],
      [1, '\uFEFFx', 0, 1],
      [1, '📚'.repeat(201), 0, 1],
    ])
      expect(() => insert.run(...row)).toThrow()
    expect(() => db.exec('UPDATE todos SET id = 3')).toThrow()
    expect(() => db.exec('UPDATE todo_state SET nextId = 0')).toThrow()
    expect(() => db.exec('DELETE FROM todo_state')).toThrow()
    expect(() => db.exec('REPLACE INTO todo_state VALUES (1, 0)')).toThrow()
    db.exec(ddl)
    expect(db.prepare('SELECT nextId FROM todo_state').get()?.nextId).toBe(3)
  } finally {
    db.close()
  }
})

integration('typed commands round-trip through Lean and SQLite across restarts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lean-todo-'))
  const path = join(dir, 'state.sqlite')
  let db = openDatabase(path, binary)
  try {
    const store = createTodoStore(run, db)
    const commands: Command[] = [
      { type: 'add', title: ' Read\u0085' },
      { type: 'add', title: 'Write' },
      { type: 'toggle', id: 0 },
    ]
    for (const command of commands) await store.apply(parseCommand(command))
    const state = store.getState()
    expect(state.items.map((t) => [t.title, t.done])).toEqual([
      ['Write', false],
      ['Read', true],
    ])
    db.close()
    db = openDatabase(path, binary)
    expect(db.initial).toEqual(state)
    const restarted = createTodoStore(run, db)
    await restarted.apply({ type: 'clearCompleted' })
    await restarted.apply({ type: 'remove', id: 1 })
    db.close()
    db = openDatabase(path, binary)
    expect(db.initial).toEqual({ items: [], nextId: 2 })
    const added = await createTodoStore(run, db).apply({ type: 'add', title: 'New' })
    expect(added.items[0].id).toBe(2)
    expect(() => db.save({ ...added, items: [...added.items, ...added.items] })).toThrow()
    db.close()
    db = openDatabase(path, binary)
    expect(db.initial).toEqual(added)
  } finally {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

integration('the TypeScript guards and Lean CLI reject the same malformed payloads', async () => {
  const state = { items: [], nextId: 0 }
  const valid = { state, command: { type: 'add', title: '📚'.repeat(200) } } satisfies Request
  expect(parseLeanResponse(await run(JSON.stringify(valid))).items[0].title).toBe(
    valid.command.title,
  )
  for (const command of [
    { type: 'clearCompleted', id: 1 },
    { type: 'toggle', id: -1 },
    { type: 'add', title: ' \uFEFF' },
    { type: 'add', title: 'a\0b' },
    { type: 'add', title: '📚'.repeat(201) },
    { type: 'remove' },
  ]) {
    expect(() => parseCommand(command)).toThrow()
    const stdout = await run(JSON.stringify({ state, command }))
    const response: Response = JSON.parse(stdout)
    expect(response.ok).toBe(false)
    expect(() => parseLeanResponse(stdout)).toThrow()
  }
})

integration('capacity toggles preserve rows and track only committed values', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lean-todo-'))
  const path = join(dir, 'state.sqlite')
  const setup = new DatabaseSync(path)
  setup.exec(ddl)
  setup.exec(`CREATE TRIGGER prevent_rewrite BEFORE DELETE ON todos
    WHEN OLD.title = 'locked' BEGIN SELECT RAISE(ABORT, 'rewrite'); END`)
  setup.close()
  let db = openDatabase(path, binary)
  try {
    const items = Array.from({ length: MAX_TODOS }, (_, id) => ({
      id,
      title: 'locked',
      done: false,
    }))
    const state = { items, nextId: MAX_TODOS }
    db.save(state)
    items[0].done = true
    db.save(state)
    items[1].title = 'changed'
    items[0].done = false
    expect(() => db.save(state)).toThrow('rewrite')
    items[1].title = 'locked'
    db.save(state)
    db.close()
    db = openDatabase(path, binary)
    expect(db.initial).toEqual(state)
    db.initial.items[1].done = true
    db.save(db.initial)
    const writer = new DatabaseSync(path)
    try {
      expect(writer.prepare('SELECT done FROM todos WHERE id = 1').get()?.done).toBe(1)
      writer.exec('UPDATE todos SET done = 0 WHERE id = 1')
      db.initial.items[2].done = true
      expect(() => db.save(db.initial)).toThrow('changed externally')
    } finally {
      writer.close()
    }
  } finally {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
