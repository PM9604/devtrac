# DevTrace development log — Code0

I used the [Code0 (CodeZero) extension for VS Code](https://marketplace.visualstudio.com/items?itemName=frigga.code0) with OpenRouter to review three parts of DevTrace. For each review, I asked Code0 to explain the implementation and suggest a way to test it without modifying any files. I then ran the relevant test suite myself. Codex also helped with implementation and test development.

## 1. Keeping a service draft when another tab saves changes

**Question**

If I edit a service owner and another tab updates the service status, can I keep both changes?

**How Code0 helped**

Code0 traced the [service editor](frontend/src/pages/Services.jsx#L135-L177) through three versions of the service. The snapshot holds the original values, the draft holds the local edits, and the latest project data shows what was saved elsewhere. A change in `graphRevision` blocks saving until the user reviews the update. Code0 also suggested checking what happens if the other tab deletes the service.

**What I verified**

I ran the [four editor tests](frontend/src/pages/Services.test.jsx#L40-L99). One test changes the owner to `Checkout` and the technology list locally, then receives a new status of `Degraded`. The test checks that an early submit sends no request. After **Update draft**, the save includes the local edits, the new status and revision 5.

**Outcome**

All **4 tests passed**. They also covered choosing between conflicting values, copying an unsaved draft after deletion and detecting a duplicate name when adding a service.

Code0 suggested reloading the page as a way to simulate another tab’s update. The distinction matters here. The tests refresh project data while the editor stays open. A full browser reload or leaving the editor clears the in-memory draft, as described in [known limitations](docs/KNOWN_LIMITATIONS.md).

## 2. Counting a service once when two dependency paths reach it

**Question**

If a service depends on a failing component through two different paths, should it contribute twice to the impact score?

**How Code0 helped**

Code0 walked through the [reverse breadth-first search](backend/src/graph/analysis.js#L23-L50). The traversal follows incoming edges to find dependents. It records a service’s distance before adding it to the queue. A second path to that service hits the `distance.has` check and skips it. The predecessor map keeps one shortest path for display.

**What I verified**

I ran the [graph tests](backend/tests/graph.test.js), including the [diamond case](backend/tests/graph.test.js#L23-L40). In DevTrace, an arrow points from a service to its dependency. Both paths below start at A and end at D.

```text
A → B → D
A → C → D
```

**Outcome**

All **12 tests passed**. When D is the source, B and C are direct dependents. A is indirect and appears once, giving three affected services. The isolated service E remains unaffected. The suite also checked cycles, shortest paths and risk thresholds.

## 3. Preventing two active incidents for one service

**Question**

What happens if two reports arrive at the same time, and can the team open a new report after resolution?

**How Code0 helped**

Code0 identified the [partial unique index](backend/src/models/index.js#L86-L89) and the [resolution update](backend/src/services/incidents.js#L40-L56). MongoDB enforces uniqueness for each user, project and service while `isActive` is true. The [API error handler](backend/src/utils/http.js#L18-L31) maps a duplicate key to HTTP 409. Resolution sets `isActive` to false and appends a timeline event, keeping the earlier record available.

**What I verified**

I ran the [database-backed API tests](backend/tests/api.test.js). The [concurrency test](backend/tests/api.test.js#L223-L241) sends two reports for Payments at the same time and checks the index in MongoDB. The [lifecycle test](backend/tests/api.test.js#L242-L253) checks the timeline and elapsed time. A [follow-up test](backend/tests/api.test.js#L282-L297) submits another report for Payments after resolution.

**Outcome**

All **18 API tests passed**. One simultaneous request returned HTTP 201 Created and the other returned HTTP 409 Conflict. The timeline recorded Open → Acknowledged → Resolved. A new report for the same service then returned HTTP 201.

## Reproduce the checks

After [installing the project](README.md#quick-start), run these commands from the repository root. I used `npm.cmd` on Windows.

```powershell
npm.cmd test -w frontend -- src/pages/Services.test.jsx
npm.cmd test -w backend -- --runTestsByPath tests/graph.test.js
npm.cmd test -w backend -- --runTestsByPath tests/api.test.js
```

On macOS or Linux, use `npm` in place of `npm.cmd`. The [database outage test](backend/tests/api.test.js#L362-L366) deliberately disconnects MongoDB and expects two HTTP 503 responses.

These three files account for **34 of the 42 tests** in the [full test suite](docs/TESTING.md).
