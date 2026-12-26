import { execFile } from 'node:child_process'
import { resolve } from 'node:path'
import { openDatabase } from './persistence'
import {
  MAX_ID,
  MAX_TODOS,
  parseLeanResponse,
  type Command,
  type Request,
  type TodoList,
} from '#/todo'

export function runTodoExecutable(exePath: string, request: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      exePath,
      {
        encoding: 'utf8',
        timeout: 5_000,
        maxBuffer: 2 * 1024 * 1024,
      },
      (error, stdout) => {
        if (error) reject(error)
        else resolve(stdout)
      },
    )
    child.stdin?.on('error', reject)
    child.stdin?.end(request)
  })
}

export function createTodoStore(
  run: (request: string) => Promise<string>,
  database?: ReturnType<typeof openDatabase>,
) {
  let state: TodoList = database?.initial ?? { items: [], nextId: 0 }
  let pending = Promise.resolve()

  return {
    getState: () => state,
    apply(command: Command): Promise<TodoList> {
      // Read state only after previous commands settle. A failure must not poison the queue.
      const job = pending.then(async () => {
        if (
          command.type === 'add' &&
          (state.items.length >= MAX_TODOS || state.nextId === MAX_ID)
        ) {
          throw new Error('The todo list cannot accept more items')
        }
        const request = JSON.stringify({ state, command } satisfies Request)
        const updated = parseLeanResponse(await run(request))
        database?.save(updated)
        state = updated
        return updated
      })
      pending = job.then(
        () => {},
        () => {},
      )
      return job
    },
  }
}

const exePath = resolve(process.cwd(), '../backend/.lake/build/bin/todo')
export const todoStore = createTodoStore(
  (request) => runTodoExecutable(exePath, request),
  openDatabase(process.env.TODO_DB_PATH ?? ':memory:', exePath),
)
