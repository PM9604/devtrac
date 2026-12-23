# DevTrace

[![DevTrace checks](https://github.com/sanket9241/DevTrace/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/sanket9241/DevTrace/actions/workflows/ci.yml)
![MongoDB](https://img.shields.io/badge/MongoDB-116149?logo=mongodb&logoColor=white)
![Express 5](https://img.shields.io/badge/Express-5-27354a?logo=express&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-12698b?logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24%20LTS-39733a?logo=nodedotjs&logoColor=white)

**If Payments goes down, which services could be affected and who owns them?**

DevTrace is a MERN application for mapping service dependencies, simulating failures and tracking incidents. In the [example project](#try-the-payments-example), a change to Payments can reach Orders, API Gateway and Frontend. DevTrace shows the shortest path to Payments for each of those services and identifies the team responsible.

[**Download the 75-second walkthrough** (MP4, 4 MB)](https://raw.githubusercontent.com/sanket9241/DevTrace/main/screenshots/devtrace-demo.mp4) · [Run locally](#quick-start) · [Code0 experience](#ai-development-experience--code0)

[API](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Tests](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md)

![DevTrace overview using an isolated seven-service test project](screenshots/overview.png)

## What it does

- **Projects and services** — Account-owned maps, searchable catalog, team labels, environment, technologies, repository links, manual health and retained incident snapshots.
- **Concurrent edits** — Keep service drafts during in-app refreshes, compare conflicting fields with the saved values and review the merged draft before saving.
- **Directed map** — Drag nodes, connect handles, use searchable forms or switch to a list. Save positions, reset the layout and inspect cyclic components.
- **Change analysis** — Rank unique reachable dependents, review owners and expand a shortest path for each potential impact.
- **Failure simulator** — Preview one hypothetical failure and reset it without modifying health, incidents, notifications or the graph.
- **Incident handling** — Report an issue, acknowledge it if needed, resolve with notes and review a server-timestamped timeline.
- **Operations** — Current metrics, incident trends, mean handling time, activity, notifications, project switching, theme preferences and account settings.

All operational data comes from MongoDB. Health is manually recorded. Repository links are metadata. DevTrace does not inspect repositories, probe endpoints or detect live outages. Missing paths indicate missing evidence of dependency in the saved graph.

## Quick start

Use Node.js 24 LTS and npm with Git. The workspace requires Node 22.13 or newer. A development helper downloads a real MongoDB server binary on first use, so allow internet access and sufficient disk space. No Atlas, email or external account is needed for local use.

Clone the repository and start DevTrace.

```sh
git clone https://github.com/sanket9241/DevTrace.git
cd DevTrace
npm ci
npm run local
```

In Windows PowerShell use `npm.cmd` if script execution is restricted. Open [DevTrace locally](http://localhost:5173) and check [API readiness](http://localhost:5000/api/health). Register an account and create a project. The first workspace is intentionally empty.

`npm run local` creates missing environment files, generates a unique token secret, starts MongoDB on loopback port 27028 and runs the API and Vite. The database uses persistent files in `.local/db`. Stop with Ctrl+C. Keep those files private and out of Git. This helper is for local development only.

### Use an existing MongoDB server or Atlas

1. Run `npm run setup` to create missing files. Existing configuration is preserved.
2. Set MONGODB_URI in `backend/.env` to your local or Atlas application connection string, including a database name. For Atlas, configure a database user and network access. Keep all credentials on the server.
3. Run `npm run dev`. This starts both applications and leaves database management to you. Use the hostname localhost consistently for the web app and API.

| Command from root | Purpose |
| --- | --- |
| `npm ci` | Install both packages from the root lockfile |
| `npm run dev -w backend` | Express with Node watch mode |
| `npm run dev -w frontend` | Vite on port 5173 |
| `npm start` | Start the API with configured environment |
| `npm test` | Jest/Supertest and Vitest/React Testing Library |
| `npm run test:browser` | Isolated Chrome workflow, requires installed Chrome |
| `npm run build` | Produce the web build in frontend/dist |

### Configuration

See [backend example](backend/.env.example) and [frontend example](frontend/.env.example). The frontend bundle is public. Never put secrets in VITE variables.

| Variable | Meaning |
| --- | --- |
| NODE_ENV, PORT | development locally, production on the host. API listens on 5000 by default |
| MONGODB_URI | Required MongoDB connection string. No credentials are committed |
| JWT_SECRET, JWT_EXPIRES_IN | Random server secret of at least 32 characters. Token lifetime defaults to 1d |
| CLIENT_URL | Exact web origin without a trailing slash. Production requires HTTPS |
| MAX_PROJECTS_PER_USER | Default 20, maximum 200 |
| MAX_SERVICES_PER_PROJECT | Default 100, maximum 500 |
| MAX_DEPENDENCIES_PER_PROJECT | Default 500, maximum 3000 |
| TRUST_PROXY_HOPS | Default 0. Change only for a verified reverse proxy topology |
| VITE_API_URL | Local API base including /api. Set to /api with a production reverse proxy |
| SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS | Reserved and unused. Email delivery is optional future work |

## Try the Payments example

For a disposable evaluation project add seven services and enter each dependency in the direction shown. Use any descriptive owner labels. The application does not prepopulate these records.

```mermaid
flowchart LR
  F[Frontend] --> G[API Gateway]
  G --> Orders
  G --> Auth
  Orders --> Payments
  Orders --> Inventory
  Payments --> Database
  Inventory --> Database
```

Choose **Failure simulator → Payments → Run simulation**. Orders is direct. API Gateway and Frontend are indirect. Inventory, Database and Auth are unaffected. Payments is the source. Three of the six other services are reachable, so impact is 50% and risk is High. Expand Frontend to see Frontend → API Gateway → Orders → Payments.

![Read-only Payments simulation with recorded status visible](screenshots/simulation.png)

## Technology and application architecture

| Layer | Implementation |
| --- | --- |
| Web | JavaScript, React, Vite, React Router DOM, Axios, Tailwind CSS, React Flow, Recharts, Lucide React, React Hot Toast and local Inter fonts |
| API | Node.js, Express, Mongoose, bcrypt, JSON Web Tokens, express-validator, cookie-parser, cors, Helmet, express-rate-limit and dotenv |
| Storage | MongoDB, including standalone local MongoDB and Atlas-compatible URIs |
| Verification | Jest, Supertest, Vitest, React Testing Library, temporary MongoDB instances, Playwright Core, Postman collection and GitHub Actions |

```mermaid
flowchart LR
  UI[React pages and context] -->|Axios with cookie| API[Express middleware and routes]
  API --> D[Project and incident services]
  D -->|Mongoose| DB[(MongoDB)]
  DB -->|Owned project snapshot| D
  D --> G[Pure graph analysis]
  G -->|Counts, paths and cycles| API
  API -->|JSON| UI
```

### Dependency mapping and analysis

```mermaid
flowchart TD
  E[Save directed edge with revision] --> V[Validate owned graph]
  V --> C[Conditional write and revision increment]
  C --> R[Read project snapshot]
  R --> A[Build forward and reverse lists]
  A --> T[Tarjan DFS for cyclic groups]
  A --> B[Reverse BFS from selected service]
  B --> P[Distances and one predecessor per service]
  P --> S[Score reach and show owners]
  T --> M[Render map or list]
  S --> M
  M --> X[Clear preview locally]
```

**A → B means A depends on B.** A change to B can affect A. Reverse BFS marks a service when queued, starting with the selected service. A distance of one is direct. Longer shortest distances are indirect. Stable ID ordering breaks ties. Each affected service appears once. Tarjan DFS identifies strongly connected groups of multiple services and their internal edges without enumerating cycles.

Reach = 100 × unique affected services ÷ (service count − 1). A single service has zero reach. Empty projects offer service creation. Risk describes potential reach and makes no prediction about failure probability.

| Unrounded reach | Risk |
| --- | --- |
| Below 25% | Low |
| 25% to below 50% | Medium |
| 50% to below 75% | High |
| 75% or more | Critical |

One BFS over prepared adjacency lists takes O(V + E) time and space including the graph. Sorting is separate. A path costs time proportional to its length. Ranking all services runs a BFS from each source. See [design and complexity](docs/ARCHITECTURE.md).

### Incident lifecycle

```mermaid
stateDiagram-v2
  [*] --> Open
  Open --> Acknowledged
  Open --> Resolved
  Acknowledged --> Resolved
  Resolved --> [*]
```

One active incident per service is enforced with a partial unique index. Notes are required for resolution. Time to resolution is resolvedAt minus startedAt. It measures incident handling. The chart counts openings at start and closures at resolution. The average includes only incidents resolved within the chosen historical window. No eligible samples show N/A. A service with an active incident cannot be deleted. Resolved records keep the original name.

### Database and source tree

| Collection | Important fields and constraints |
| --- | --- |
| users | name, unique email, passwordHash, sessionVersion, preferences and write lease |
| projects | userId, normalizedName unique per account, description, graphRevision, embedded services and directed dependencies |
| incidents | userId, projectId, serviceId, snapshot, active flag, severity, status, timestamps, duration, notes and timeline |
| activitylogs | Scoped event type, description, related IDs and time |
| notifications | Scoped transition messages, timestamp and read flag |

```text
backend/
  src/
    app.js, server.js          HTTP pipeline and startup
    config/, middleware/       Environment, connection, cookies and auth
    controllers/, routes/      HTTP contracts
    models/, validators/       Database schemas and input rules
    services/, graph/, utils/  Domain operations and pure analysis
  tests/                       Graph and database-backed API tests
frontend/
  public/                      DevTrace logo
  src/
    main.jsx, App.jsx          Browser entry, session and routing
    layouts/, pages/           Navigation and screens
    components/                Charts, graph, forms, timelines and catalog
    context/, hooks/           Workspace and cancellable reads
    services/, utils/          Axios and display helpers
scripts/                       Setup, persistent local DB and browser verification
docs/                          API, architecture, testing, limitations and deployment
screenshots/                   Captures and a video walkthrough from a disposable project
.github/workflows/ci.yml       Test, build and audit workflow
```

### API and security

The [HTTP reference](docs/API.md) documents the full route list, validation, statuses and examples. Use the [Postman collection](docs/DevTrace.postman_collection.json) with a disposable database.

| API family | Actions |
| --- | --- |
| /api/auth and /api/settings | Register, login, profile, password, preferences, logout |
| /api/projects | Project and service CRUD, graph, positions, dependencies, cycles, impact and simulations |
| /api/incidents | Create, search, acknowledge, resolve and inspect |
| /api/dashboard and /api/notifications | Current metrics, history, activity and inbox |
| /api/health | Public database readiness |

Passwords are hashed with bcrypt. JWTs live in HTTP-only SameSite=Lax cookies, with Secure and a host-only prefix in production. Logout and password changes invalidate earlier tokens. Mutations require a custom header. An exact browser-origin check and restricted CORS preflight prevent cross-origin forms from supplying authenticated writes. Helmet, request limits, scoped queries, type validation, field allowlists and conditional writes add protection. React displays user labels as text. HTTPS repository links exclude embedded credentials and open with noopener and noreferrer. The backend never fetches these links.

## Verification and screenshots

On Windows with Node 25.2.1, **30 backend tests and 12 frontend tests passed**. The production build and headless Chrome workflow passed. The [testing report](docs/TESTING.md) records scope, commands and manual checks. See [GitHub Actions](https://github.com/sanket9241/DevTrace/actions) for hosted test results.

The screenshots use an isolated test account and temporary MongoDB. No sample project or incident is installed by the application.

| Sign in | Dependency map |
| --- | --- |
| ![Sign in](screenshots/login.png) | ![Interactive map](screenshots/map.png) |

[Resolved incident](screenshots/incident.png) · [Mobile overview](screenshots/mobile.png) · [Mobile service details in light mode](screenshots/service-mobile.png)

## AI Development Experience — Code0

I used the [Code0 (CodeZero) VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) with OpenRouter for three code reviews. I asked Code0 to explain the implementation and suggest edge cases, then ran the relevant tests myself. **All 34 tests in those three files passed.**

| Development task | How Code0 helped | What I verified |
| --- | --- | --- |
| Preserve service edits across tabs | Code0 explained how the [React editor](frontend/src/pages/Services.jsx#L135-L177) compares a local draft with a newer project revision. | The [editor tests](frontend/src/pages/Services.test.jsx#L40-L99) confirmed that an in-app refresh kept the draft, blocked a stale save and merged changes to different fields. |
| Count affected services accurately | Code0 traced the [reverse breadth-first search](backend/src/graph/analysis.js#L23-L50) and showed how the distance map prevents duplicate visits. | In the [diamond graph test](backend/tests/graph.test.js#L23-L40), two paths reached the same service. It counted once, giving two direct dependents and one indirect dependent. |
| Prevent duplicate incidents | Code0 explained how the [MongoDB index](backend/src/models/index.js#L86-L89) applies only to active incidents and how resolution clears the active flag. | [Two simultaneous reports](backend/tests/api.test.js#L223-L241) produced one HTTP 201 and one HTTP 409. A [new report](backend/tests/api.test.js#L282-L297) succeeded after resolution. |

The [Code0 development log](AI_LOG.md) includes my review questions, the test commands and a correction to Code0’s advice about refreshing the editor.

## Deployment

See the [deployment guide](docs/DEPLOYMENT.md) for Vercel, Render and Atlas, including same-origin cookie handling, proxy settings, routing and verification. The walkthrough uses a local instance. Analysis requires an available backend.

## Limitations and next steps

The [limitations](docs/KNOWN_LIMITATIONS.md) cover bounded graphs, standalone write consistency, local-only rate counters, manual data quality and testing scope. Future improvements could include transactional event delivery, shared rate limiting, role-based collaboration, opt-in SMTP and incremental ranking for larger graphs.

**Author** — [Sanket Ghodekar](https://github.com/sanket9241) · Frigga Cloud Software Developer Intern assessment · [MIT license](LICENSE)
