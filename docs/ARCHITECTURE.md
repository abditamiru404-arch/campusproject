# System Architecture — Haramaya University SIS

## 1. Architectural Overview

The **Haramaya University SIS** is a decoupled **full-stack monorepo** built with a **Client–Server REST API architecture**:

- **Frontend (`frontend/`)**: Single-Page Application (SPA) built with **React 19**, **Vite 7**, **React Router v7**, and **Tailwind CSS v3**.
- **Backend (`backend/`)**: RESTful API server built with **Node.js (ESM)**, **Express v5**, and **Sequelize ORM v6**.
- **Database**: Relational **MySQL 8.0+** database with **32 models** and **32 versioned migrations**.
- **Authentication**: Stateless **JWT** tokens delivered via **HTTP-only cookies** (`withCredentials: true`) with Bearer header fallback.

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 19 + Vite 7)"]
        UI["68 Lazy-Loaded Pages\n(Admin / Faculty / Student / Public)"]
        Ctx["Context Providers\n(Theme, Sidebar, Toast, Confirm)"]
        Router["ProtectedRoute + React Router v7"]
        Axios["Axios Instance\n(withCredentials: true)"]
        PDF_C["Client PDF (jsPDF + html2canvas)"]
        UI --> Ctx
        UI --> Router
        UI --> Axios
        UI --> PDF_C
    end

    subgraph Server["Backend API (Node.js + Express v5)"]
        Sec["Helmet + Compression + Morgan + CORS"]
        Rate["Rate Limiter\n(apiLimiter / loginLimiter)"]
        AuthMW["Auth & Role Middleware\n(JWT + Admin/Faculty Guards)"]
        FlagMW["Feature Flag Middleware\n(Runtime DB Toggle)"]
        Routes["28 Route Modules (/api/*)"]
        Ctrl["28 Controllers"]
        Svc["7 Services\n(Timetable, IDs, Fees, Email)"]
        PDF_S["Server PDF (PDFKit)"]
        Sec --> Rate --> AuthMW --> FlagMW --> Routes --> Ctrl --> Svc
        Ctrl --> PDF_S
    end

    subgraph DB["MySQL Database"]
        ORM["Sequelize ORM (Pool: max 15, min 2)"]
        Tables["32 Relational Tables"]
        ORM --> Tables
    end

    Axios -- "HTTPS / JSON + HTTP-only Cookie" --> Sec
    Ctrl --> ORM
```

---

## 2. Backend Architecture (`backend/`)

### 2.1 Entry Point & Middleware Pipeline ([`backend/app.js`](../backend/app.js))
Requests pass through a layered middleware pipeline in the following order:
1. **`helmet`** (`crossOriginResourcePolicy: "cross-origin"`): Sets HTTP security headers while allowing static `/uploads` assets to load from the frontend origin.
2. **`compression`**: Gzip/deflate compresses JSON API responses.
3. **`morgan`**: HTTP request logging (`combined` in production, `dev` in development).
4. **`cors`**: Whitelists `localhost:5173`, `127.0.0.1:5173`, and `SERVER_IP:5173` with `credentials: true`.
5. **`express.json()` & `cookieParser()`**: Parses JSON payloads and cookies.
6. **`express.static("uploads")`**: Serves profile pictures and learning materials at `/uploads`.
7. **`responseTimeLogger`**: Measures and logs endpoint response latency.
8. **`apiLimiter`**: Protects `/api/*` endpoints (500 requests / 15 minutes per IP; `loginLimiter` enforces 5 attempts / 15 minutes).
9. **Route-Level Guards**:
   - `authMiddleware`: Verifies JWT from `req.cookies.token` or `Authorization: Bearer <token>`.
   - `adminMiddleware` / `adminOrFacultyMiddleware`: Enforces Role-Based Access Control (RBAC).
   - `featureGuard(featureKey)`: Checks `FeatureFlag` in MySQL to enable/disable modules at runtime.

### 2.2 Layer Responsibilities
- **Routes (`backend/src/routes/` — 28 files)**: Map HTTP verbs and paths to middleware and controller handlers.
- **Controllers (`backend/src/controllers/` — 28 files)**: Handle request validation, database transactions (`sequelize.transaction()`), business rules, and HTTP responses.
- **Services (`backend/src/services/` — 7 files)**: Encapsulate reusable domain logic (`generateTimeTable.js`, `generateEnrollmentId.js`, `generateFacultyId.js`, `generateClasses.js`, `assignStudentFeesService.js`, `academicYear.js`, `sendEmail.js`).
- **Models & Migrations (`backend/src/model/` & `backend/src/migrations/` — 32 each)**: Define schema, constraints, and associations in [`model/index.js`](../backend/src/model/index.js).

---

## 3. Database Architecture (32 Models)

The relational schema is organized into five core domains:

| Domain | Models / Tables |
|--------|-----------------|
| **Identity & RBAC** | `Role`, `User`, `Admin`, `Faculty`, `Student`, `StudentPersonalDetails`, `EmployeePersonalDetails` |
| **Academic Structure** | `Department`, `Course`, `Class`, `Subject`, `SubjectComponent`, `Timetable`, `SessionPlanning`, `LearningMaterial` |
| **Attendance & Evaluation** | `Attendance`, `Exam`, `ExamTimetable`, `StudentMarks`, `SubjectResult`, `SemesterResult`, `Result`, `Backlog`, `BacklogAttempt` |
| **Finance** | `FeeStructure`, `StudentFee`, `FeePayment` |
| **Governance & Engagement** | `Notification`, `Event`, `Feedback`, `FeatureFlag` |

Connection pooling is configured in [`backend/src/config/db.js`](../backend/src/config/db.js) (`max: 15`, `min: 2`, `acquire: 30000ms`, `idle: 10000ms`).

---

## 4. Frontend Architecture (`frontend/`)

### 4.1 Routing & Code Splitting ([`frontend/src/App.jsx`](../frontend/src/App.jsx))
- Uses `createBrowserRouter` with `React.lazy()` + `Suspense` across **68 page components** (`frontend/src/Pages/`).
- Routes are partitioned by role:
  - **Public**: Home, Login, Register, Forgot Password, About Us, Know More.
  - **Admin (`/admin/Dashboard/*`)**: User/academic management, exam & result generation, fee structures & payments, reports, feature flags.
  - **Faculty (`/faculty/dashboard/*`)**: Attendance marking/updating, session planning, marks entry, learning materials, feedback view.
  - **Student (`/student/dashboard/*`)**: Timetable, attendance report, exam results, hall ticket PDF, fee receipt PDF, learning materials, feedback submission.
- [`ProtectedRoute.jsx`](../frontend/src/routes/ProtectedRoute.jsx) enforces client-side role checks and redirects unauthorized users to `/LoginPage` or `/unauthorized`.

### 4.2 Build & Performance Optimization ([`frontend/vite.config.js`](../frontend/vite.config.js))
- **Vendor Chunk Splitting**: `manualChunks` isolates `react-vendor` (`react`, `react-dom`, `react-router-dom`), `ui-vendor` (`framer-motion`, `lucide-react`), and `pdf-vendor` (`jspdf`, `html2canvas`) so heavy libraries are cached independently and loaded only when needed.
- **Centralized API Client** ([`frontend/src/api/axios.js`](../frontend/src/api/axios.js)): Configured with `VITE_API_BASE_URL` and `withCredentials: true`.
- **UI System**: Shared layout shell (`NavbarDashboard`, `SideBarDashboard`, `MainPanelDashboard`) driven by [`sidebarNavigation.js`](../frontend/src/config/sidebarNavigation.js) and global contexts (`ThemeContext`, `SidebarContext`, `ToastContext`, `ConfirmContext`).
