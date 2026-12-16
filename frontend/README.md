# lean-todo-frontend

The TanStack Start + React frontend of [lean-todo-app](../README.md). The home page adds, toggles and removes todos, filters them by completion, and can clear all completed items from any view.

## Run

Run the commands in the `nix develop` shell at the repository root. Build the Lean executable first, because the server runs it for every command.

```sh
cd backend
lake build
cd ../frontend
npm ci
npm run dev      # http://localhost:3000
```

`src/server/todo.ts` finds the executable at `../backend/.lake/build/bin/todo`, relative to the working directory, so start the server from `frontend/`.

One todo list lives in each server process; it is shared by visitors served by that process, and a restart empties it. Titles are trimmed at the edges and must contain 1 to 200 Unicode code points. The web app accepts up to 1,000 todos. Identical titles are allowed because IDs, not titles, identify items. A failed command does not change the in-memory state.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the Vite dev server on port 3000 |
| `npm run build` | Builds the client and the server into `dist/` |
| `npm run preview` | Serves the build in `dist/` |
| `npm test` | Runs the Vitest tests in `src/tests/` |
| `npm run test:cli` | Runs integration tests against the built Lean executable |

## Layout

| Path | Contents |
|---|---|
| `src/routes/__root.tsx` | The HTML document and the page title |
| `src/routes/index.tsx` | Route loading and server-function wiring |
| `src/components/TodoPage.tsx` | The todo screen, filters, and command feedback |
| `src/todo.ts` | Web command and CLI response validation |
| `src/server/todo.ts` | The server functions that read and update the list |
| `src/server/todo-store.ts` | The in-memory queue and Lean child process |
| `src/styles.css` | The Tailwind CSS entry point |
| `src/tests/` | The Vitest tests |
| `public/` | Static files: the icons, `manifest.json` and `robots.txt` |

`src/routeTree.gen.ts` is generated from `src/routes/` by the TanStack Router plugin.
