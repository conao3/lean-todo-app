// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { TodoPage } from '#/components/TodoPage'
import { MAX_ID, type Command, type TodoList } from '#/todo'

afterEach(cleanup)

test('filters with labelled radios and clears completed items from any view', async () => {
  const active = { id: 1, title: 'Read', done: false }
  const completed = { id: 0, title: 'Write', done: true }
  const run = vi.fn<(command: Command) => Promise<TodoList>>()
    .mockResolvedValue({ items: [active], nextId: 2 })
  render(<TodoPage initialList={{ items: [active, completed], nextId: 2 }} onCommand={run} />)

  expect(screen.getByRole('group', { name: 'Show todos' })).toBeTruthy()
  expect((screen.getByRole('radio', { name: 'All' }) as HTMLInputElement).checked).toBe(true)
  expect(screen.getByRole('checkbox', { name: 'Read' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Remove Write' })).toBeTruthy()

  fireEvent.click(screen.getByRole('radio', { name: 'Active' }))
  expect(screen.queryByRole('checkbox', { name: 'Write' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Clear completed (1)' }))
  expect(run).toHaveBeenCalledExactlyOnceWith({ type: 'clearCompleted' })
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('1 active, 0 completed'))

  fireEvent.click(screen.getByRole('radio', { name: 'Completed' }))
  expect(screen.getByText('No completed todos.')).toBeTruthy()
  expect((screen.getByRole('button', { name: 'Clear completed (0)' }) as HTMLButtonElement).disabled).toBe(true)
})

test('keeps the draft after a failure and clears it only after a successful retry', async () => {
  const run = vi.fn<(command: Command) => Promise<TodoList>>()
    .mockRejectedValueOnce(new Error('unavailable'))
    .mockResolvedValueOnce({ items: [{ id: 0, title: 'Read', done: false }], nextId: 1 })
  render(<TodoPage initialList={{ items: [], nextId: 0 }} onCommand={run} />)
  const input = screen.getByRole('textbox', { name: 'New todo' }) as HTMLInputElement
  const add = screen.getByRole('button', { name: 'Add' })

  fireEvent.change(input, { target: { value: '　' } })
  fireEvent.click(add)
  expect(screen.getByRole('alert').textContent).toContain('between 1 and 200 characters')
  expect(run).not.toHaveBeenCalled()

  fireEvent.change(input, { target: { value: '　Read　' } })
  fireEvent.click(add)
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Could not update'))
  expect(input.value).toBe('　Read　')
  expect(run).toHaveBeenLastCalledWith({ type: 'add', title: 'Read' })

  fireEvent.click(add)
  await screen.findByRole('checkbox', { name: 'Read' })
  expect(input.value).toBe('')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('exhausted IDs block submission even after removing the last todo', async () => {
  const list = { items: [{ id: 0, title: 'Read', done: false }], nextId: MAX_ID }
  const run = vi.fn().mockResolvedValue({ items: [], nextId: MAX_ID })
  render(<TodoPage initialList={list} onCommand={run} />)
  const input = screen.getByRole('textbox') as HTMLInputElement
  expect(input.readOnly).toBe(true)
  fireEvent.change(input, { target: { value: 'Write' } })
  fireEvent.submit(input.form!)
  expect(run).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Remove Read' }))
  await waitFor(() => expect(screen.queryByRole('checkbox')).toBeNull())
  expect(run).toHaveBeenCalledExactlyOnceWith({ type: 'remove', id: 0 })
  expect(screen.getByText('No more todo IDs are available.')).toBeTruthy()
  expect((screen.getByRole('button', { name: 'Add' }) as HTMLButtonElement).disabled).toBe(true)
})
