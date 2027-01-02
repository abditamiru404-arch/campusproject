# Backend

Express 5 REST API for the Haramaya University SIS. Local development, tests, and deployments use MySQL-compatible servers.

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

The example enables `LOCAL_DEV_DISABLE_RATE_LIMITS=true` for local page reloads
and API checks. This setting only skips the API and login limits outside
production; production always keeps both limits enabled.

Important settings include:

- `PORT`, `JWT_SECRET`, and optional `CLIENT_ORIGINS`.
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` for MySQL.
- MySQL TLS settings when required by the database provider.
- `EMAIL_USER` and `EMAIL_PASS` for password-reset email delivery.

Do not commit `.env` or real credentials.

## Run locally

### Local MySQL-compatible server

Use a local MySQL server on either operating system. XAMPP on Windows includes MariaDB, which works with this app's MySQL driver.

**Windows with XAMPP**

1. Install XAMPP and start **MySQL** in the XAMPP Control Panel.
2. Open `http://localhost/phpmyadmin`, select **SQL**, and run the SQL below.
3. Copy `.env.example` to `.env` with PowerShell: `Copy-Item .env.example .env`.

**Linux (Ubuntu or Debian)**

```bash
sudo apt update
sudo apt install mysql-server
sudo systemctl enable --now mysql
sudo mysql
```

At the MySQL prompt, create the development database and local user. `CREATE, DROP` permissions let the test runner create and remove uniquely named temporary databases; it never drops an existing database.

```sql
CREATE DATABASE college_erp_system_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'college_app'@'localhost' IDENTIFIED BY 'college_app_dev_password';
CREATE USER 'college_app'@'127.0.0.1' IDENTIFIED BY 'college_app_dev_password';
GRANT ALL PRIVILEGES ON college_erp_system_dev.* TO 'college_app'@'localhost';
GRANT ALL PRIVILEGES ON college_erp_system_dev.* TO 'college_app'@'127.0.0.1';
GRANT CREATE, DROP ON *.* TO 'college_app'@'localhost';
GRANT CREATE, DROP ON *.* TO 'college_app'@'127.0.0.1';
FLUSH PRIVILEGES;
```

For XAMPP, run the same SQL in phpMyAdmin’s SQL tab. XAMPP commonly uses port `3306`; if its control panel shows another port, set `DB_PORT` to that value in `.env`. The example config uses `127.0.0.1` and disables TLS for local connections.

Copy `.env.example` to `.env` on Linux with `cp .env.example .env`, then from `backend/` run:

```bash
npm install
npm run db:setup
npm run dev
```

If MySQL is hosted elsewhere, set `DB_HOST`, `DB_PORT`, database name, username, password, and TLS settings in `.env`. The same `npm run db:setup` command creates missing tables and inserts development actors and sample records. It also renames the seeded computing college to **College of Electrical and Computer Engineering**, keeping its existing IDs and codes. It is safe to rerun and preserves existing rows. `npm run db:reset:dev` drops and recreates all model tables, so use it only with a disposable development database.

The server binds to `0.0.0.0` and uses `PORT` or `5000` by default.

### Development actors

`npm run db:setup` prints the seeded usernames and shared password. The default password is `Password@123`; set `DEV_SEED_PASSWORD` in `.env` before setup to choose another. Accounts include admin, central and college registrars, department head, faculty, student, and finance roles. The detailed account list is in [TEST_ACCOUNTS.md](../docs/testing/TEST_ACCOUNTS.md). The former generic `registrar` seed account duplicated the college registrar actor, so setup removes that known seeded account and keeps the separate central and college scoped accounts.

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
npm test
```

Tests run against fresh, uniquely named MySQL databases and remove only databases created by that test process. A reachable MySQL server and permissions to create and drop databases are required.

See [VERIFICATION_REPORT.md](../docs/testing/VERIFICATION_REPORT.md) for the latest local account, route, and build check results.
