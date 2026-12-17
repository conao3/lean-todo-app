import { expect, test } from 'vitest'
import { Route } from '#/routes/__root'

test('the page title is lean-todo', async () => {
  const head = await Route.options.head?.({} as never)
  expect(head?.meta).toContainEqual({ title: 'lean-todo' })
})

test('the root document links to the web app manifest', async () => {
  const head = await Route.options.head?.({} as never)
  expect(head?.links).toContainEqual({ rel: 'manifest', href: '/manifest.json' })
})
