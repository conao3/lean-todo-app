import { execFileSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { parseLeanResponse, type TodoList } from '#/todo'
import { ddl } from './ddl.gen'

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
    return {
      initial,
      close: () => db.close(),
      save(state: TodoList) {
        db.exec('BEGIN IMMEDIATE')
        try {
          if (version() !== originalVersion) throw new Error('Todo database changed externally')
          db.exec('DELETE FROM todos')
          update.run(state.nextId)
          state.items.forEach((todo, index) => {
            insert.run(todo.id, todo.title, Number(todo.done), index)
          })
          db.exec('COMMIT')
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
