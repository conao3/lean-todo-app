import { useRef, useState } from 'react'
import { MAX_ID, MAX_TITLE_LENGTH, MAX_TODOS, isValidTitle, normalizeTitle, type Command, type TodoList } from '#/todo'

const filters = ['All', 'Active', 'Completed'] as const
type Filter = typeof filters[number]

export function TodoPage({ initialList, onCommand }: {
  initialList: TodoList
  onCommand: (command: Command) => Promise<TodoList>
}) {
  const [list, setList] = useState(initialList)
  const [title, setTitle] = useState('')
  const [filter, setFilter] = useState<Filter>('All')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const input = useRef<HTMLInputElement>(null)

  const addLimit = list.nextId === MAX_ID
    ? 'No more todo IDs are available.'
    : list.items.length >= MAX_TODOS
      ? 'Remove a todo before adding another.'
      : ''
  const completedCount = list.items.filter((todo) => todo.done).length
  const shown = list.items.filter((todo) => filter === 'All' || todo.done === (filter === 'Completed'))

  const run = async (command: Command) => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      setList(await onCommand(command))
      if (command.type === 'add') setTitle('')
    } catch {
      setError('Could not update your todos. Please try again.')
    } finally {
      inFlight.current = false
      setBusy(false)
      if (command.type === 'add') input.current?.focus()
    }
  }

  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-3xl font-bold">lean-todo</h1>
      <p className="mt-1 text-sm text-gray-600">State transitions verified in Lean</p>

      <form className="mt-6" onSubmit={(event) => {
        event.preventDefault()
        if (inFlight.current || !!addLimit) return
        const normalized = normalizeTitle(title)
        if (!isValidTitle(normalized)) {
          setError(`Enter a todo title between 1 and ${MAX_TITLE_LENGTH} characters.`)
          input.current?.focus()
          return
        }
        void run({ type: 'add', title: normalized })
      }}>
        <label className="block text-sm font-medium" htmlFor="todo-title">New todo</label>
        <div className="mt-1 flex flex-wrap gap-2">
          <input
            ref={input}
            id="todo-title"
            className="min-w-0 flex-1 rounded border px-3 py-2"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            readOnly={busy || !!addLimit}
          />
          <button className="rounded bg-black px-4 py-2 text-white disabled:opacity-50" type="submit" disabled={busy || !!addLimit}>
            Add
          </button>
        </div>
      </form>
      {addLimit && <p className="mt-2 text-sm text-gray-600">{addLimit}</p>}
      {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}

      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <fieldset>
          <legend className="text-sm font-medium">Show todos</legend>
          <div className="flex flex-wrap gap-3 text-sm">
            {filters.map((option) => (
              <label key={option} className="flex items-center gap-1">
                <input type="radio" name="todo-filter" checked={filter === option} onChange={() => setFilter(option)} />
                {option}
              </label>
            ))}
          </div>
        </fieldset>
        <button
          type="button"
          className="text-sm text-red-700 disabled:text-gray-500"
          disabled={busy || completedCount === 0}
          onClick={() => void run({ type: 'clearCompleted' })}
        >
          Clear completed ({completedCount})
        </button>
      </div>
      <p className="mt-3 text-sm text-gray-600" role="status">
        {list.items.length - completedCount} active, {completedCount} completed
      </p>

      {shown.length === 0
        ? <p className="mt-3 text-gray-600">{filter === 'All' ? 'No todos yet.' : `No ${filter.toLowerCase()} todos.`}</p>
        : <ul className="mt-3 space-y-2">
          {shown.map((todo) => (
            <li key={todo.id} className="flex items-center gap-3 rounded border px-3 py-2">
              <label className="flex min-w-0 flex-1 items-center gap-3">
                <input
                  type="checkbox"
                  checked={todo.done}
                  disabled={busy}
                  onChange={() => void run({ type: 'toggle', id: todo.id })}
                />
                <span className={todo.done ? 'break-all text-gray-600 line-through' : 'break-all'}>{todo.title}</span>
              </label>
              <button
                type="button"
                className="text-sm text-red-700 disabled:text-gray-500"
                aria-label={`Remove ${todo.title}`}
                disabled={busy}
                onClick={() => void run({ type: 'remove', id: todo.id })}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>}
    </main>
  )
}
