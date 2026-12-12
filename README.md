# StagePass — Event Ticket Booking System

A full-stack **Event Ticket Booking System** built with **Test-Driven Development (Red-Green-Refactor)**, clean layered SOLID architecture, persistent file-backed SQLite storage, and a responsive React + Tailwind CSS Single-Page Application.

[![StagePass CI](https://github.com/MohdAbdulRaheem45/event-ticket-booking-system/actions/workflows/ci.yml/badge.svg)](https://github.com/MohdAbdulRaheem45/event-ticket-booking-system/actions/workflows/ci.yml)

---

## Overview & Key Features

### User Experience
- **JWT Authentication & RBAC:** Secure user registration and login (`bcryptjs` password hashing + signed JWT tokens) with `user` and `admin` roles, plus one-click Demo User & Demo Admin quick-fill on the login screen.
- **Live Event Discovery Dashboard:** Displays upcoming events with category accents, event codes, live seat availability meters (`Available`, `Selling Fast`, `Sold Out`, `Event Started`), and smart **Book Tickets** buttons automatically disabled for sold-out or already-started events.
- **Multi-Criteria Search & Filtering:** Search independently by **event name**, **venue**, **category** (preset pills + custom category), **date range**, **price range**, and an optional **Show Past Events** toggle.
- **Atomic Ticket Booking:** Interactive booking modal with whole-number ticket stepper and live total calculation (`tickets × ticketPrice`). Seat decrements and booking creation execute inside an atomic SQLite transaction to prevent overselling, and historical booking totals stay locked to the booking-time price even if an admin edits ticket pricing later.
- **Digital Ticket-Stub "My Bookings":** Lists the logged-in user's bookings with status tabs (`All`, `Confirmed`, `Cancelled`), locked-in totals, and two-step self-service **Cancel Booking** available strictly to the booking owner before event start (returning seats atomically and blocking double cancellation).

### Admin Management Console
- Protected behind `authenticate` + `requireAdmin` middleware (both backend RBAC and frontend route guard).
- Live inventory metrics (Total Events, Upcoming, Total Seats Open, Sold Out).
- Full **Create**, **Edit** (with inline `409 DUPLICATE_EVENT_CODE` feedback), **+ Add Seats**, and **Delete** workflows.

---

## Tech Stack & Architecture

| Layer | Technology | Rationale |
|---|---|---|
| **Backend API** | Node.js 22, TypeScript, Express | Clean layered architecture (`routes → controllers → services → repositories → db`) following SOLID principles |
| **Database** | SQLite (`better-sqlite3`, WAL mode, `PRAGMA foreign_keys = ON`) | Zero-setup persistent disk database (explicitly rejects `:memory:`) with native synchronous transactions for atomic booking/cancellation |
| **Auth & Security** | `bcryptjs`, `jsonwebtoken`, `cors` | Salted password hashing, stateless JWT Bearer auth, invite-code-gated admin signup |
| **Frontend SPA** | React 18, TypeScript, Vite, Tailwind CSS 3.4, React Router 6, Lucide | Lightweight, responsive editorial UI with zero heavy component framework bloat |
| **Testing & CI** | Vitest, Supertest, React Testing Library, GitHub Actions | Fast unit, HTTP integration, disk-restart persistence spine, and component behavior tests |

### Repository Layout

```text
event-ticket-booking-system/
├── backend/
│   ├── src/
│   │   ├── app.ts                  # Express app factory (testable without binding a port)
│   │   ├── server.ts               # Runtime entrypoint with graceful SQLite shutdown
│   │   ├── config/env.ts           # Typed environment loader & production secret guard
│   │   ├── db/                     # File-backed SQLite connection, migrations, idempotent seed
│   │   ├── errors/AppError.ts      # Structured domain errors ({ error, code })
│   │   ├── middleware/             # JWT authenticate, requireAdmin RBAC, centralized error handler
│   │   ├── repositories/           # Parameterized SQLite queries & atomic transactions
│   │   ├── services/               # Pure domain rules with injectable clock for deterministic tests
│   │   ├── controllers/            # Thin HTTP request/response adapters
│   │   ├── routes/                 # /api/auth, /api/events, /api/bookings routers
│   │   └── utils/                  # Calendar-safe UTC ISO date, search, auth & ticket validators
│   └── tests/                      # 15 suites (79 tests) against real temporary disk SQLite files
├── frontend/
│   ├── src/
│   │   ├── api/                    # Typed fetch client + auth/events/bookings API modules
│   │   ├── context/                # AuthContext (JWT hydration + 401/404 cleanup), ToastContext
│   │   ├── components/             # Navbar, SearchFilterBar, EventCard, BookingModal, BookingTicketCard, Admin modals
│   │   ├── pages/                  # LoginPage, RegisterPage, EventsPage, MyBookingsPage, AdminDashboardPage
│   │   └── utils/format.ts         # Currency, date/time, relative countdown, datetime-local helpers
│   └── tests/                      # 6 suites (22 Vitest + React Testing Library tests)
├── .github/workflows/ci.yml        # Automated Node 22 CI for backend + frontend
├── docs/
│   ├── screenshots/                # Verified live application screenshots
│   └── TEST_REPORT.md              # Full test suite & V8 coverage report
├── prompts/                        # AI execution transcript
└── README.md
```

### Notable Engineering Decisions
- **Atomic Transactions (`db.transaction`):** Both `POST /api/events/:id/book` (conditional `seats_available >= ?`) and `POST /api/bookings/:id/cancel` (conditional `status = 'confirmed'`) run inside single SQLite transactions so concurrent requests can never oversell seats or double-refund cancelled tickets.
- **Cancel Error Precedence:** `cancelBookingAtomic` evaluates `404 BOOKING_NOT_FOUND → 403 FORBIDDEN (ownership) → 400 ALREADY_CANCELLED → 400 EVENT_ALREADY_STARTED` so non-owners (including admins) cannot probe another user's booking state.
- **Calendar-Safe UTC ISO-8601 Normalization:** Rejects impossible calendar dates (e.g., `2026-02-31`), normalizes timezone offsets (`+05:30` → `Z`), and stores UTC timestamps so SQLite chronological sorting and date-range filtering are timezone-independent.
- **SQLite `LIKE` Wildcard Escaping:** Escapes `\`, `%`, and `_` via `ESCAPE '\'` so literal searches like `100%` or `Stage_1` behave accurately.

---

## REST API Reference

| Method & Endpoint | Auth | Description |
|---|---|---|
| `GET /api/health` | Public | Health check (`200 { status: "ok" }`) |
| `POST /api/auth/register` | Public | Register a new user (`{ name, email, password, adminInviteCode? }`) |
| `POST /api/auth/login` | Public | Authenticate user and receive `{ token, user }` |
| `GET /api/auth/me` | Bearer JWT | Return current authenticated user profile |
| `GET /api/events` | Bearer JWT | List upcoming events (`?includePast=true` optional) |
| `GET /api/events/search` | Bearer JWT | Filter by `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`, `includePast` |
| `POST /api/events` | Admin JWT | Create a new event (enforces unique `eventCode`) |
| `PUT /api/events/:id` | Admin JWT | Update an event's details (rejects colliding `eventCode`) |
| `DELETE /api/events/:id` | Admin JWT | Delete an event |
| `POST /api/events/:id/add-seats` | Admin JWT | Atomically add seats (`{ seats: number }`, whole integer `>= 1`) |
| `POST /api/events/:id/book` | Bearer JWT | Atomically book tickets (`{ tickets: number }`, whole integer `>= 1`, future events only) |
| `GET /api/bookings/me` | Bearer JWT | List logged-in user's bookings with event summaries |
| `POST /api/bookings/:id/cancel` | Owner JWT | Cancel own upcoming booking, returning seats to the event |

All errors follow a consistent contract: `{ "error": "<clear message>", "code": "<MACHINE_CODE>" }`.

---

## Local Setup & Running the Project

### Prerequisites
- **Node.js** `v20+` (developed and tested on `v22.17.1`)
- **npm** `v10+`

### 1. Clone & Start the Backend API

```bash
git clone https://github.com/MohdAbdulRaheem45/event-ticket-booking-system.git
cd event-ticket-booking-system/backend

# Install dependencies
npm install

# Optional: customize environment variables
cp .env.example .env

# Seed realistic demo accounts, upcoming/selling-fast/sold-out/past events, and sample bookings
npm run seed

# Start the API server (http://localhost:4000)
npm run dev
```

### 2. Start the Frontend SPA (in a second terminal)

```bash
cd event-ticket-booking-system/frontend

# Install dependencies
npm install

# Optional: configure custom API URL (defaults to http://localhost:4000/api)
cp .env.example .env

# Start Vite dev server (http://localhost:5173)
npm run dev
```

### 3. Demo Accounts (Seeded via `npm run seed`)

| Role | Email | Password |
|---|---|---|
| **Standard User** | `user@stagepass.dev` | `User@123` |
| **Admin** | `admin@stagepass.dev` | `Admin@123` |

*(You can also click **Fill Demo User** or **Fill Demo Admin** on the `/login` page, or register a brand-new account at `/register`.)*

### 4. Running Tests & Production Builds

```bash
# Backend tests, V8 coverage, typecheck & build
cd backend
npm run test:coverage
npm run typecheck
npm run build

# Frontend tests, typecheck & build
cd ../frontend
npm test
npm run typecheck
npm run build
```

---

## Screenshots

### 1. Sign In (with Demo Quick-Fill)
![Login Page](docs/screenshots/01-login.png)

### 2. Upcoming Events Discovery Dashboard & Multi-Facet Search
![Events Dashboard](docs/screenshots/02-events-dashboard.png)

### 3. Interactive Ticket Booking Modal
![Booking Modal](docs/screenshots/03-booking-modal.png)

### 4. My Bookings — Digital Ticket Stubs & Self-Service Cancel
![My Bookings](docs/screenshots/04-my-bookings.png)

### 5. Admin Management Console
![Admin Console](docs/screenshots/05-admin-console.png)

---

## Test Report

Full breakdown available in [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

| Test Suite | Passed | Coverage / Notes |
|---|---|---|
| **Backend Unit + Integration + Disk-Restart Spines** | **79 / 79** (15 files) | **96.44%** Statements/Lines, **98.07%** Functions, **89.90%** Branches (V8) |
| **Frontend Unit + React Testing Library** | **22 / 22** (6 files) | All 12 API wrappers, Auth/RBAC guards, Events/Search/Booking, My Bookings Cancel, Admin CRUD & `409` errors |
| **Live Full-Stack Headless Chrome E2E** | **7 / 7 Flows** | Verified Register, Login, Filters, Sold-Out/Past disabled buttons, Booking, Cancel, Admin CRUD with **0 console/network errors** |

---

## My AI Usage

- **AI Tool Used:** Gemini AI Assistant
- **Usage:** Used for scaffolding boilerplate, writing Red-Green-Refactor unit/integration/component tests, implementing Express + SQLite backend endpoints and React + Tailwind UI components, debugging test and build issues, and drafting documentation.
- **Session Transcript:** See [prompts/project-guidance.jsonl](prompts/project-guidance.jsonl).
