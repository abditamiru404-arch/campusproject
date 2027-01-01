# Technical Guide

## Stack and runtime

| Area | Technology |
| --- | --- |
| Frontend | React 19, Vite 7, React Router 7, Axios, Tailwind CSS 3 |
| Backend | Node.js, Express 5, Sequelize 6, Zod |
| Database | MySQL 8+ for shared deployments; SQLite for local development and tests |
| Authentication | bcrypt password hashes and JWT in an HttpOnly cookie |
| Documents and files | PDFKit, jsPDF, html2canvas, and Multer |
| Email | Nodemailer for password-reset delivery when configured |

Use Node.js 20.19+ or 22.12+ for the current frontend toolchain.

## Request flow

```text
Browser
  -> Axios / fetch with credentials
  -> Express middleware
  -> authMiddleware and route/scope guards
  -> route controller
  -> service / Sequelize model
  -> JSON response or document
```

`backend/app.js` registers the API mounts. Route modules are in `backend/src/routes`; controllers are in `backend/src/controllers`.

## Authentication and errors

- `POST /api/auth/login` creates the session cookie.
- `GET /api/auth/me` returns the current verified profile.
- `POST /api/auth/logout` clears the session cookie.
- Password reset uses `/reset-password/send-otp` and `/reset-password/verify-otp`.
- Protected API requests require the `token` cookie. Bearer tokens are not accepted.
- Validation failures use structured field errors. Unexpected server failures are sanitized before they reach the browser.
- Axios maps network, authentication, validation, and server failures to readable messages without exposing SQL or stack traces.

## Database organization

- `backend/src/model/`: original models and associations.
- `backend/src/models/`: newer SIS models used by services and tests.
- `backend/src/migrations/`: versioned schema migrations.
- `backend/src/config/db.js`: dialect, connection, SQLite storage, pooling, and optional MySQL TLS configuration.

MySQL environment settings are documented in `backend/.env.example`. SQLite is selected with `DB_DIALECT=sqlite` and an optional `DB_STORAGE` path.

## Frontend integration

`frontend/src/api/axios.js` uses `VITE_API_BASE_URL` when an absolute API origin is required. By default it uses relative URLs.

For local development, set:

```dotenv
VITE_DEV_API_PROXY_TARGET=http://localhost:5000
```

The Vite proxy forwards `/api` and `/uploads` to the backend. Set `VITE_DEV_PORT` to change the Vite listener port; proxied requests use the backend's default local allowlisted origin. In production, use a same-origin deployment or configure both the frontend API URL and backend CORS allowlist.

The frontend stores only non-sensitive profile fields for UI convenience. It removes legacy token keys and does not persist the JWT.

## Setup

### Backend

```bash
cd backend
npm install
cp .env.example .env
# Edit .env with the desired database and JWT settings.
```

SQLite development:

```bash
npm run db:sqlite
npm run start:sqlite
```

MySQL:

```bash
npx sequelize-cli db:migrate
npm start
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
# Set VITE_DEV_API_PROXY_TARGET for local proxying, if needed.
npm run dev
```

## Verification

```bash
cd backend
npm run test:sqlite

cd ../frontend
npm test
npm run verify
```

The backend SQLite command uses an isolated test database. The frontend `verify` script includes lint, API/UI route checks, authentication tests, cost-sharing tests, API-error tests, actor tests, render smoke tests, and a production build.

Live MySQL and browser checks should be performed in the target deployment environment; mocked controller tests alone do not prove schema, cookie, or browser compatibility.
