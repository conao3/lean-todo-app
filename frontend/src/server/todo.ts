import { createServerFn } from '@tanstack/react-start'
import { parseCommand } from '#/todo'

export const getTodos = createServerFn({ method: 'GET' }).handler(async () => {
  const { todoStore } = await import('./todo-store')
  return todoStore.getState()
})

export const applyCommand = createServerFn({ method: 'POST' })
  .validator(parseCommand)
  .handler(async ({ data }) => {
    const { todoStore } = await import('./todo-store')
    return todoStore.apply(data)
  })
