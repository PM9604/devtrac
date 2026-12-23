# Architecture and consistency

## Request flow

The root npm workspace installs the API and web packages from one lockfile. The browser keeps profile and selected-project state in React context. Axios sends the HTTP-only session cookie. The Express pipeline checks origin and request headers, parses bounded JSON, applies rate limits, authenticates protected routes and dispatches through an allowlisted controller. Project services enforce ownership, validation and persistence. Graph analysis has no database or Express imports.

| Layer | Entry points | Responsibility |
| --- | --- | --- |
| Bootstrap | backend/src/server.js, config/env.js, config/database.js | Validate settings, establish the connection and indexes before listening, report errors, drain on signals |
| HTTP | app.js, routes/index.js, middleware/auth.js, utils/http.js | Browser policy, rate limits, JWT verification, response envelope and sanitized structured error logs |
| Domain | controllers/projects.js, services/projects.js, services/records.js | Project ownership, embedded graph validation, revision checks and audit events |
| Analysis | graph/analysis.js, services/dashboard.js | Snapshot traversal, current ranking, incident aggregations and rolling time windows |
| Operations | services/incidents.js, models/index.js | Conditional transitions, duration, timelines, indexes and notification settings |
| State | frontend/src/App.jsx, hooks/useData.js, services/api.js | Session loading, expiry, switcher, refresh, canceled requests and action errors |
| Views | layouts/Layout.jsx, pages/, components/ | Forms, timelines, charts, graph, list controls and dialogs |

## Data design

```mermaid
erDiagram
  USER ||--o{ PROJECT : owns
  PROJECT ||--o{ SERVICE : embeds
  PROJECT ||--o{ DEPENDENCY : embeds
  SERVICE ||--o{ DEPENDENCY : source
  SERVICE ||--o{ DEPENDENCY : target
  PROJECT ||--o{ INCIDENT : tracks
  PROJECT ||--o{ ACTIVITYLOG : records
  PROJECT ||--o{ NOTIFICATION : generates
```

Services and dependencies are subdocuments. An incident stores an original service ID and a name snapshot, so a resolved record can outlive its service. An owner label is descriptive text. Only the authenticated account owns resources.

* Users have a unique lowercased email, an excluded-by-default bcrypt hash, preferences, session version and short write lease.
* Projects have a unique compound index on userId and normalizedName. The full candidate graph is validated for field lengths, enumerations, size, endpoint membership, self-links and duplicate names or pairs. Mongoose validates a candidate before a native collection update so unrelated embedded timestamps stay intact.
* Incidents use a unique partial index on userId, projectId and serviceId with isActive true. Two additional indexes support scoped starts and resolutions. Status, timeline entry, timestamps and active flag change in one conditional update.
* Activity and notifications index userId, projectId and descending creation time. Dependency events identify both endpoints. Status changes to Down and recoveries from Down or Degraded to Operational can notify. Incident events notify once per successful transition when enabled.

## Concurrency

1. Mutations involving graph or incident consistency acquire a short account-scoped lease using a conditional user update. A token guards release. Busy callers retry briefly then receive 409. This coordinates writers even on standalone MongoDB, including project quotas and service deletion versus incident creation.
2. A graph operation reads one owned project, verifies graphRevision, applies a narrow change, validates the result and uses a conditional update matching project ID, user ID and the original revision. A single increment advances it. This protects stale browser tabs independently of the lease.
3. Incidents read the owned service at creation. An active incident blocks service deletion. Resolution and acknowledgement condition on the prior status. Project deletion checks its revision before cleanup and removes associated records.
4. Writes across collections are sequential or batched with no distributed transaction. Crash consistency, leases expiring after 60 seconds and logging failures are discussed in [limitations](KNOWN_LIMITATIONS.md). For a replica set deployment, consider transactions with an outbox for event delivery.

## Computation

For every service create an empty forward and reverse list. For A → B add B to forward[A] and A to reverse[B]. Sort IDs for stable traversal. A head-index queue visits each reachable dependent once. Mark the source at distance zero. A newly queued node records its distance and next step toward the source. This handles cycles and converging paths. Render one path on expansion, without carrying every possible route.

Tarjan DFS assigns an order and low-link number, maintains an active stack and emits strongly connected components. A component must contain at least two services to form a cycle. Mark edges only when both endpoints belong to the same cyclic component. The initial layout uses the acyclic graph of components for columns and places isolated services on a grid when there are no edges. Explicit positions override generated coordinates.

For V services and E edges, adjacency construction is O(V + E) before sorting. Neighbor and vertex sorting cost up to O((V + E) log V). One reverse BFS and the DFS each take O(V + E) time and O(V + E) space including prepared lists. One displayed path costs O(path length). Showing all paths together could cost O(V²). Ranking repeats BFS for every service, O(V(V + E)), then sorts O(V log V). Only each service's compact summary survives ranking. Limits bound the cost of synchronous analysis.

## History and UI state

MongoDB groups starts and resolutions into separate equal-width time buckets. The 1h, 24h, 7d and 30d windows use 12, 24, 7 and 30 buckets. Mean resolution time divides the sum of completed handling times by resolution count in the window. No incidents gives N/A. Current distribution, graph reach and all-time active and resolved totals do not change with history range.

The browser stores only the selected project ID in tab session storage, scoped to the user. The graph view remounts on project, graph revision or mode changes. A selection change cancels pending analysis. Results also check the returned revision. Map and list share controls and roles. Reset discards local state. No simulation-specific status is valid in the database. The foreground refresh interval is 45 seconds and manual refresh is always available.

The service editor keeps a draft and the original project snapshot in React state. When a new revision arrives, the editor compares the original, draft and latest saved values for each field. It blocks submission until the user reviews changes. Updating the draft accepts new values for untouched fields. For overlapping edits the user can accept individual saved values or explicitly keep the remaining edits. Only a separate save submits the reviewed revision. If a competing write wins after review, the API returns HTTP 409 and the in-app Reload action fetches the latest project while preserving the draft.
