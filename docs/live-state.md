# Live state

The model reads code, pictures of pages and CI checks. These three tools let it see what the app actually holds while it runs, so it can answer "why is this button disabled?" or "why is checkout failing for people?" from real values instead of guessing from the code.

| Where | Tool | What it reads |
| --- | --- | --- |
| The running app in the model's browser | `browser` action `state` | Components, props, state, hooks and stores |
| The project's database | `database` | Tables, rows, query plans, and what a migration would change |
| Production | `production` | Sentry issues with stack traces, Vercel runtime logs |

None of them needs anything set up in Demesne. They use what the project and your computer already have.

## The app's components and stores

On this computer's own pages (a dev server on `localhost`), the browser's `state` action reads what React or Vue left on the page in a development build ([app-state.ts](../apps/desktop/electron/app-state.ts)):

- **Nothing passed:** the component tree, one line per component with its simple props, and the app's stores: a Redux store given to a `<Provider>`, TanStack Query's cached queries, Pinia's stores.
- **`ref`:** the component that drew a control from the outline: its props, its state and hooks (`useState`, `useReducer`, what it reads with `useSyncExternalStore` such as `useSelector` or `useQuery`, `useMemo`), the contexts it reads, its source file when the build records it, and the components it sits inside.
- **`component`:** the same, for a component by name (`CartItem`, or `CartItem#3` for the third).

Values are cut a few levels deep. Functions only give their names, and values under keys that look like secrets (`token`, `password`, `apiKey`) come back as `(hidden)`. A library's own plumbing (observers, subscriptions, contexts that only hand down functions) is left out. A production build or another framework says so, and the model falls back to `requests` and `response`. Nothing on the page changes.

## The project's database

`database` finds the databases a project points at: a `DATABASE_URL` (and similar keys) in `.env`, `.env.local` or `.env.development`, Prisma's `datasource`, Drizzle's `dbCredentials`, and SQLite files in the folder ([database.ts](../apps/daemon/src/database.ts)). It speaks SQLite and Postgres.

| Action | What it does |
| --- | --- |
| `list` | The databases found, where each one is, and where it was found. Passwords are never shown. |
| `schema` | Tables with columns, keys, indexes and row counts (`table` for one). |
| `query` | One read-only statement; up to 50 rows back (`limit` up to 200). |
| `explain` | How the database would run a query; `analyze` runs it and times each step. |
| `try` | Runs a migration where it is undone afterwards, and says which tables, columns and indexes it would add, drop or change, and how many rows it would touch. |

**It can't write.** SQLite is opened read-only with `query_only` on. On Postgres every read runs in a `READ ONLY` transaction with a 15-second limit that is always rolled back, and functions that would step outside it (`set_config`, `dblink`, the server's files) are refused. A `try` runs on a copy of a SQLite file, or inside a Postgres transaction that is rolled back; a change that would `COMMIT`, `BEGIN` or `VACUUM` is refused. Nothing is kept: to really change the database, the model runs the project's own migration command, which asks like any command.

**Asks.** Reading asks once per database in a chat. `try` asks every time, also in a routine or a thread, where other commands run by themselves. A chat on Auto asks for neither. Columns named like secrets (`password_hash`, `api_token`) come back hidden.

## Production errors

`production` reads where the app runs ([production.ts](../apps/daemon/src/production.ts)):

| Action | What it does |
| --- | --- |
| `errors` | What is failing now, most frequent first: Sentry's unresolved issues (events, people, first and last seen) and Vercel's error logs grouped by message. |
| `error` | One Sentry issue in full: the exception, the stack with the project's own frames marked and mapped to its files, the source line, the breadcrumbs that led there, and the release, browser and URL. |
| `logs` | Vercel runtime logs with a filter (`level:error`, a word, `requestPath:/api/cart`). |

`period` is `1h`, `24h` (the default), `7d` or `14d`.

**Sentry** uses an auth token you already have: `.env.sentry-build-plugin` (written by Sentry's setup wizard), the project's `.sentryclirc`, or `~/.sentryclirc` (`sentry-cli login`). The organization and project come from `sentry.properties`, `.sentryclirc`, the Sentry options in `next.config` or `vite.config`, or `SENTRY_ORG` and `SENTRY_PROJECT` in `.env`.

**Vercel** goes through the `vercel` CLI you are signed in to (`vercel login`), on the project it is linked to (`vercel link`, which writes `.vercel/project.json`). It needs CLI 64 or later, which can query past logs.

When something is missing, the tool says what to run, and the model tells you in one line. It never asks for a token in the chat. It only reads, and asks once per chat.

## Read more

- [React Developer Tools](https://react.dev/learn/react-developer-tools), the same view for people, and [React's fiber architecture](https://github.com/acdlite/react-fiber-architecture), where the values live
- [Built-in React hooks](https://react.dev/reference/react/hooks) and [Vue's component instance](https://vuejs.org/api/component-instance.html)
- [SQLite's query planner](https://www.sqlite.org/eqp.html) and [Postgres `EXPLAIN`](https://www.postgresql.org/docs/current/using-explain.html)
- [Transactional DDL in Postgres](https://wiki.postgresql.org/wiki/Transactional_DDL_in_PostgreSQL:_A_Competitive_Analysis), why a migration can be tried and undone
- [Bun's SQLite](https://bun.sh/docs/api/sqlite) and [SQL](https://bun.sh/docs/api/sql) clients
- [Sentry: agents need production context](https://blog.sentry.io/agents-need-production-context/), [Sentry's events API](https://docs.sentry.io/api/events/retrieve-an-issue-event/) and [breadcrumbs](https://docs.sentry.io/product/issues/issue-details/breadcrumbs/)
- [Vercel runtime logs](https://vercel.com/docs/logs/runtime) and [`vercel logs`](https://vercel.com/docs/cli/logs)
