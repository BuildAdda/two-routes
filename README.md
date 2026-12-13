# TwoRoutes

Shop-and-ship platform: customers get a personal Indian address, shop from Indian stores, and TwoRoutes receives, consolidates and ships their parcels worldwide.

Monorepo (npm workspaces + Turborepo):

| Path | What |
|------|------|
| `apps/web` | Next.js 15 — public website + customer panel |
| `apps/admin` | Next.js 15 — admin panel (19 modules, role-based) |
| `apps/api` | Express + MongoDB + Socket.io — REST API, payments, chat, webhooks |
| `apps/worker` | BullMQ — email, WhatsApp, live FX rate, data retention |
| `packages/shared` | Price engine, Zod schemas, constants |
| `packages/db` | Mongoose models, settings, archive/restore |
| `packages/ui` | Tailwind preset + UI components |

## Quick start

```bash
cp .env.example .env          # set JWT_SECRET (32+ chars)
npm install
npm run docker:deps           # MongoDB + Redis
npm run seed -- --demo
npm run dev                   # web :3000 · admin :3001 · api :4000
```

Full documentation is in the separate **setup-guide** folder next to this repository (`../setup-guide/README.md`): prerequisites, environment variables, Docker, third-party services, deployment, architecture, API reference, coding standards and the go-live checklist.

## Scripts

`npm run dev` · `build` · `lint` · `typecheck` · `test` · `format` · `seed` · `docker:deps` · `docker:up` · `docker:down`
