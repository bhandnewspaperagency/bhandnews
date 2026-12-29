# BhandNews Backend Setup (`backend/`)

Standalone **Express + TypeScript + Drizzle ORM + Neon PostgreSQL** API server with bcrypt password hashing and HttpOnly database-backed sessions.

## Environment Files
- **Backend:** `backend/.env` (template: `backend/.env.example`)
  - `PORT=5000`
  - `NODE_ENV=development`
  - `FRONTEND_URL="http://localhost:4028"` (allowed CORS origin with credentials)
  - `DATABASE_URL="postgresql://..."` (Neon PostgreSQL connection string)
  - Optional: `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`
- **Frontend:** `frontend/.env` (template: `frontend/.env.example`)
  - `NEXT_PUBLIC_API_URL="http://localhost:5000"`

## Commands (run inside `backend/`)
```powershell
npm install          # install backend dependencies
npm run dev          # start dev server with watch mode on :5000
npm run type-check   # verify TypeScript types
npm run build        # compile to dist/
npm run start        # run compiled production server
npm run db:push      # push schema to Neon PostgreSQL
npm run db:seed      # idempotently seed initial data
npm run db:studio    # open Drizzle Studio
```

## API Endpoints (Base URL: `http://localhost:5000`)

| Method | Route | Access | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | Check Neon connectivity |
| `POST` | `/api/auth/login` | Public | Admin (`role: 'admin'`) or Hawker (`role: 'hawker'`) sign-in |
| `POST` | `/api/auth/logout` | Public | Revoke session & clear HttpOnly cookie |
| `GET` | `/api/auth/me` | Auth | Current user & linked hawker |
| `GET/POST/DELETE` | `/api/hawkers` | Admin | List, create, bulk-delete hawkers |
| `GET/PATCH/DELETE` | `/api/hawkers/:id` | Admin (Hawker: own `GET`) | Read, update, delete hawker |
| `GET/POST/PUT` | `/api/newspapers` | Auth (`GET`), Admin (writes) | List, add, bulk-sync newspaper rates |
| `PATCH/DELETE` | `/api/newspapers/:id` | Admin | Update or delete newspaper |
| `GET/POST` | `/api/billing` | Auth (`GET`, scoped), Admin (`POST`) | List bills or save bill atomically |
| `GET/PATCH/DELETE` | `/api/billing/:id` | Auth (`GET`, scoped), Admin (writes) | Read, update status, delete bill |
| `GET` | `/api/monthly-tracker` | Auth (scoped) | Live SQL monthly aggregation |
| `GET` | `/api/reports/summary` | Admin | Live KPIs & chart series |
| `GET/PUT` | `/api/settings` | Admin | Read/save agency settings |
| `GET` | `/api/admin/export` | Admin | Download JSON database backup |
