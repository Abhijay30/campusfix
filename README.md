# CampusFix

**Campus maintenance & complaint ticketing — built with the MERN stack.**

On most campuses, a broken projector, a leaking hostel tap or dead lab Wi-Fi gets reported by word of mouth, a WhatsApp message or a paper register. Nobody knows who is handling it, nothing tells you when it is done, and urgent problems wait behind trivial ones.

CampusFix turns each problem into a tracked ticket with a clear owner, a deadline based on urgency and a full audit trail:

- **Students** report an issue in under a minute and follow its progress.
- **Admins** see everything, route each ticket to the right technician and spot what is overdue.
- **Maintenance staff** get a personal work queue, post updates and mark the work resolved.
- The **reporter confirms the fix** and closes the ticket, or reopens it if the problem is still there.

![Admin dashboard](docs/screenshots/02-admin-dashboard.png)

---

## Contents

1. [Features](#features)
2. [Technologies](#technologies)
3. [Architecture](#architecture)
4. [Setup & installation](#setup--installation)
5. [Running the application](#running-the-application)
6. [Screenshots](#screenshots)
7. [Testing](#testing)
8. [API reference](#api-reference)
9. [Known limitations](#known-limitations)
10. [AI development experience — Code0](#ai-development-experience--code0)

---

## Features

### Ticket workflow

```
open ──assign──▶ assigned ──start──▶ in_progress ──resolve──▶ resolved ──close──▶ closed
                                          ▲                        │
                                          └──────── reopen ────────┘
       (an admin can also reject an open or assigned ticket, with a reason)
```

| Who | Can do |
|---|---|
| **Student** | Register, report issues, see only their own tickets, **edit or withdraw a ticket until it is assigned**, comment, confirm & close or reopen a resolved ticket |
| **Maintenance staff** | See only tickets assigned to them, start work, comment, resolve with a resolution note |
| **Admin** | See all tickets, assign or reassign to staff, change priority, reject invalid tickets, delete tickets, manage the team |

### Functionality

- **SLA deadlines.** Each priority has a target resolution time (urgent 4 h, high 24 h, medium 3 days, low 7 days). Every ticket gets a due date, and unfinished tickets past it are flagged **Overdue**. Changing the priority recalculates the deadline.
- **Smart assignment.** The assign dropdown lists technicians whose specialisation matches the ticket category first (★), then by current workload.
- **Audit trail.** Every assignment, status change and priority change is recorded with who did it, when and why.
- **Edit while open.** The reporter can correct the title, details, category, urgency or location until the ticket is assigned. Each edit is logged in the history ("Changed title, location"), and a new urgency recalculates the deadline.
- **Discussion thread** on each ticket between reporter, technician and admin.
- **Dashboard.** Waiting, in-progress, resolved and overdue counts, a breakdown by category, average resolution time, and a role-specific work queue.
- **Search, filters, sorting and pagination.** Filters live in the URL, so a filtered view can be bookmarked or shared, and the back button works.
- **Human-friendly ticket numbers** (`CF-0001`) from an atomic counter.
- **Team management.** Admins create staff and admin accounts and see each technician's active workload.
- **Responsive UI** that works on a phone (students mostly report from their phones).

### Validation, security & error handling

- Every request body, query string and URL parameter is validated with **zod** schemas. Responses report errors per field (`{ field, message }`), and the React forms show them next to the right input.
- Forms are also validated on the client for instant feedback. The server stays the source of truth.
- Passwords are hashed with **bcrypt**. Auth is stateless **JWT**. The user is reloaded on every request, so a deleted account is locked out immediately.
- Role checks plus **ownership checks**. Opening someone else's ticket returns `404` rather than `403`, so the API doesn't reveal that the ticket exists.
- Public sign-up can only create students. Unknown fields such as `role` are rejected.
- **Friendly startup errors.** If the API port is already in use, the server says so and explains how to fix it (instead of an `EADDRINUSE` stack trace). The React dev proxy reads `PORT` from `server/.env`, so changing the port just works.
- **One central error handler** maps every failure to a clean JSON error with the right status code (400/401/403/404/409/413/500). Stack traces never reach the client.
- **Optimistic concurrency.** If two people update the same ticket at the same moment, the second gets a `409` instead of silently overwriting the first.
- `helmet` security headers, CORS restricted to the client origin, a request size limit, and rate limiting on login and register.
- Search input is regex-escaped, so user text can never act as a regex pattern.

---

## Technologies

| Layer | Stack |
|---|---|
| Database | **MongoDB** with **Mongoose** 9 (schemas, indexes, aggregation pipelines) |
| Backend | **Node.js** 22+, **Express** 4, zod 4, jsonwebtoken, bcryptjs, helmet, cors, express-rate-limit, morgan |
| Frontend | **React** 19, React Router 7, Axios, Vite, plain CSS (custom design, no UI kit) |
| Testing | Node's built-in test runner + `expect` + Supertest + mongodb-memory-server (API), Vitest + React Testing Library (UI) |
| Tooling | ESLint, oxlint, Prettier, `node --watch`, concurrently, Docker Compose (optional MongoDB) |
| AI tooling | Code0 VS Code extension (see [below](#ai-development-experience--code0)) |

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["React app (Vite)"]
    Pages --> Hooks["useApi / useAuth"] --> Axios["api/http.js<br/>JWT + error normalising"]
  end
  Axios -- "/api (JSON)" --> Routes
  subgraph API["Express API"]
    Routes --> MW["requireAuth → requireRole → validate(zod)"]
    MW --> Controllers --> Services["ticket.service<br/>ticketWorkflow (pure rules)<br/>sla"]
    Services --> Models["Mongoose models"]
    Controllers -. errors .-> EH["central errorHandler"]
  end
  Models --> DB[(MongoDB)]
```

### Request lifecycle (example: a technician marks a ticket resolved)

1. `TicketActions` calls `ticketsApi.changeStatus(id, 'resolved', note)`. The Axios instance attaches the JWT.
2. `PATCH /api/tickets/:id/status` → `requireAuth` verifies the token and loads the user → `validate` checks `:id` is an ObjectId and that the body matches `updateStatusSchema`.
3. The controller calls `ticketService.changeStatus`. The service loads the ticket (404 if the user can't see it), then calls `ticketWorkflow.assertTransition`, the single source of truth for who can move a ticket where. It throws 409 for an invalid move, 403 for the wrong person, and 400 if a required note is missing.
4. The service updates the status, `resolvedAt` and the resolution note, appends a history entry and saves (optimistic concurrency guards against conflicting saves).
5. The response is the updated ticket **plus a `permissions` object** listing exactly which actions the current user can take next. The UI renders only those buttons, so the frontend never re-implements, or disagrees with, the backend's rules.

### Project structure

```
campusfix/
├── server/
│   ├── src/
│   │   ├── app.js                 # Express app factory (no listen → testable)
│   │   ├── server.js              # connects to MongoDB, starts HTTP server, graceful shutdown
│   │   ├── config/                # env (validated at startup), db, domain constants
│   │   ├── models/                # User, Ticket (comments + history subdocs), Counter
│   │   ├── validators/            # zod schemas for every endpoint
│   │   ├── middleware/            # auth, role guard, validation, 404 + error handler
│   │   ├── services/              # ticket.service (DB logic), ticketWorkflow (pure rules), sla
│   │   ├── controllers/           # thin HTTP adapters
│   │   ├── routes/
│   │   ├── utils/                 # ApiError, asyncHandler
│   │   └── scripts/seed.js        # realistic demo data, driven through the service layer
│   └── tests/
│       ├── unit/                  # workflow rules + SLA maths (no database)
│       └── integration/           # full HTTP tests against an in-memory MongoDB
├── client/
│   └── src/
│       ├── api/                   # axios instance (JWT, error normalising) + API modules
│       ├── context/ hooks/        # auth state, useApi data loader, useAuth
│       ├── components/            # layout, UI primitives, ticket actions/comments/timeline
│       ├── pages/                 # Login/Register, Dashboard, Tickets, New, Detail, Team
│       ├── utils/                 # formatting + client-side validation
│       └── test/                  # Vitest + Testing Library
├── docs/screenshots/              # app screenshots
├── docs/code0/                    # Code0 session screenshots
└── docker-compose.yml             # optional local MongoDB
```

### Key design decisions

- **Workflow rules are pure functions** (`services/ticketWorkflow.js`), with no Express or Mongo inside. They are unit-tested exhaustively and reused for both enforcement (`assertTransition`) and the UI's `permissions`.
- **Comments and history are embedded** in the ticket document: they are always read with their ticket and are bounded in size. The list endpoint excludes them to keep responses small.
- **`app.js` is separate from `server.js`**, so tests mount the real app with Supertest against a throwaway database.
- **Denormalised `priorityRank` and `dueAt`** are kept in sync by a Mongoose hook, which makes "sort by priority" and "overdue" plain indexed queries.

---

## Setup & installation

### Prerequisites

- **Node.js 22+** (Node 20 reached end-of-life in April 2026)
- **MongoDB**, any one of:
  - a local install (`mongodb://127.0.0.1:27017`)
  - Docker: `docker compose up -d` from the repo root
  - a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (paste its connection string into `.env`)

### Install

```bash
git clone https://github.com/Abhijay30/campusfix.git
cd campusfix
npm run install:all          # installs root, server and client dependencies

cp server/.env.example server/.env
# edit server/.env → set MONGODB_URI and a long random JWT_SECRET
```

### Load demo data (recommended)

```bash
npm run seed
```

This creates the accounts below and 8 tickets at every stage of the workflow, including overdue ones. All demo passwords are **`Password123`**.

| Role | Email |
|---|---|
| Admin | `admin@campusfix.dev` |
| Staff (electrical) | `ravi@campusfix.dev` |
| Staff (IT / network) | `meena@campusfix.dev` |
| Staff (plumbing) | `joseph@campusfix.dev` |
| Student | `student@campusfix.dev` |
| Student | `karthik@campusfix.dev` |

---

## Running the application

### Development (API + React with hot reload)

```bash
npm run dev
```

- React app: **http://localhost:5173**
- API: **http://localhost:5000/api** (health check: `/api/health`)

Vite proxies `/api` to Express, so no CORS setup is needed in development.

### Production build (single server)

```bash
npm run build      # builds client/dist
npm start          # Express serves the API and the built React app on :5000
```

### Suggested demo path

1. Log in as **student@campusfix.dev** → **Report an issue** → submit it.
2. Log in as **admin@campusfix.dev** → open the ticket → assign it to a technician (★ = matching specialisation) → raise the priority.
3. Log in as that technician → **Start work** → add a comment → **Mark resolved** with a note.
4. Log back in as the student → **Confirm & close** (or **Reopen** with a reason).
5. Look at the **History** panel and the admin **Dashboard**.

---

## Screenshots

| | |
|---|---|
| ![Login](docs/screenshots/01-login.png) **Login** | ![Dashboard](docs/screenshots/02-admin-dashboard.png) **Admin dashboard** |
| ![Ticket list](docs/screenshots/03-ticket-list.png) **Ticket list with filters** | ![Validation](docs/screenshots/05-new-ticket-validation.png) **Report form with validation** |
| ![Admin detail](docs/screenshots/04-admin-ticket-detail.png) **Admin: assign & prioritise** | ![Staff resolved](docs/screenshots/06-staff-resolved.png) **Technician: resolved with note** |
| ![Edit](docs/screenshots/09-edit-ticket.png) **Student: editing an open ticket** | ![Closed](docs/screenshots/08-student-closed.png) **Student: confirmed & closed** |
| ![Team](docs/screenshots/07-team.png) **Team management** | |


---

## Testing

```bash
npm test                         # everything
npm test --prefix server         # API: 66 tests (unit + integration)
npm run test:unit --prefix server   # workflow + SLA rules only, no database needed
npm test --prefix client         # UI: 19 tests
npm run lint                     # ESLint (server) + oxlint (client)
npm run format:check             # Prettier
```

> The API integration tests start a throwaway in-memory MongoDB with `mongodb-memory-server`. The first run downloads a MongoDB binary (~90 MB), so it takes longer.
>
> **Why not Jest for the API?** Jest runs each test file inside a separate VM context. A `Map` created there is not recognised as a `Map` by the MongoDB driver's BSON serializer, so with the current driver (7.x) the connection handshake is sent empty and MongoDB rejects it (`Missing required sub-document 'driver'`). Mongoose's own docs also warn about using Jest. Node's built-in runner has no sandbox, so the API tests use it with the same `expect` assertion library Jest uses. The React tests still use Vitest.

### What is covered

**API (Node test runner + Supertest, real MongoDB in memory)**

- Auth: register, duplicate email (case-insensitive) → 409, field-level validation, self-registering as admin is blocked, password stored hashed, identical 401 for wrong password and unknown email, missing/malformed/invalid token, token of a deleted user.
- Tickets: creation with ticket number, SLA due date and history; validation; role scoping (each role sees only its own tickets); another user's ticket → 404; filters, search, sort, pagination; regex-injection-safe search; overdue and active filters; invalid id → 400, unknown id → 404.
- Workflow: full lifecycle open → closed with the exact history trail; reopen clears the resolution; invalid transition → 409; wrong person → 403; missing note → 400; assignment rules (admin only, staff only, no duplicate assignment, reassignment removes the old assignee's access); admin reject; priority change recalculates the due date.
- Editing: reporter-only, only while open (409 after assignment, 403 for admin, 404 for others), validation, history entry, no-op edits not logged, deadline recalculated.
- Comments (locked once closed), delete rules, stats aggregation per role, admin user management and workload counts.
- General: unknown route → JSON 404, malformed JSON → 400 (not 500), health check.

**Unit tests:** every workflow permission and transition combination, SLA maths, and the busy-port startup message.

**UI (Vitest + Testing Library):** client validation, the actions panel shows only server-permitted actions, the resolve note flow, server error display, server field errors mapped onto inputs, the edit flow (button only when allowed, pre-filled form, validation, save), URL-driven filters, debounced search, and a regression test for the bug below.

**Manual end-to-end check (in a browser):** register → report (with validation errors) → edit while open → admin assigns and changes priority → technician starts, comments, resolves → reporter closes; plus direct-URL access checks (another student's ticket, the admin-only Team page) and the mobile layout.

### Bugs found and fixed

| Bug | Cause | Fix |
|---|---|---|
| After **Clear filters**, typing in search brought the cleared filters back (`?overdue=true&q=…`). | The debounced search timer called a stale copy of `setSearchParams`, captured before React Router re-rendered with the cleared URL. | The timer now calls the latest `update` through a ref (`TicketsPage.jsx`). Regression test fires *clear* and *type* in the same tick; it fails on the old code and passes on the new. |
| The history showed "assigned it to Ravi" followed by a redundant "moved it to Assigned". | Assignment wrote two history entries. | Assignment writes one entry; the test asserts the exact trail. |
| Starting the app while another copy was running crashed the API with an unhandled `EADDRINUSE` stack trace. | No handler for the server's `error` event. | `server.js` now prints which port is busy and how to free it, then exits cleanly (`utils/listenError.js`, unit-tested). |
| Changing `PORT` in `server/.env` broke the frontend. | The Vite proxy target was hard-coded to `localhost:5000`. | `vite.config.js` reads `PORT` from `server/.env`. Verified with `PORT=5050`. |
| After that change, `npm run build` grew from 350 KB to 580 KB. | Loading `server/.env` with Vite's `loadEnv` also picked up `NODE_ENV=development`, so the production build bundled React's development build. Caught by checking the build output. | Read only the `PORT` line from that file; the bundle is back to 351 KB. |
| `npm audit` flagged critical/high advisories in production dependencies. | The MongoDB driver bundled with Mongoose 8, and Zod 3. | Upgraded to Mongoose 9 and Zod 4, and replaced nodemon with `node --watch`. `npm audit` now reports 0 vulnerabilities in all three packages. |
| API tests could not connect to MongoDB after the Mongoose 9 upgrade. | Jest's per-file VM sandbox breaks the driver's BSON handshake (see note above). | Moved the API tests to Node's built-in test runner; all 57 pass. |
| A deprecation warning from `express-rate-limit` on every test run. | Default import is deprecated. | Switched to the named `rateLimit` export. |

---

## API reference

All endpoints are under `/api` and return JSON. Errors have the shape `{ "error": { "message": "...", "details": [{ "field": "...", "message": "..." }] } }`.

| Method | Endpoint | Who | Description |
|---|---|---|---|
| POST | `/auth/register` | public | Create a student account → `{ token, user }` |
| POST | `/auth/login` | public | → `{ token, user }` |
| GET | `/auth/me` | any | Current user |
| GET | `/tickets` | any (scoped) | List. Query: `status, category, priority, q, overdue, active, sort=newest\|oldest\|priority\|due, page, limit≤50` |
| POST | `/tickets` | student, admin | Create a ticket |
| GET | `/tickets/stats` | any (scoped) | Counts by status/category, overdue, avg resolution hours |
| GET | `/tickets/:id` | reporter, assignee, admin | Ticket + comments + history + `permissions` |
| PATCH | `/tickets/:id` | reporter, while open | Edit any of `title, description, category, priority, location` |
| PATCH | `/tickets/:id/status` | per workflow | `{ status, note? }` |
| PATCH | `/tickets/:id/assign` | admin | `{ assigneeId }` |
| PATCH | `/tickets/:id/priority` | admin | `{ priority }` |
| POST | `/tickets/:id/comments` | reporter, assignee, admin | `{ body }` |
| DELETE | `/tickets/:id` | reporter (while open), admin | 204 |
| GET | `/users?role=` | admin | Users (staff include `activeTickets`) |
| POST | `/users` | admin | Create a staff/admin account |
| GET | `/health` | public | API + database status |

---

## Known limitations

- **No photo attachments.** Reporters describe the problem in text only. Image upload (e.g. to S3/Cloudinary) would be the next feature.
- **No notifications.** Users see updates when they open the app; there are no emails or push notifications yet.
- **Edits stop once a ticket is assigned**, so the technician's information can't change under them. After that, reporters add details as comments.
- **JWT in `localStorage`.** Simple and stateless, but readable by any injected script. Production should use an httpOnly cookie, with refresh tokens and server-side logout or revocation.
- **Rate limiting is in-memory**, so it is per process. Several API instances would need a shared store such as Redis.
- **Search is a case-insensitive regex**, fine for campus-scale data. Very large datasets would need a MongoDB text or Atlas Search index.
- **Comments and history are embedded** in the ticket. That is fine for realistic volumes, but a ticket with thousands of comments would need them in a separate collection.
- **No automated browser E2E suite in the repo.** The full workflow was checked in a real browser; adding Playwright tests would be a good next step.

---

## AI development experience — Code0

I used the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) (shown as **CodeZero** in VS Code, running Claude Opus 5.5) to understand the codebase, investigate a bug and plan a new feature. Code0 works in an "asks first" mode: it explores the repository, writes a plan broken into tasks, and changes nothing until the plan is approved.

### How I used it

I gave Code0 one task at a time and checked each answer against the actual code before acting on it. I approved plans only once their tasks matched how the project is structured. Every change was then verified with the test suite, a production build and a run in the browser.

### Specific tasks

#### 1. Getting Code0 to see the project

- **What I asked Code0:** to explain, step by step, what happens when a technician marks a ticket as resolved, from the React button click to the MongoDB update.
- **How it helped:** instead of guessing, it reported that it could not find the code. It had searched its index, the open window, and my Documents, Desktop and Downloads folders, and it stopped rather than invent file names. It then asked for the project path. ([screenshot](docs/code0/01-code0-could-not-find-project.png), [screenshot](docs/code0/02-code0-asks-for-project-path.png))
- **What I verified independently:** the cause. The folder was not a Git repository yet, so there was nothing for Code0 to index.
- **Outcome:** I initialised Git, made the first commit, and gave Code0 the path (`D:\campusfix`). This was also the moment I trusted it more: it said "I don't know" instead of making something up.

#### 2. Understanding the resolve flow and the `permissions` object

- **What I asked Code0:** the same question as above, now with access to the code.
- **How it helped:** it traced the flow through the code (about 3 minutes, 38 tool calls) and explained why every single-ticket response carries a fresh `permissions` object: the buttons on the page update immediately after an action, and the ticket list does not include it. ([screenshot](docs/code0/04-edit-feature-plan-and-tasks.png), top of the chat)
- **What I verified independently:** in `ticket.service.js`, `getTicket`, `changeStatus`, `assignTicket` and the other single-ticket functions return `serialize()`, which adds `permissionsFor(...)`, while `listTickets` returns plain `toJSON()` with no permissions. On the client, `TicketActions.jsx` renders only `ticket.permissions.transitions`. Its explanation matched the code.
- **Outcome:** a clear picture of the request lifecycle, which became the "Request lifecycle" section of this README.

#### 3. Debugging the port-in-use crash

- **What I asked Code0:** when port 5000 was already taken (an old dev server was still running), `npm run dev` crashed the API with an unhandled `EADDRINUSE` stack trace. Also, `vite.config.js` hard-coded the proxy to port 5000, so changing `PORT` broke the frontend. I asked for a clear message, a clean exit and a configurable proxy port, with a plan first.
- **How it helped:** it produced a two-task plan: "clear message and clean exit when the API port is in use", and "Vite proxy reads PORT from `server/.env`". It came with concrete verification steps: `npm run lint`, `npm test`, `npm run build`, and a manual check that a busy port prints a short message and that `PORT=5050` still works end to end. ([screenshot](docs/code0/03-port-fix-plan.png))
- **What I verified independently:** I followed its verification steps exactly. With port 5000 occupied, the API now prints *"Port 5000 is already in use…"* with fix instructions and exits with code 1. With `PORT=5050`, the React app reaches the API through the proxy. Its `npm run build` step caught a side effect: reading `server/.env` through Vite's `loadEnv` also loaded `NODE_ENV=development`, which put React's development build into production (350 KB → 580 KB). That was fixed by reading only the `PORT` line.
- **Outcome:** fixed and covered by unit tests (`tests/unit/listenError.test.js`). Without the build check in Code0's verification list, the bundle regression could have gone unnoticed.

#### 4. Planning the "edit ticket while open" feature

- **What I asked Code0:** let reporters edit their ticket while it is still open, following the project's existing patterns, with a plan first.
- **How it helped:** it split the feature into 4 tasks in 2 phases that matched the architecture: a `canEdit` rule in `ticketWorkflow.js` exposed through `permissionsFor`, an `updateTicketSchema` reusing the create schema's field definitions, a `PATCH /api/tickets/:id` endpoint that records a history entry, and an edit form on the detail page. I approved it. ([screenshot](docs/code0/04-edit-feature-plan-and-tasks.png))
- **What didn't work:** when I pressed **Run all**, Code0 reported that the repository "isn't checked out here", even though it was working in that folder. Its Changes panel stayed at "Nothing changed yet".
- **Outcome:** the four tasks were implemented outside Code0, following its plan task by task. They were verified with 6 new API tests (5 integration and 1 unit: reporter-only, open-only, 409/403/404, validation, history entry, no-op edits, deadline recalculation), 3 UI tests, and a browser run.

### What worked well / what didn't

- **Worked well:** Code0 refused to guess when it couldn't see the code. Its plans fit the existing architecture instead of bolting code on, and each plan came with concrete verification steps. Following those steps is what exposed the production-build regression in task 3.
- **Didn't work as well:** it needed the project to be a Git repository and an explicit path before it could find anything. An approved plan stalled on the same repository-detection problem, so execution had to happen outside the tool.
- **Takeaway:** in this project Code0 was most valuable as a code explorer and planner: understanding the flow, breaking work into tasks, and defining how to verify it. Everything it produced was checked against the code and the tests before being accepted.
