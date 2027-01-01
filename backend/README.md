# Backend

Express 5 REST API for the Haramaya University SIS. It uses Sequelize with MySQL in shared deployments and SQLite for local development and isolated tests.

## Structure

- `app.js`: middleware, route registration, health check, and server startup.
- `src/routes/`: HTTP route modules.
- `src/controllers/`: request handlers and workflow logic.
- `src/middleware/`: authentication, scope/role guards, validation, rate limiting, and error handling.
- `src/model/` and `src/models/`: Sequelize model trees.
- `src/services/`: reusable domain services.
- `src/migrations/`: versioned schema migrations.
- `tests/`: backend regression tests.

## Configuration

Copy `.env.example` to `.env` and edit the values locally.

Important settings include:

- `PORT`, `JWT_SECRET`, and optional `CLIENT_ORIGINS`.
- `DB_DIALECT`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` for MySQL.
- `DB_DIALECT=sqlite` and `DB_STORAGE` for SQLite.
- MySQL TLS settings when required by the database provider.
- `EMAIL_USER` and `EMAIL_PASS` for password-reset email delivery.

Do not commit `.env` or real credentials.

## Run locally

### SQLite

```bash
npm install
npm run db:sqlite
npm run start:sqlite
```

The seeder creates development schema and accounts. Use `npm run db:sqlite:reset` only on a disposable development database.

### MySQL

```bash
npm install
# Configure backend/.env first.
npx sequelize-cli db:migrate
npm start
```

The server binds to `0.0.0.0` and uses `PORT` or `5000` by default.

## API organization

Route groups cover authentication, password reset, users and profiles, academic hierarchy, sections and enrollment, attendance, session planning, exams and marks, results and backlogs, fees and receipts, cost sharing, reports, notifications, events, feedback, learning materials, feature flags, and governance workspaces.

See [the feature reference](../docs/FEATURES_MODULES.md) for prefixes and [the architecture guide](../docs/ARCHITECTURE.md) for the request flow.

## Security behavior

- Sessions use the HttpOnly `token` cookie; bearer tokens are not accepted.
- Role and record scope are enforced by the backend.
- Password-reset cookies are cleared after use.
- API errors are sanitized before being returned to clients.
- Only authenticated profile uploads are served statically; learning-material files require an authorized download request.

## Tests

```bash
npm run test:sqlite
```

This runs the backend suite against an isolated SQLite database. A default `npm test` uses the configured database dialect and therefore requires a reachable MySQL instance when MySQL is configured.
