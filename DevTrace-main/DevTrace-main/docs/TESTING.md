# Verification report

## Executed locally

Windows, Node 25.2.1, npm 11.6.2 and MongoDB 8.2.11. Verification used a temporary mongod for each integration or browser suite, a randomly generated test JWT secret, and disposable users. The local development database was kept separate.

| Check | Observed result |
| --- | --- |
| Root clean dependency install | Passed. npm ci installed the workspaces and npm audit reported zero known findings with this lockfile |
| Jest graph tests | 12 passed |
| Jest and Supertest API tests | 18 passed |
| Vitest and React Testing Library | 12 passed |
| Vite production build | Passed. Generated frontend/dist with separate graph and chart bundles |
| Chrome end-to-end workflow | Passed at 1440 × 940 and 390 × 844 viewport sizes |
| Development startup | Local MongoDB ping returned ok. Frontend HTTP 200 and /api/health ready |
| Production settings smoke check | Passed against temporary MongoDB with NODE_ENV=production. Verified credentialed preflight, HTTP-only Secure host cookie, SameSite=Lax, profile lookup and bcrypt cost 12 |
| Submission checks | Prettier passed. Local documentation links resolved. Parsed the collection and checked request body and script syntax for 38 requests |

The test server deliberately disconnects MongoDB at the end of the API suite. Two structured 503 error entries on stderr are expected. Test status is determined by the assertion summaries and command exit codes.

## Reproduce

```sh
npm ci
npm test
npm test -w backend
npm test -w frontend
npm run build
npm run test:browser
npm audit
```

The root test command already includes both workspaces. The separate commands are useful when iterating. The browser check requires installed Google Chrome. Set BROWSER_CHANNEL=msedge for an installed Edge channel if needed. Run `npm run test:browser -- --screenshots` to regenerate the screenshots from the test account. Browser fixtures are restricted to the isolated test launcher. The browser run uses a same-origin build, a local Express host and an ephemeral MongoDB port. The API suite uses a Jest host environment for MongoDB and Express to avoid a client metadata handshake problem observed inside the test VM.

## Coverage

- **Graph** — Direction, empty and isolated vertices, branching, stable diamond ties, shortcuts, multiple strongly connected groups, excluded bridge edges, source exclusion, ranking and exact risk boundaries.
- **API** — Signup, login, logout, expired token, cookie and header requirements, hostile origin, password rotation, account separation, name uniqueness, malformed data, unsupported links, payload sizes, graph and account limits, pagination, status updates and notifications.
- **Persistence and concurrency** — Simultaneous position writes admit one revision. Duplicate active incidents admit one creation. Concurrent quota checks, incident creation against deletion, invalid transitions, timeline entries, duration, retained snapshots and cleanup are verified. Date-window checks distinguish creation and resolution.
- **UI** — Escaped labels, password visibility, time advancement and freeze, shortest paths, placement, project and revision invalidation, late response cancellation and local reset.
- **Service drafts** — [Four component tests](../frontend/src/pages/Services.test.jsx) cover merging unrelated fields, resolving overlapping edits, retaining copyable drafts after deletion and detecting a new name collision. The [Chrome workflow](../scripts/browser.mjs) changes a service through the API while its editor is open, refreshes the graph and checks both edits in MongoDB. A second write races the browser save to trigger HTTP 409. The check verifies that the remote value survives until the user explicitly keeps and saves the local edit.
- **Browser** — Registration, create project and service, populate evaluation data using the API, create an edge by form, drag a node and read back its position, reset layout, run Payments, switch to the list, compare graph, incidents and notifications after reset, acknowledge and resolve, inspect desktop and mobile views, change theme and switch projects. Subsequent checks edit and delete resources, log out and sign in again.

## Manual acceptance walkthrough

1. Start locally with `npm run local`. Sign up with a new email. Confirm a clean empty state. Try a second project named with only changes to capitalization and surrounding spaces.
2. Add the seven services and directed edges in the [README](../README.md). Filter the catalog. Move a node and reload. Zoom and pan. Tab through the relationship form. Compare map and list.
3. Select Payments. Expect Orders at distance one, API Gateway at two and Frontend at three. Expect Inventory, Database and Auth unaffected, with Payments separate. Three of six is 50% and High. Expand Frontend and check arrow direction. Run and reset the simulation. Compare the original recorded statuses and incident history.
4. Add Payments → Orders to make a cycle. Verify only the two services and their internal edges are marked. Remove the edge. Edit the owner of the same service in two tabs. Save the first, then click **Refresh** in the second. Verify that the draft is visible and **Save changes** is disabled. Choose **Use saved** followed by **Update draft** to accept the first tab’s value, or **Keep my remaining edits** to retain your own. Review the result before saving.
5. Report a service incident. Confirm duplicate creation and service deletion are blocked. Acknowledge and resolve with notes. Wait to see the duration freeze. Open and resolve another incident directly. Delete the service and confirm resolved names survive.
6. Check the four historical ranges, the current distribution and unique ranking. Turn notifications off and change a service to Down. Review activity, unread state and default project selection after login.
7. Sign in as a second account in an isolated browser profile and verify the first account’s data is inaccessible. Review the [Postman guide](API.md) for additional checks. Use a disposable account for collection cleanup.
8. Check mobile navigation, light mode, keyboard focus, Escape in dialogs, responsive tables, browser back and a direct page reload.

## Scope

See [GitHub Actions](https://github.com/sanket9241/DevTrace/actions) for the hosted workflow results. The local checks did not exercise hosted cookie forwarding, Atlas provisioning or the Postman desktop runner. The automated browser test uses a Chrome viewport. No physical phone test, load test, formal accessibility audit or independent security assessment was performed. See [known limitations](KNOWN_LIMITATIONS.md).
