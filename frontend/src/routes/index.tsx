import { createFileRoute } from '@tanstack/react-router'
import { TodoPage } from '#/components/TodoPage'
import { applyCommand, getTodos } from '#/server/todo'

export const Route = createFileRoute('/')({
  component: Home,
  loader: () => getTodos(),
})

function Home() {
  return (
    <TodoPage
      initialList={Route.useLoaderData()}
      onCommand={(command) => applyCommand({ data: command })}
    />
  )
}
