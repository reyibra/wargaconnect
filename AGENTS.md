# AGENTS.md — WargaConnect

## Stack

TanStack Start (React 19) + Vite 7, deploying to **Cloudflare Workers** (not Next.js, not Node).
Backend DB: **Supabase** (Postgres + RLS). UI: shadcn/ui New York style + Tailwind CSS v4 + Lucide icons.
State: Zustand. Forms: React Hook Form + Zod.

## Commands

```
npm run dev        # vite dev (server on 0.0.0.0)
npm run build      # production build → .output/
npm test           # vitest run          (env=node, matches src/**/*.test.ts)
npm run lint       # eslint (with prettier as rule)
npm run format     # prettier --write .
```

Run a single test file: `npx vitest run src/lib/bills.test.ts`
Type-check (no dedicated script): `npx tsc --noEmit`

## Architecture

- **File-based routing**: `src/routes/` — TanStack Router auto-generates `src/routeTree.gen.ts`. Do not edit the generated file.
- **Server entry**: `src/server.ts` is a Cloudflare Workers `fetch` handler. It wraps TanStack Start's server entry and normalizes h3's silent 500 swallowing.
- **Supabase client**: `src/integrations/supabase/`. Server-side code that needs `SUPABASE_SERVICE_ROLE_KEY` must stay in `*.server.ts` files (never importable from a route component).
- **Path alias**: `@/*` → `./src/*`.

## Gotchas

- **No `server-only` package** — ESLint blocks it. Mark server modules as `*.server.ts` or use `@tanstack/react-start/server-only`.
- **Vite config changes under Vitest**: the TanStack Start plugin is disabled (see `vite.config.ts:10`), so route files can be imported directly in tests. Do not "fix" this.
- **Env vars duplicate** across `SUPABASE_*` and `VITE_SUPABASE_*`. The `VITE_*` prefix is what browser/SSR client code sees; server-only secrets use the bare prefix. See `.env.example`.
- **Supabase migrations** live in `supabase/migrations/` — apply via `supabase db push` or Supabase CLI, not via direct SQL.
- **`pnpm`/`yarn` are not configured** — use `npm` (lockfile is `package-lock.json`).
- **Prettier config**: printWidth 100, double quotes, trailing commas, semicolons.

## Ignore in searches

`dist/`, `.output/`, `.vinxi/`, `.tanstack/`, `.wrangler/`, `node_modules/`, `venv/`,
`ponytail-main/`, `baoyu-design-main/` — all excluded from lint and should be skipped during exploration.
