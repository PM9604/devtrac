# DevTrace HTTP API

Base path `/api`. Use JSON with `Content-Type: application/json`. All mutations, including registration, login, simulation and DELETE, require `X-DevTrace: 1`. Browsers send their Origin automatically. It must match CLIENT_URL exactly. The client uses credentialed Axios requests. Keep the cookie jar enabled in other clients. A successful request returns `{ "success": true, "message": "OK", "data": ... }`. The data field can be null. Failures return `{ "success": false, "message": "..." }`.

Import [the Postman v2.1 collection](DevTrace.postman_collection.json). Use an isolated database and a disposable account. Set local values for name, email, password, projectName and newPassword. Keep secrets out of shared variables. Run the evaluation folder in order. Scripts capture generated IDs and revisions. The separate cleanup folder removes the test edge, service and project, changes the password and logs out. Review those actions before running. Do not export populated secrets.

## Conventions

* Resource IDs are 24 lowercase hexadecimal characters. Use the IDs from the response. A look-up for someone else's record returns 404. Authentication supplies the account ID.
* Creation returns 201. Reads, updates, deletes and simulation return 200. Expect 400 for bad data, 401 for missing or expired sessions, 403 for origin or CSRF rejection, 404 for missing resources, 409 for conflicts or graph limits, 413 for excessive payloads, 429 for throttling and 503 for unavailable storage. Internal errors are sanitized.
* Requests are limited to 64 KiB. Lists that accept pagination return `{items,total,page,limit}`. The first page is 1 and limit defaults to 20, maximum 100. Search strings allow 100 characters.
* Project PATCH and DELETE, all service and dependency writes and every layout save take an integer **graphRevision** in the JSON body. Include it on DELETE. A new project starts at 0. Success returns the updated project including its new revision, except project deletion. On 409 reload the snapshot and reconcile any changes before retrying. Do not blindly increase the revision.
* Names are trimmed and compared case-insensitively within their scope. Unknown writable fields are rejected. A PATCH only needs the fields that change plus any required precondition.

## System, authentication and preferences

| Method | Route | Inputs and response |
| --- | --- | --- |
| GET | /health | Public readiness based on MongoDB connection state |
| POST | /auth/register | name (1–80), email (max 254), password. Creates session |
| POST | /auth/login | email, password. Creates session |
| GET | /auth/me | Profile and preferences |
| POST | /auth/logout | Empty object. Clears cookie and invalidates sessions |
| PATCH | /auth/password | currentPassword, password. Rotates session version and issues a new cookie |
| GET | /settings | Same profile as /auth/me |
| PATCH | /settings | name, theme (dark or light), notifications (boolean), defaultProject (owned ID or null) |

Passwords need at least 10 characters with uppercase, lowercase and a digit. UTF-8 input is bounded to 72 bytes. DevTrace returns only the profile, never the password hash or JWT in JSON.

## Projects and services

In this table `P` means `/projects/:projectId`.

| Method | Route | Description |
| --- | --- | --- |
| GET | /projects | All owned project summaries, sorted by normalized name |
| POST | /projects | name, optional description |
| GET | P | Complete graph, metadata and cycle information |
| PATCH | P | name or description |
| DELETE | P | Removes project, graph, incidents, activity, notifications and the default selection if applicable |
| GET | P/services | Paginated. Accepts search, type, status, environment, sort and order |
| POST | P/services | Create one service |
| GET | P/services/:serviceId | Get configuration and recorded health |
| PATCH | P/services/:serviceId | Edit service or status |
| DELETE | P/services/:serviceId | Remove edges with the service. Active incidents block deletion |
| GET | P/services/:serviceId/analytics | Full impact result, service, recent activity and incident history |

Project and service names allow 100 characters. Descriptions allow 1,200. Sort accepts name, ownerLabel, type, environment, status or updatedAt. Order is asc or desc. Search covers name, owner or technology. A creation body might look like this.

```json
{
  "graphRevision": 0,
  "name": "Billing",
  "ownerLabel": "Payments team",
  "type": "API",
  "environment": "Staging",
  "status": "Unknown",
  "technologies": ["Node.js"],
  "description": "Payment processing",
  "repositoryUrl": ""
}
```

Required configuration includes name, ownerLabel (up to 100 characters), type and environment. Types include Frontend, API, Worker, Database, Queue and Other. Environments include Production, Staging and Development. Status accepts Unknown (default), Operational, Degraded or Down. Store up to 20 technology strings of 60 characters. Repository URLs are optional HTTPS links up to 500 characters without embedded credentials.

## Graph

| Method | Route | Body or response |
| --- | --- | --- |
| GET | P/graph | Complete snapshot independent of list pagination |
| PATCH | P/graph/positions | graphRevision and positions, an array of {serviceId,x,y}. Each ID once, finite coordinates within ±100000 |
| POST | P/dependencies | graphRevision, sourceServiceId and targetServiceId. Source depends on target |
| DELETE | P/dependencies/:dependencyId | graphRevision |
| GET | P/cycles | components, serviceIds, edgeIds and graphRevision |
| GET | P/impact/:serviceId | Reverse traversal of saved graph |
| POST | P/simulations | serviceId only. Read-only preview |

Impact returns source, affected (id and distance), predecessors, unaffected IDs, direct, indirect, total, percentage, risk, dependencies, dependents, cycles and graphRevision. Use the matching graph to look up labels and owners. Starting at an affected ID, follow predecessors until reaching source. Each step is an original dependency edge.

## Incidents, analytics and inbox

| Method | Route | Inputs |
| --- | --- | --- |
| GET | /incidents | projectId required. Optional page, limit, serviceId, severity, status and search over full ID, service snapshot, title or reason |
| POST | /incidents | projectId, serviceId, title (1–140), reason (1–3000), severity (Warning, High or Critical) |
| GET | /incidents/:id | Full incident, service snapshot and timeline |
| PATCH | /incidents/:id/acknowledge | Empty object. Open only |
| PATCH | /incidents/:id/resolve | resolutionNotes (1–3000). Open or Acknowledged only |
| GET | /dashboard/overview | projectId and optional range |
| GET | /dashboard/analytics | Same data as overview. Analytics displays the complete ranking |
| GET | /dashboard/activity | projectId, optional range, page and limit |
| GET | /notifications | projectId, page and limit. Includes unread count |
| PATCH | /notifications/:id/read | Empty object |
| PATCH | /notifications/read-all | projectId |

Range accepts 1h, 24h, 7d (default) or 30d. Dates are ISO timestamps. Duration fields are milliseconds. The dashboard supplies totals, distribution, ranking, cycles, current incident counts, historical trend buckets, mttrMs, recent records, graphRevision and updatedAt. Each trend timestamp marks the start of a rolling interval. Resolution statistics use resolvedAt. Empty duration samples yield null.
