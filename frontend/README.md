# Frontend

React 19 single-page application for the Haramaya University SIS, built with Vite, React Router, Axios, and Tailwind CSS.

## Structure

- `src/App.jsx`: public, shared, and role-protected route trees.
- `src/Pages/`: page modules for public, admin, registrar, department-head, faculty, student, and finance workflows.
- `src/api/`: shared Axios client and API-specific clients.
- `src/routes/`: session-verifying protected route guard.
- `src/Components/` and `src/ui/`: layout, table, form, dialog, toast, and other shared UI.
- `src/context/`: theme, sidebar, toast, confirmation, and related UI state.
- `src/utils/`: session storage, role normalization, and API-error handling.
- `scripts/`: route, render, authentication, cost-sharing, API-error, and actor checks.

## Configuration

Copy `.env.example` to `.env`.

- Leave `VITE_API_BASE_URL` empty for same-origin API requests.
- The example `.env` sets `VITE_DEV_API_PROXY_TARGET=http://127.0.0.1:5000`, which proxies `/api` and `/uploads` through Vite during development.
- Optionally set `VITE_DEV_PORT` (default `5173`) to change the Vite listener port; proxied requests use the backend's local allowlisted origin.
- Configure backend CORS origins when using an absolute, cross-origin API URL.

## Run

```bash
npm install
npm run dev
```

The development server listens on port `5173` and permits the configured local and hosted-preview hosts. Create a production bundle with:

```bash
npm run build
```

## API and session behavior

The shared Axios client sends credentials and uses relative URLs by default. Authentication is cookie-based; the frontend does not store or send a bearer token. `ProtectedRoute` verifies `/api/auth/me` before rendering protected pages, while the backend remains responsible for authorization.

Only non-sensitive profile fields are kept for UI convenience. Legacy token keys are removed.

## Checks

```bash
npm test
npm run verify
```

`npm test` runs authentication, cost-sharing, API-error, and actor-routing checks. `npm run verify` also runs lint, route auditing, render smoke tests, and the production build.

See [the test account guide](../docs/testing/TEST_ACCOUNTS.md) for local evaluation accounts.
