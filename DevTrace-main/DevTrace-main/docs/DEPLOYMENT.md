# Deployment and publication

The [source repository](https://github.com/sanket9241/DevTrace) includes a GitHub Actions workflow. Publishing the source does not deploy the application. Use separate staging data and credentials. The recommended public arrangement is one HTTPS web origin with a reverse proxy from /api to the Node service.

## 1. Prepare the GitHub submission

From the root, run the checks described in [TESTING.md](TESTING.md). Review the license, the local Git author identity and the Code0 evidence. Verify no secrets, local database files, node_modules or dist artifacts are staged.

```sh
git status --short
git add .github .gitignore .prettierrc LICENSE README.md backend docs frontend package.json package-lock.json screenshots scripts
git diff --cached --check
git diff --cached --stat
git diff --cached --name-only
```

Inspect the staged contents and confirm the destination with `git remote -v`. When publishing a separate copy, create a blank repository and set its remote before pushing.

```sh
git commit -m "feat: implement DevTrace dependency analysis and incident tracking"
git push -u origin main
```

The workflow in .github/workflows/ci.yml uses Node 24, npm ci, both test suites, a production build and a production dependency audit. No database credentials are required for CI. Check the actual run in GitHub Actions.

## 2. Prepare MongoDB Atlas

Create a dedicated database user with access to the application database and allow connections from the API service's egress addresses. Use a restricted IP access list or private networking. See [Atlas connection prerequisites](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/). Copy the Node connection string into the host’s secret configuration as MONGODB_URI. Include a database name. Encode credential characters appropriately. Never paste the URI in the browser project.

## 3. Configure the API on Render

1. Reserve the final Vercel web domain or your custom domain. Use its exact origin for CLIENT_URL.
2. Follow [Render web service setup](https://render.com/docs/web-services). Connect the approved repository and keep the root at the repository root so the workspace lockfile is available. Use a Node runtime compatible with Node 24. Build with `npm ci --omit=dev --workspace=backend`. Start with `npm start`. The server listens on the host's PORT.
3. Supply NODE_ENV=production, MONGODB_URI, a new JWT_SECRET, JWT_EXPIRES_IN=1d and CLIENT_URL. Generate a long random secret with a password manager. Keep it in the hosting secret store. Configure graph limits as described in the README. Do not copy development secrets.
4. Set TRUST_PROXY_HOPS only after checking your exact proxy chain, including direct access to the API. The default trusts no forwarded addresses. A wrong hop count can combine users into one limit or allow spoofed client addresses. Restrict direct traffic where possible. Keep per-user analysis throttling enabled.
5. Set the health path to /api/health. Confirm a 200 ready response before connecting the web client. Database connection and index creation must succeed first. Check the provider's outbound network access and database permissions if startup fails.

## 4. Configure Vercel

Import the same repository, select frontend as the web project directory and enable access to workspace files outside that directory. Install from the monorepo root with `cd .. && npm ci --include=dev` when overriding Vercel's install command. Use Vite, build command `npm run build` from frontend, output directory dist and VITE_API_URL=/api. A Vite variable is baked into the build. Rebuild after changes.

The included frontend/vercel.json handles React Router history fallback. **Before deploying with a separate backend**, add an external API rewrite ahead of that fallback. Replace API_HOST with the actual HTTPS backend hostname. The checked-in file deliberately contains no invented host. See [Vercel rewrites](https://vercel.com/docs/routing/rewrites).

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://API_HOST/api/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

The browser must see the frontend origin for both pages and API requests. Forward Origin, Cookie, Set-Cookie and X-DevTrace unchanged. Do not cache API responses. Keep the production cookie Secure, HTTP-only, Path=/, domain-free and SameSite=Lax. Cross-site requests directly between unrelated provider domains may lose cookies. A same-site custom web/API domain pair is an alternative if VITE_API_URL points to the API and CLIENT_URL still exactly matches the web origin. Do not enable wildcard credentialed CORS.

## 5. Verify and operate

- Check /api/health on both the backend and the public web origin. Inspect JSON and confirm refresh of /services and /map loads the SPA.
- Register a staging account. Verify the secure cookie and credentialed /api/auth/me. Try expired sessions, another account's ID and conflicting revisions. Check logout revocation.
- Create a small project, persist a position, reload, simulate a failure and compare health and incident count. Complete a real test incident in staging. Verify settings, notifications and history.
- Check sanitized logs and configure monitoring, backups, retention and alerts externally. Review dependency limits and run load checks at the intended size before public rollout.
- Analysis runs on demand on the API. There is no offline copy or background monitoring. [Render's free service limitations](https://render.com/docs/free) include idle spin-down. A cold start can exceed the 20-second client timeout. Check readiness and refresh before repeating any write. Choose an always-on instance if consistent latency is required.
- Retain a known working release. Roll back both applications together if their API contracts diverge. Back up MongoDB before any future destructive migrations. Rotate exposed secrets and invalidate compromised sessions.
