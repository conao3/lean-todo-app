import { expect, test, vi } from 'vitest'
import { createTodoStore } from '#/server/todo-store'
import { parseCommand, parseLeanResponse, type TodoList } from '#/todo'

const empty: TodoList = { items: [], nextId: 0 }
const success = (state: TodoList) => JSON.stringify({ ok: true, state })

test('validates commands, normalizes Unicode edges, and counts code points', () => {
  expect(parseCommand({ type: 'add', title: '\uFEFF\u0085  Read \t books　' }))
    .toEqual({ type: 'add', title: 'Read \t books' })
  const title = '📚'.repeat(200)
  expect(parseCommand({ type: 'add', title })).toEqual({ type: 'add', title })
  expect(parseCommand({ type: 'toggle', id: 0 })).toEqual({ type: 'toggle', id: 0 })
  expect(parseCommand({ type: 'clearCompleted' })).toEqual({ type: 'clearCompleted' })

  for (const bad of [
    null, [], {}, { type: 'other' }, { type: 'add', title: 1 },
    { type: 'add', title: ' \u0085　\uFEFF ' }, { type: 'add', title: title + 'a' },
    { type: 'toggle', id: '0' }, { type: 'toggle', id: -1 },
    { type: 'remove', id: 0.5 }, { type: 'remove', id: Number.MAX_SAFE_INTEGER + 1 },
  ]) {
    expect(() => parseCommand(bad)).toThrow('Invalid todo command')
  }
})

test('rejects malformed or unverified child output', () => {
  const item = { id: 0, title: 'Read', done: false }
  for (const bad of [
    'not JSON', 'null', JSON.stringify({ ok: false, error: 'bad request' }),
    JSON.stringify({ ok: 'true', state: empty }),
    success({ items: [item], nextId: 0 }),
    success({ items: [item, item], nextId: 1 }),
    success({ items: [], nextId: Number.MAX_SAFE_INTEGER + 1 }),
  ]) {
    expect(() => parseLeanResponse(bad)).toThrow()
  }
  expect(parseLeanResponse(success(empty))).toEqual(empty)
})

test('serializes concurrent writes against the latest committed state', async () => {
  let resolveFirst!: (stdout: string) => void
  const firstState = { items: [{ id: 0, title: 'One', done: false }], nextId: 1 }
  const secondState = { items: [{ id: 1, title: 'Two', done: false }, ...firstState.items], nextId: 2 }
  const run = vi.fn<(request: string) => Promise<string>>()
    .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve }))
    .mockResolvedValueOnce(success(secondState))
  const store = createTodoStore(run)
  const first = store.apply({ type: 'add', title: 'One' })
  const second = store.apply({ type: 'add', title: 'Two' })
  await Promise.resolve()
  expect(run).toHaveBeenCalledTimes(1)
  expect(store.getState()).toEqual(empty)
  resolveFirst(success(firstState))
  await expect(first).resolves.toEqual(firstState)
  await expect(second).resolves.toEqual(secondState)
  expect(JSON.parse(run.mock.calls[1][0])).toEqual({
    state: firstState,
    command: { type: 'add', title: 'Two' },
  })
  expect(store.getState()).toEqual(secondState)
})

test('keeps the previous state and processes later writes after child failures', async () => {
  const next = { items: [{ id: 0, title: 'Saved', done: false }], nextId: 1 }
  const run = vi.fn<(request: string) => Promise<string>>()
    .mockResolvedValueOnce(success(next))
    .mockResolvedValueOnce('unfinished JSON')
    .mockRejectedValueOnce(new Error('child exited'))
    .mockResolvedValueOnce(success(next))
  const store = createTodoStore(run)
  await store.apply({ type: 'add', title: 'Saved' })
  const malformed = store.apply({ type: 'add', title: 'Bad output' })
  const failed = store.apply({ type: 'add', title: 'Failed process' })
  const nextJob = store.apply({ type: 'clearCompleted' })
  await expect(malformed).rejects.toThrow()
  await expect(failed).rejects.toThrow('child exited')
  await expect(nextJob).resolves.toEqual(next)
  expect(JSON.parse(run.mock.calls[3][0]).state).toEqual(next)
  expect(store.getState()).toEqual(next)
})
