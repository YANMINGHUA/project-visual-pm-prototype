# Blueprint PM Cockpit · 蓝图项目作战室

A visual management platform for the full lifecycle of programs and projects. The front end is a zero-build HTML/CSS/JavaScript single-page app; the back end is a zero-framework Node service (HTTP + SQLite). Open `index.html` and you get a complete offline high-fidelity prototype — start the bundled backend and it becomes a real multi-user system where accounts and project data are shared.

[简体中文](README.md) | English

- **Front end**: vanilla HTML + CSS + ES5-style JavaScript. No bundler, no framework, no CDN.
- **Back end**: Node (`node:http`) + SQLite. No web framework.
- **Data modes**: **server mode** (real API + database) and **local mode** (browser localStorage), switched automatically.

![frontend](https://img.shields.io/badge/frontend-vanilla%20JS-0f766e)
![backend](https://img.shields.io/badge/backend-Node%20%2B%20SQLite-2563eb)
![build](https://img.shields.io/badge/build-none-lightgrey)
![license](https://img.shields.io/badge/license-MIT-green)

## Why it is worth a look

- **Zero build, zero dependency**: clone, double-click `index.html`, and the whole product runs. Edit a style and refresh — that is the entire toolchain.
- **A prototype that can grow into a system**: `PM_API` is an abstraction seam. Once a backend is attached, only the data channel changes — all 13 business views stayed untouched.
- **One codebase, two runtimes**: with a backend, users share data; without one, it degrades to local mode. Static hosting and Node hosting never need two front ends.
- **A real permission model**: program manager / project manager / member / viewer, enforced in the front end and re-checked on the server; unauthorized writes return `403`.
- **Covers the project-management backbone**: programs, WBS, Gantt, calendar, timesheet, approvals, cost, reports and audit logs form one closed loop.

## Screenshots

| Dashboard (PMO view) | Sign in / sign up |
| --- | --- |
| ![dashboard](qa-screenshots/round27-dash-feishu-light/r27-after-dashboard-1920.jpg) | ![auth](qa-screenshots/round28-auth-rbac/01-after-login-pane.jpg) |

| Project members | WBS breakdown |
| --- | --- |
| ![members](qa-screenshots/round28-auth-rbac/03-after-member-manage.jpg) | ![wbs](qa-screenshots/round29-backend/09-member-wbs.png) |

## Documents

- [How a zero-build SPA grew a real backend](docs/zero-build-spa-to-real-backend.md) — the full decision log of this migration: data-channel layering, in-place bootstrap overwrite, mode probing, write-path decorators, mirrored authorization, and the deployment traps (three-tier driver fallback, silent binding failures)
- [Product requirements v0.9 (Chinese)](docs/project-management-platform-prd-v0.9.md) — requirements, role matrix and field-level permissions for all 13 modules

## Live demos

| Build | URL | Data |
| --- | --- | --- |
| Static | https://37t9hscq3azsamxpjlr.traesite.cn | Browser localStorage, not shared |
| With backend | https://37t9pek8a7u3ta48jm7.traesite.cn | Server-side SQLite, shared across accounts (ephemeral disk) |

## Modules

Navigation maps to hash routes such as `#/wbs`:

| Route | Module | Highlights |
| --- | --- | --- |
| `#/dashboard` | Dashboard | Program health, progress/cost KPIs, risks, recent activity |
| `#/programs` | Programs | Program overview, health and budget execution |
| `#/projects` | Projects | Project cards, filtering, project creation |
| `#/project?project=ID&tab=xxx` | Project detail | Overview / milestones / members / settings tabs |
| `#/wbs` | WBS | Three-level task breakdown, status flow, checklists, comments, rescheduling |
| `#/calendar` | Calendar | Tasks laid out by due date |
| `#/gantt` | Gantt | Timeline and task dependencies |
| `#/timesheet` | Timesheet | Time entries feeding the approval flow |
| `#/approvals` | Approvals | Inbox / handled, approval rules, delegation |
| `#/cost` | Cost | Planned vs actual labor cost, expenses, rate management |
| `#/reports` | Reports | Progress, cost and resource reports |
| `#/feishu` | Feishu sync | Message push and sync status simulation |
| `#/settings` | Settings | Accounts and roles, field-level permissions, audit log |

## Running it

### 1) Local mode (no dependencies)

Double-click `index.html`. Accounts, memberships and self-created projects live in `localStorage`, so they are not shared across browsers — ideal for demos and design reviews.

### 2) Server mode (real backend + database)

```bash
cd server
npm ci          # single dependency: node-sqlite3-wasm (Node 22.5+ can skip it and use built-in sqlite)
npm start       # same as: node server.js
```

Then open `http://localhost:8000`. A single process serves both the static app and the `/api/*` endpoints. On page load the front end probes `api/health`: if it answers, server mode is used; otherwise it silently falls back to local mode, which is why static hosting and real backend hosting can share one front end.

The first start creates `server/data/app.db` and seeds demo data (12 users, 10 projects, 100+ tasks, approvals and audit logs). Every write afterwards goes into that database.

### 3) Cloud hosting

The server follows the common "one Node process listening on `PORT`" contract. Two script families are included:

```bash
sh build.sh                 # Linux/macOS/container: install server deps and produce dist/
cd dist && sh run.sh        # start: node server/server.js, reads PORT (8000) and HOST (0.0.0.0)
```

```powershell
pwsh -File .\build.ps1      # Windows: same result
cd dist; .\run.ps1
```

Both build scripts run `npm ci` against `server/package-lock.json`, so builds are reproducible. Both run scripts resolve `server/` and `index.html` from the current directory, so they work from the repo root and from within `dist`. On a hosting platform configure: build command `sh build.sh`, output directory `dist`, start command `sh run.sh`.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8000` | Listening port |
| `HOST` | `0.0.0.0` | Bind address |
| `PM_DATA_DIR` | `server/data` | SQLite directory (falls back to the OS temp dir when read-only) |
| `PM_DB_FILE` | `<PM_DATA_DIR>/app.db` | Absolute database file path |
| `PM_SEED_PASSWORD` | `demo1234` | Initial password for seeded accounts |
| `PM_SQLITE_DRIVER` | auto | Force a driver: `wasm` or `better-sqlite3` |

## Accounts and permissions

The sign-in screen supports email + password login and self-service registration (auto login afterwards). Built-in demo accounts `u01`–`u12` all use `demo1234`; `u09` (hangguanlan@qiming-tech.cn) is the program manager (PMO).

| Role | Visibility | Project info | Members | Tasks | Cost amounts | Approvals |
| --- | --- | --- | --- | --- | --- | --- |
| `admin` / `pmo` | All projects | Edit directly | Yes | Yes | Yes | When assigned as approver |
| `pm` (project owner) | Owned projects | Key fields require a change request | Yes | Yes | Own projects only | When assigned as approver |
| `member` | Joined projects | Read-only | No | Own or assigned tasks | Hidden | No |
| `viewer` | Joined projects | Read-only | No | Read-only | Hidden | No |

The server enforces the same rules on every write (`403` on violation); unauthenticated or expired sessions get `401` and the front end returns to the sign-in screen.

## Project layout

```
.
├─ index.html            Page shell, navigation, sign-in container
├─ styles.css            Design system and all component styles
├─ mock.js               Seed data and in-memory query helpers (also used to seed the server)
├─ api.js                PM_API facade (reads computed in memory, writes can be taken over by the backend)
├─ auth.js               Local-mode accounts (localStorage) and offline fallback
├─ api-client.js         Server-mode layer: probing, auth, bootstrap overwrite, write routing
├─ components.js         Shared components (tables, drawer, modal, toast, charts)
├─ views-*.js            Business views
├─ app.js                Router, shell interactions, boot sequence
├─ server/
│  ├─ server.js          HTTP entry: static files + /api routing
│  ├─ api.js             REST endpoints and server-side authorization
│  ├─ db.js              SQLite layer (three-tier driver fallback, schema, seeding)
│  ├─ package.json       Dependencies and scripts
│  └─ data/app.db        Runtime database (gitignored — contains password digests)
├─ build.sh / build.ps1  Cloud build: install deps, produce dist/ (Linux / Windows)
├─ run.sh / run.ps1      Start: node server/server.js (reads PORT/HOST)
└─ qa-screenshots/       Visual QA archive per iteration
```

Script load order is fixed: `mock.js → api.js → auth.js → api-client.js → components.js → views-*.js → app.js`. Globals: `window.PM_DB / PM_API / PM_AUTH / PM_SERVER / PM_UI / PM_VIEWS / PM_APP`.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Service probe used to pick the data mode |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Register / sign in / sign out (Bearer token) |
| GET | `/api/me`, `/api/bootstrap` | Current account / one-shot pull of shared data (filtered by visibility) |
| GET / POST | `/api/projects` | List / create projects |
| PATCH | `/api/projects/:id` | Edit project (PMO only) |
| PUT | `/api/projects/:id/members` | Manage project members and roles |
| POST | `/api/projects/:id/changes` | Submit a key-field change request |
| POST / PATCH | `/api/tasks`, `/api/tasks/:id` | Create / update tasks |
| POST | `/api/tasks/:id/status`, `/schedule`, `/comments`, `/checklist/:itemId/toggle` | Status flow / reschedule / comments / checklist |
| POST | `/api/approvals/:id/actions` | Approve or reject (delegation aware) |

Tables: `users`, `sessions`, `programs`, `projects`, `project_members`, `tasks`, `task_comments`, `approvals`, `delegations`, `audit_logs`, `app_meta`. Business entities use an "index columns + data JSON" layout: columns drive authorization and filtering, JSON preserves every prototype field.

## Security notes

- Passwords are hashed with Node's built-in `crypto.scrypt` (salted) before storage; no plaintext is kept.
- Sessions are random Bearer tokens valid for 7 days and revoked on sign-out.
- The server refuses HTTP access to `server/` and to `*.db` files.
- All built-in demo accounts share `demo1234`. They exist for demos only — do not reuse this setup in production.

## Known limitations

- Cross-user updates are **not real-time**: other people's changes appear on refresh or when the tab becomes active again.
- Timesheets, cost and reports are still computed in the front end from shared data; they are not stored separately.
- Cloud hosting uses an ephemeral filesystem, so a redeploy or instance restart resets the database. Long-term persistence needs an external database or a mounted volume.
- Approval delegation rules come from seed data and have no management UI yet.

## Contributing

- Reproduce any issue by opening `index.html` or running `cd server && npm start`; no build step is involved.
- Issues describing usage scenarios or UI problems are welcome. Pull requests should keep the "no framework, no build, no CDN" constraint.

## Data baseline

Demo data treats **2026-12-24** as "today", which keeps milestones, overdue flags and SLA numbers consistent.

## License

Released under the [MIT License](LICENSE). Free to use for learning, derivative work and commercial projects.
