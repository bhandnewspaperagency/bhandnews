# BhandNews — Newspaper Agency Management

This repository is split into **two independent applications**, each with its own `package.json`, `tsconfig.json`, `node_modules`, and `.env`:

```
bhandnews/
├── frontend/    # Next.js 15 UI (port 4028)
└── backend/     # Standalone Express + TypeScript + Drizzle + Neon PostgreSQL API (port 5000)
```

## Quick Start

### 1. Start the Backend (`backend/`)
```powershell
cd backend
npm install
npm run dev
```
Runs at http://localhost:5000 — check health at http://localhost:5000/api/health.

### 2. Start the Frontend (`frontend/`)
In a second terminal:
```powershell
cd frontend
npm install
npm run dev
```
Runs at http://localhost:4028 (reads `NEXT_PUBLIC_API_URL` from `frontend/.env`).

## Database Commands (run inside `backend/`)
- `npm run db:push` — push Drizzle schema to Neon PostgreSQL
- `npm run db:seed` — idempotently seed newspapers, hawkers, accounts, sample bills, and settings
- `npm run db:generate` — generate SQL migration files
- `npm run db:studio` — open Drizzle Studio

See [BACKEND_SETUP.md](./BACKEND_SETUP.md) for full environment variable details and the API reference.
