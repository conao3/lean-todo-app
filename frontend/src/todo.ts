export type Todo = { id: number; title: string; done: boolean }
export type TodoList = { items: Todo[]; nextId: number }
export type Command =
  | { type: 'add'; title: string }
  | { type: 'toggle'; id: number }
  | { type: 'remove'; id: number }
  | { type: 'clearCompleted' }

export const MAX_TITLE_LENGTH = 200
export const MAX_TODOS = 1_000
const titleSpace = /[\p{White_Space}\uFEFF]/u

// Match the Lean JSON decoder: Unicode White_Space plus the byte-order mark.
export function normalizeTitle(title: string): string {
  let start = 0
  let end = title.length
  while (start < end && titleSpace.test(title[start])) start++
  while (end > start && titleSpace.test(title[end - 1])) end--
  return title.slice(start, end)
}

export function isValidTitle(title: string): boolean {
  return title.length > 0
    && title.length <= MAX_TITLE_LENGTH * 2
    && Array.from(title).length <= MAX_TITLE_LENGTH
    && !/[\uD800-\uDFFF]/u.test(title)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function parseCommand(value: unknown): Command {
  if (isObject(value)) {
    switch (value.type) {
      case 'add': {
        if (typeof value.title !== 'string') break
        const title = normalizeTitle(value.title)
        if (!isValidTitle(title)) break
        return { type: 'add', title }
      }
      case 'toggle':
      case 'remove':
        if (isId(value.id)) return { type: value.type, id: value.id }
        break
      case 'clearCompleted':
        return { type: 'clearCompleted' }
    }
  }
  throw new Error('Invalid todo command')
}

export function parseLeanResponse(stdout: string): TodoList {
  const value: unknown = JSON.parse(stdout)
  if (!isObject(value) || value.ok !== true || !isObject(value.state)) {
    throw new Error('The todo executable did not return a successful response')
  }

  const { items, nextId } = value.state
  if (!Array.isArray(items) || items.length > MAX_TODOS || !isId(nextId)) {
    throw new Error('The todo executable returned an invalid list')
  }

  const ids = new Set<number>()
  const todos = items.map((item: unknown): Todo => {
    if (!isObject(item) || !isId(item.id) || item.id >= nextId || ids.has(item.id)
        || typeof item.title !== 'string' || !isValidTitle(item.title) || normalizeTitle(item.title) !== item.title
        || typeof item.done !== 'boolean') {
      throw new Error('The todo executable returned an invalid item')
    }
    ids.add(item.id)
    return { id: item.id, title: item.title, done: item.done }
  })
  return { items: todos, nextId }
}
