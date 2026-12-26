import { execFileSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { MAX_TODOS, parseLeanResponse, type TodoList } from '#/todo'
import { ddl } from './ddl.gen'

function singleToggle(previous: TodoList | undefined, state: TodoList) {
  if (!previous || state.nextId !== previous.nextId || state.items.length !== MAX_TODOS) return
  let changed: TodoList['items'][number] | undefined
  for (const [index, todo] of state.items.entries()) {
    const old = previous.items[index]
    if (todo.id !== old.id || todo.title !== old.title) return
    if (todo.done !== old.done) {
      if (changed) return
      changed = todo
    }
  }
  return changed
}

export function openDatabase(path: string, executable: string) {
  const db = new DatabaseSync(path)
  const version = () => db.prepare('PRAGMA data_version').get()!.data_version
  try {
    db.exec(ddl)
    const originalVersion = version()
    const meta = db.prepare('SELECT nextId FROM todo_state').get()
    const items = db.prepare('SELECT id, title, done FROM todos ORDER BY position').all()
    const initial =
      items.length === 0 && meta?.nextId === 0
        ? { items: [], nextId: 0 }
        : parseLeanResponse(
            execFileSync(executable, ['--restore'], {
              input: JSON.stringify({ ...meta, items }),
              encoding: 'utf8',
              timeout: 5000,
              maxBuffer: 2 * 1024 * 1024,
            }),
          )

    const update = db.prepare('UPDATE todo_state SET nextId = ?')
    const insert = db.prepare('INSERT INTO todos (id, title, done, position) VALUES (?, ?, ?, ?)')
    const toggle = db.prepare('UPDATE todos SET done = ? WHERE id = ?')
    // At capacity, unique positions in [0, MAX_TODOS) must be dense.
    // Callers can mutate both initial and saved lists, so keep a private copy.
    const snapshot = (state: TodoList) =>
      state.items.length === MAX_TODOS
        ? { nextId: state.nextId, items: state.items.map((todo) => ({ ...todo })) }
        : undefined
    let committed = snapshot(initial)
    return {
      initial,
      close: () => db.close(),
      save(state: TodoList) {
        db.exec('BEGIN IMMEDIATE')
        try {
          if (version() !== originalVersion) throw new Error('Todo database changed externally')
          const changed = singleToggle(committed, state)
          if (changed) {
            if (toggle.run(Number(changed.done), changed.id).changes !== 1) {
              throw new Error('Missing todo')
            }
          } else {
            db.exec('DELETE FROM todos')
            update.run(state.nextId)
            state.items.forEach((todo, index) => {
              insert.run(todo.id, todo.title, Number(todo.done), index)
            })
          }
          const next = snapshot(state)
          db.exec('COMMIT')
          committed = next
        } catch (error) {
          db.exec('ROLLBACK')
          throw error
        }
      },
    }
  } catch (error) {
    db.close()
    throw error
  }
}
