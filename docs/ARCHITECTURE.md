# System Architecture

> Developed as an academic project at Haramaya University by Mammazeyin Tadesse (0696/15), Abdi Tamiru (0012/15), Abel Asfawu (0060/15) and Leta Shambe (0667/15).

## Overview

Haramaya University SIS is a full-stack monorepo with a React single-page application and an Express REST API.

```text
React SPA
  ├── React Router + ProtectedRoute
  ├── Axios (withCredentials: true)
  └── Tailwind / shared UI components
                 |
                 | HTTPS / JSON / HttpOnly session cookie
                 v
Express API
  ├── security and request middleware
  ├── authentication and scope middleware
  ├── routes -> controllers -> services / Sequelize models
  └── PDF, upload, and email integrations
                 |
                 v
Relational database (MySQL-compatible servers for development, tests, and deployments)
```

## Backend

`backend/app.js` is the entry point. The request pipeline includes request correlation, Helmet, compression, Morgan, CORS, JSON and cookie parsing, response timing, safe error responses, rate limiting, route handlers, and terminal 404/error handlers.

The main layers are:

| Layer | Location | Responsibility |
| --- | --- | --- |
| Routes | `backend/src/routes/` | Map HTTP methods and paths to middleware and controllers. |
| Controllers | `backend/src/controllers/` | Validate requests, enforce workflow rules, use transactions, and return responses. |
| Middleware | `backend/src/middleware/` | Authenticate sessions, enforce roles and scopes, validate payloads, and sanitize errors. |
| Services | `backend/src/services/` | Reuse domain logic such as enrollment, teaching, hierarchy, fees, and email. |
| Models | `backend/src/model/` and `backend/src/models/` | Define Sequelize models and associations. |
| Migrations | `backend/src/migrations/` | Define the versioned database schema. |

### Authentication and authorization

- Login verifies the username and bcrypt password hash.
- A signed JWT is issued as the `token` HttpOnly cookie.
- `authMiddleware` reads that cookie; bearer tokens are not accepted as an application session.
- `scopeMiddleware` provides canonical role checks plus college, department, instructor, and student-self scope checks.
- Password-reset cookies are separate, short-lived, and cleared after use.

### Database

The project contains both the original `src/model` tree and the newer `src/models` tree used by the SIS services. Migrations live in `src/migrations`. All environments use MySQL-compatible servers; XAMPP MariaDB works for local Windows development.

See [Database Design, Architecture & Normalization](DATABASE.md) for the entity-relationship diagram, 1NF/2NF/3NF normalization breakdown, and table inventory.

### Integrations

- **Multer** handles profile and learning-material uploads.
- Only `/uploads/profiles` is exposed as static files, and it requires authentication. Learning-material downloads go through the authorized controller.
- **PDFKit** generates server-side fee receipts.
- **Nodemailer** sends password-reset email when email settings are configured; delivery failures are handled without logging credentials.
- **React PDF utilities** (`jsPDF` and `html2canvas`) support client-side documents such as hall tickets.

## Frontend

`frontend/src/App.jsx` defines public, shared, and role-protected routes. Page modules are lazy-loaded where appropriate.

- `frontend/src/api/axios.js` is the shared HTTP client. It uses a relative base URL by default, sends credentials, adds request correlation IDs, and maps failures to safe user messages.
- `frontend/src/routes/ProtectedRoute.jsx` verifies `/api/auth/me` before rendering protected content.
- `frontend/src/utils/roles.js` and `frontend/src/utils/auth.js` normalize role aliases and keep non-sensitive profile data out of persistent credential storage.
- `frontend/vite.config.js` supports the development API proxy and hosted preview hosts.

The frontend has shared layout, table, form, confirmation, toast, and state components under `frontend/src/ui` and `frontend/src/Components`.

## Security boundaries

1. The API authenticates every protected request.
2. The API enforces role and record scope; hiding a frontend action is only convenience.
3. College registrars are restricted to their assigned college, and department heads to their assigned department.
4. Students can access only their own self-service records.
5. Technical database, driver, and stack details are not returned to clients.
