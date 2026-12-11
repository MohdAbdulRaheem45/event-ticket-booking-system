# StagePass — Test Suite & Coverage Report

> Verified locally against real file-backed SQLite databases (`better-sqlite3` temp disk files — never `:memory:`), Vitest + Supertest HTTP integration tests, Vitest + React Testing Library component suites, and headless Chrome end-to-end verification.

## Executive Summary

| Layer | Runner | Test Files | Tests Passed | Status |
|---|---|---:|---:|---|
| **Backend API (Unit + Integration + Spine)** | Vitest + Supertest | 15 | **79 / 79** | PASS |
| **Frontend SPA (Unit + Component + Routing)** | Vitest + React Testing Library | 6 | **22 / 22** | PASS |
| **Live Full-Stack E2E (Headless Chrome)** | Playwright Core + Chrome | 7 Flows | **7 / 7** (0 console/network errors) | PASS |
| **TypeScript Typecheck & Builds** | `tsc --noEmit`, `tsc`, `vite build` | Backend + Frontend | **0 Errors** | PASS |

---

## Backend Test Suites (`79 / 79` Passing)

| Suite | Type | Tests | Coverage Focus |
|---|---|---:|---|
| `tests/unit/config-and-errors.test.ts` | Unit | 5 | Env defaults, production `JWT_SECRET` guard, blank invite code normalization, `AppError` |
| `tests/unit/user.repository.test.ts` | Unit | 7 | Non-`:memory:` guard, WAL/FK pragmas, case-insensitive email lookup, 409 duplicate, disk reopen |
| `tests/unit/auth.service.test.ts` | Unit | 10 | Validation, bcrypt hashing, privilege-escalation guard, admin invite code, JWT claims & expiry |
| `tests/unit/auth.middleware.test.ts` | Unit | 10 | `authenticate`, `requireAdmin` RBAC (`401`/`403`), `errorMiddleware` (`AppError`, JSON `400`, safe `500`) |
| `tests/unit/event.repository.test.ts` | Unit | 7 | Event CRUD, case-insensitive unique `eventCode`, `LIKE` wildcard escaping, deterministic ordering, atomic `addSeats` |
| `tests/unit/event.service.test.ts` | Unit | 9 | Calendar-safe UTC ISO normalization (`2026-02-31` rejected, `+05:30` normalized), range validation, injectable clock |
| `tests/unit/booking.repository.test.ts` | Unit | 5 | Transactional booking, booking-time price snapshot, exact last-seat booking, strict cancel precedence (`404 → 403 → 400`) |
| `tests/unit/booking.service.test.ts` | Unit | 4 | Safe whole-integer ticket validation, seat immutability on failure, pre/post-start clock checks |
| `tests/unit/seed.test.ts` | Unit | 2 | Demo admin/user bcrypt verification, diverse event states, strict idempotency on repeat runs |
| `tests/integration/auth.integration.test.ts` | Integration | 7 | `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, malformed JSON & 404 |
| `tests/integration/events.integration.test.ts` | Integration | 6 | Full `/api/events` CRUD, `/api/events/search`, `POST /api/events/:id/add-seats`, `401`/`403`/`409` guards |
| `tests/integration/bookings.integration.test.ts` | Integration | 4 | `POST /api/events/:id/book`, `GET /api/bookings/me`, `POST /api/bookings/:id/cancel`, owner-only & post-start checks |
| `tests/integration/slice01-spine.test.ts` | Spine E2E | 1 | Register → close DB → reopen same disk SQLite file → login → `/api/auth/me` |
| `tests/integration/slice02-spine.test.ts` | Spine E2E | 1 | Admin create/update/add-seats → restart → User search → Admin delete |
| `tests/integration/slice03-spine.test.ts` | Spine E2E | 1 | Seed → login → book 2 tickets → restart → `/api/bookings/me` → cancel restoring seats → double-cancel `400` |

### Backend Code Coverage (`vitest run --coverage`, V8)

```text
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |   96.44 |     89.9 |   98.07 |   96.44 |
 src               |     100 |      100 |     100 |     100 |
  app.ts           |     100 |      100 |     100 |     100 |
 src/config        |   97.43 |    86.95 |     100 |   97.43 |
  env.ts           |   97.43 |    86.95 |     100 |   97.43 | 26
 src/controllers   |   91.83 |    79.48 |     100 |   91.83 |
  auth.controller  |   90.24 |    69.23 |     100 |   90.24 | 40-41,45-46
  booking.ctrl     |   81.81 |    66.66 |     100 |   81.81 | ...31,35-36,42-43
  event.controller |     100 |      100 |     100 |     100 |
 src/db            |   99.02 |    89.47 |     100 |   99.02 |
  database.ts      |     100 |      100 |     100 |     100 |
  migrations.ts    |     100 |      100 |     100 |     100 |
  seed.ts          |     100 |      100 |     100 |     100 |
  sqlite-errors.ts |   71.42 |    33.33 |     100 |   71.42 | 3-4
 src/errors        |     100 |      100 |     100 |     100 |
  AppError.ts      |     100 |      100 |     100 |     100 |
 src/middleware    |     100 |      100 |     100 |     100 |
  auth.middleware  |     100 |      100 |     100 |     100 |
  error.middleware |     100 |      100 |     100 |     100 |
 src/repositories  |   97.56 |    89.24 |     100 |   97.56 |
  booking.repo     |   97.22 |    92.85 |     100 |   97.22 | 105-106,210-211
  event.repo       |   98.05 |    86.53 |     100 |   98.05 | 98-99,256-257
  user.repo        |   96.72 |     92.3 |     100 |   96.72 | 59-60
 src/routes        |     100 |      100 |     100 |     100 |
  auth.routes.ts   |     100 |      100 |     100 |     100 |
  booking.routes   |     100 |      100 |     100 |     100 |
  event.routes.ts  |     100 |      100 |     100 |     100 |
 src/services      |   97.75 |    96.29 |   91.66 |   97.75 |
  auth.service.ts  |      96 |    93.93 |     100 |      96 | 94-95,106-107
  booking.service  |     100 |      100 |   83.33 |     100 |
  event.service.ts |     100 |      100 |   88.88 |     100 |
 src/utils         |   91.97 |    88.74 |     100 |   91.97 |
  auth.validators  |     100 |      100 |     100 |     100 |
  booking.valid.   |     100 |      100 |     100 |     100 |
  common.valid.    |    87.5 |    83.33 |     100 |    87.5 | 8-9
  event.validators |   90.52 |     87.2 |     100 |   90.52 | ...90-191,197-198
-------------------|---------|----------|---------|---------|-------------------
```

---

## Frontend Test Suites (`22 / 22` Passing)

| Suite | Tests | Verified Behaviors |
|---|---:|---|
| `tests/unit/api-and-format.test.ts` | 5 | `apiRequest`, all 12 API wrappers (`authApi`, `eventsApi`, `bookingsApi`), blank `adminInviteCode` stripping, currency & date helpers |
| `tests/components/auth.test.tsx` | 5 | Demo quick-fill login, inline error alerts, registration, `401`/`404` stale token clearing, `ProtectedRoute`/`AdminRoute` loading & RBAC |
| `tests/components/events-page.test.tsx` | 4 | Event loading, disabled Book button on sold-out & past events, separate name/venue/category filters, `BookingModal` stepper + live seat decrement, role-gated `Navbar` |
| `tests/components/my-bookings.test.tsx` | 3 | Locked-in booking totals, Cancel shown strictly on upcoming confirmed bookings, two-step Cancel confirmation, `All`/`Confirmed`/`Cancelled` filter tabs |
| `tests/components/admin-dashboard.test.tsx` | 2 | Create event + inline `409 DUPLICATE_EVENT_CODE` error handling, edit event, `+ Seats` modal, delete confirmation |
| `tests/components/app-routing.test.tsx` | 3 | Unauthenticated redirect without `Navbar`, standard user `/admin` redirect to `/`, admin access to `/admin` |

---

## Reproducing Locally

```bash
# Backend
cd backend
npm install
npm run test:coverage
npm run typecheck
npm run build

# Frontend
cd ../frontend
npm install
npm test
npm run typecheck
npm run build
```
