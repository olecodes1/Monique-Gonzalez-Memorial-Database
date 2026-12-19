# Monique Gonzalez Memorial System — React + Vercel Migration Design & Build Plan

**Version:** 1.0
**Date:** December 2026
**Status:** Planning (current app is PHP 8 + MySQL, server-rendered)
**Supersedes (for the new stack):** `PROJECT_PLAN.md` (kept as the original PHP specification)

---

## 1. Project Context

### 1.1 What this project is

The **Monique Gonzalez Memorial System** is an admin tool for the 19th Episcopal District of the AME Church's Young People's Division (YPD). It keeps a central record of members — living and deceased — so the annual **Monique Gonzalez Memorial Service** can be prepared from reliable data instead of scattered paper records and emails.

Core jobs of the app:

1. Keep a member registry (living baseline + deceased).
2. Let conference admins submit deceased members through one standard form.
3. Store a memorial profile for each deceased member: dates, church, funeral details, service record, official tribute.
4. Attach photos, videos, and PDF documents (funeral programme, order of service, obituary).
5. Collect text tributes from fellow members and approve them before display.
6. Produce a filtered memorial register for a memorial year and a printable booklet (HTML print → PDF).
7. Support soft delete with a recycle bin, role-based access, and an audit log.

### 1.2 Current codebase (what exists today)

| Layer | Today | Notes |
|---|---|---|
| Language | PHP 8.1+ | Plain procedural PHP, no framework |
| Database | MySQL 8 (`monique_gonzalez`) | 8 `mg_` tables, InnoDB, utf8mb4 |
| Frontend | Bootstrap 5.3 (CDN), Font Awesome 6, vanilla JS | Custom theme in `assets/css/styles.css` |
| Auth | PHP sessions (`$_SESSION`), bcrypt passwords | 3 roles + forced first-login password change |
| Storage | Local filesystem `assets/uploads/` | Profile photos, media, PDFs |
| Logs | `logs/audit.log` (JSON lines via `error_log`-style append) | Written by `includes/audit.php` |
| Export | `actions/export_memorial.php` — standalone HTML with print CSS | `window.print()` → Save as PDF |

### 1.3 File map of the PHP app

```
monique_gonzalez/
├── config.php                  App, DB, session, upload, security config
├── index.php                   Dashboard (stats + recent deceased)
├── login.php                   Login page
├── database/schema.sql         8 tables + seed conferences + seed superadmin
├── includes/
│   ├── bootstrap.php           Config → errors → session → PDO → helpers
│   ├── db.php                  PDO factory (prepared statements only)
│   ├── auth.php                Login, logout, roles, login rate limit
│   ├── session.php             Hardened cookie/session settings + idle timeout
│   ├── validation.php          Sanitise + validate strings, ints, dates, uploads
│   ├── soft_delete.php         Soft delete + snapshot + restore + recycle listing
│   ├── pagination.php          Pagination meta + Bootstrap HTML
│   ├── url_helper.php          base_url, redirect, query builder, e() escape
│   ├── audit.php               Append JSON line to logs/audit.log
│   ├── error_handler.php       Dev/prod error and exception handler
│   ├── header.php              <head> + navbar
│   └── footer.php              Footer + scripts
├── views/                      Read pages (members, deceased, profile, gallery, tributes, reports, recycle bin, search, 500)
├── forms/                      Create/edit pages (add/edit member, mark deceased, add media/document/tribute, change password)
├── actions/                    POST/GET handlers (login, logout, CRUD, uploads, approve, restore, export, change password)
└── assets/                     styles.css, scripts.js, uploads/
```

### 1.4 Database schema (keep as-is in the new stack)

| Table | Purpose | Key points |
|---|---|---|
| `mg_conferences` | Conference registry | Seed: 12 conferences (South Africa + Lesotho, Namibia, eSwatini) |
| `mg_members` | Living + deceased members | `current_status` ENUM, `deleted_at` soft delete, `profile_photo_path` |
| `mg_deceased_details` | 1-to-1 extra data for deceased | `date_of_passing`, funeral info, `tribute_summary`, `memorial_year`, `included_in_service` ENUM(Yes/No/Pending) |
| `mg_tributes` | Tributes per member | `is_approved` flag, `deleted_at` |
| `mg_media` | Photos + videos per member | `media_type`, `category`, `file_path`, `deleted_at` |
| `mg_documents` | PDFs per member | `document_type` ENUM, `file_path`, `deleted_at` |
| `mg_users` | Admins | `role` ENUM(superadmin/conference_admin/viewer), bcrypt `password_hash`, `must_change_password`, `conference_id` scope |
| `mg_deleted_items` | Recycle bin | `entity_table`, `entity_id`, `source_path`, `data_json` snapshot, `restored_at` |

### 1.5 Roles and rules that must be preserved

| Role | Can do | Scope |
|---|---|---|
| `superadmin` | Everything: all CRUD, approve deceased records, approve/reject tributes, recycle bin restore, users, export | All conferences |
| `conference_admin` | Add/edit members and deceased details, upload media/documents, submit tributes, view own conference | Own `conference_id` only; cannot set `included_in_service` to Yes/No (forced to Pending) |
| `viewer` | Read-only: profiles, gallery, approved tributes | Only approved tributes visible |

Other rules from the current code:

- **Tributes:** superadmin tributes are auto-approved; everyone else's start pending. Only superadmin approves/rejects.
- **Deceased service status:** defaults to `Pending`. Only superadmin can set `Yes` / `No` / approve from the profile page.
- **Soft delete:** only superadmin deletes members; conference admins can remove media; restore is superadmin-only. Rows get `deleted_at` and a JSON snapshot is written to `mg_deleted_items`.
- **Login rate limit:** 5 failed attempts per 15 minutes per IP; forced password change on first login (`must_change_password`).
- **Uploads:** profile photos (jpg/png/webp, 5 MB), media (images 15 MB, videos 100 MB), PDFs (25 MB). Extension + MIME check + double-extension block + safe filename `YYYYMMDDHHiiss_<basename>_<hex>.<ext>`.
- **Audit actions:** LOGIN, LOGIN_FAILED, LOGOUT, ADD/UPDATE/DELETE member, MARK/UPDATE deceased, ADD media/document/tribute, APPROVE/REJECT tribute, RESTORE_ITEM, EXPORT_MEMORIAL, CHANGE_PASSWORD.

### 1.6 Design language (keep)

- Deep navy `#1a2a4a`, gold `#c9a84c`, warm off-white `#f5f3ef`, white cards, muted `#6b7280`, danger `#b91c1c`.
- Headings in Georgia serif; body in system-ui / Segoe UI.
- Bootstrap 5.3 grid and components; Font Awesome 6 icons.
- Print stylesheet for the booklet export (A4, cover page, grouped by conference, one entry per member).

---

## 2. Target Architecture (React + Vercel)

### 2.1 Key constraint: Vercel is serverless

The move changes three things that the PHP app relied on:

1. **No local file storage.** The filesystem of a Vercel Function is read-only and temporary. Uploads must go to object storage (**Vercel Blob**, S3, or similar).
2. **No PHP sessions or local log files.** Auth must use cookies/tokens; audit logs must go to the database (or an external log service).
3. **No long-lived DB connection pool per process.** The MySQL connection must be pooled or short-lived with a serverless-friendly driver.

### 2.2 Stack choices

| Layer | Choice | Reason |
|---|---|---|
| UI | **React 19 + TypeScript + Vite** | Fast build, simple static output, standard on Vercel |
| Routing | **React Router v7** (data router, SPA mode) | Maps cleanly to current pages/views |
| Data fetching | **TanStack Query** | Caching, loading/error states, invalidation after mutations |
| Forms + validation | **React Hook Form + Zod** | Same field rules as `validation.php`, shared between client and API |
| Styling | **Bootstrap 5.3 + existing custom CSS tokens** | Keeps the current look and speeds up porting pages; no redesign needed |
| Icons | **Font Awesome 6** (local package `@fortawesome/*` or CDN) | Replace CDN with npm packages for reliability |
| API | **Vercel Functions** under `/api` (Node.js runtime, TypeScript) | Replaces `actions/*.php` |
| Database | **Hosted MySQL 8** (e.g. PlanetScale or Aiven; any MySQL 8 with TLS) | Keeps `schema.sql` and existing data |
| DB access | **mysql2/promise** with a small query helper; optionally a pooling proxy | Serverless-friendly, parameterised queries |
| File storage | **Vercel Blob** (`@vercel/blob`) | Direct replacement for `assets/uploads/` |
| Auth | HTTP-only, Secure, SameSite=Lax session cookie holding a random session token; sessions in a new `mg_sessions` table | No PHP session available; server-side revoke and logout |
| Hashing | **bcryptjs** (cost 12) | Verifies existing `password_hash` values from PHP |
| Audit | New `mg_audit_log` table | No writable log file on Vercel |
| Rate limiting | `mg_login_attempts` table (IP + time window) | No per-process state |
| Export | A React route `/reports/export` rendered with print CSS + `window.print()` | Same approach as today, no PDF library |

> **Alternative:** switch MySQL to Postgres (Neon / Vercel Postgres) for native serverless pooling. That needs a schema rewrite (ENUM → CHECK, TIMESTAMP → timestamptz) and a data migration. Recommended only if MySQL hosting becomes a problem. See §9.

### 2.3 Proposed directory structure

```
monique_gonzalez/
├── MIGRATION_PLAN.md            ← this document
├── PROJECT_PLAN.md              ← original PHP spec (reference)
├── database/
│   ├── schema.sql               ← stays (MySQL source of truth)
│   └── migrations/
│       └── 001_react_vercel.sql ← mg_sessions, mg_audit_log, mg_login_attempts, mg_uploads (optional)
├── api/                         ← Vercel Functions (server code)
│   ├── _lib/
│   │   ├── db.ts                mysql2 pool/connection helper
│   │   ├── auth.ts              session cookie read/write, requireRole
│   │   ├── validation.ts        Zod schemas mirroring validation.php
│   │   ├── audit.ts             insert into mg_audit_log
│   │   ├── storage.ts           Vercel Blob upload/delete helpers
│   │   ├── softDelete.ts        soft delete + snapshot + restore
│   │   └── http.ts              json(), error(), method guard
│   ├── auth/
│   │   ├── login.ts             POST
│   │   ├── logout.ts            POST
│   │   └── me.ts                GET (current user)
│   ├── conferences.ts           GET
│   ├── dashboard.ts             GET (stats + recent deceased)
│   ├── search.ts                GET
│   ├── members/
│   │   ├── index.ts             GET list, POST create
│   │   ├── [id].ts              GET one, PATCH update, DELETE soft delete
│   │   └── [id]/deceased.ts     PUT save deceased details
│   ├── media/
│   │   ├── index.ts             GET list, POST upload
│   │   └── [id].ts              DELETE soft delete
│   ├── documents/
│   │   ├── index.ts             GET list, POST upload
│   │   └── [id].ts              DELETE soft delete
│   ├── tributes/
│   │   ├── index.ts             GET list, POST create
│   │   └── [id].ts              PATCH approve/reject, DELETE soft delete
│   ├── recycle-bin.ts           GET list, POST restore
│   ├── reports/
│   │   └── memorial.ts          GET report data + export data
│   └── password.ts              POST change password
├── src/                         ← React app
│   ├── main.tsx
│   ├── App.tsx                  Router + layout + auth guard
│   ├── styles/                  tokens.css, app.css, print.css (ported from styles.css + export CSS)
│   ├── lib/
│   │   ├── api.ts               fetch wrapper with credentials + error handling
│   │   ├── types.ts             shared TS types
│   │   ├── auth.tsx             AuthProvider + useAuth
│   │   └── format.ts            dates, names, initials
│   ├── components/
│   │   ├── Layout.tsx           Navbar + footer + flash/toast
│   │   ├── ProtectedRoute.tsx   login + role checks + must-change-password redirect
│   │   ├── StatCard.tsx
│   │   ├── MemorialCard.tsx
│   │   ├── MemberAvatar.tsx
│   │   ├── Pagination.tsx
│   │   ├── StatusBadge.tsx
│   │   ├── ConfirmDialog.tsx
│   │   └── FormField.tsx
│   ├── pages/
│   │   ├── LoginPage.tsx
│   │   ├── ChangePasswordPage.tsx
│   │   ├── DashboardPage.tsx
│   │   ├── MembersPage.tsx
│   │   ├── MemberFormPage.tsx       (add + edit)
│   │   ├── DeceasedPage.tsx
│   │   ├── MarkDeceasedPage.tsx
│   │   ├── MemberProfilePage.tsx
│   │   ├── MediaGalleryPage.tsx
│   │   ├── AddMediaPage.tsx
│   │   ├── AddDocumentPage.tsx
│   │   ├── TributesPage.tsx
│   │   ├── AddTributePage.tsx
│   │   ├── ReportsPage.tsx
│   │   ├── ExportBookletPage.tsx
│   │   ├── RecycleBinPage.tsx
│   │   ├── SearchPage.tsx
│   │   └── ErrorPage.tsx
│   └── routes.tsx
├── package.json
├── vite.config.ts
├── tsconfig.json
├── vercel.json                  SPA rewrites + function settings
├── .env.example                 DB_URL, BLOB_READ_WRITE_TOKEN, SESSION_SECRET, APP_URL
└── .gitignore
```

### 2.4 Route mapping (old PHP → new React route → API)

| Old PHP page | New React route | API used |
|---|---|---|
| `login.php` | `/login` | `POST /api/auth/login` |
| `actions/logout.php` | — | `POST /api/auth/logout` |
| `forms/change_password.php` | `/change-password` | `POST /api/password` |
| `index.php` | `/` | `GET /api/dashboard` |
| `views/members.php` | `/members` | `GET /api/members` |
| `forms/add_member.php`, `edit_member.php` | `/members/new`, `/members/:id/edit` | `POST /api/members`, `PATCH /api/members/:id` |
| `forms/mark_deceased.php` | `/members/:id/deceased` | `PUT /api/members/:id/deceased` |
| `views/deceased.php` | `/deceased` | `GET /api/members?status=Deceased` (with filters) |
| `views/member_profile.php` | `/members/:id` | `GET /api/members/:id`, media, documents, tributes |
| `views/media_gallery.php` | `/gallery` | `GET /api/media` |
| `forms/add_media.php` | `/members/:id/media/new` | `POST /api/media` (multipart → Blob) |
| `forms/add_document.php` | `/members/:id/documents/new` | `POST /api/documents` (multipart → Blob) |
| `views/tributes.php` | `/tributes` | `GET /api/tributes` |
| `forms/add_tribute.php` | `/members/:id/tributes/new` | `POST /api/tributes` |
| `views/reports.php` | `/reports` | `GET /api/reports/memorial` |
| `actions/export_memorial.php` | `/reports/export` | `GET /api/reports/memorial` |
| `views/recycle_bin.php` | `/recycle-bin` | `GET /api/recycle-bin`, `POST /api/recycle-bin` |
| `views/search.php` | `/search` | `GET /api/search?q=` |
| `views/500.php` | Error boundary + `/error` | — |

### 2.5 API conventions

- All responses JSON: `{ data }` on success, `{ error, details? }` on failure.
- Auth: `mg_sess` cookie, `HttpOnly`, `Secure`, `SameSite=Lax`, 2-hour idle timeout. Middleware `requireAuth`, `requireRole([...])`, `requireNotViewer`.
- **CSRF/origin:** reject state-changing requests whose `Origin` does not match `APP_URL`. SameSite=Lax cookie is the second layer.
- **Conference scoping:** every query in handlers checks `role === 'conference_admin'` and forces `conference_id = session.conferenceId`, exactly like the PHP code.
- **Uploads:** API route accepts `multipart/form-data`, validates extension + magic bytes/MIME + size (same limits as §1.5), then uploads to Vercel Blob with a safe key. Store the blob URL (or key) in `file_path`. Deleting media removes the row via soft delete; the blob stays until purge.
- **Audit:** every sensitive mutation calls `audit(action, context)` → inserts into `mg_audit_log`.
- **Pagination:** `page` (1-based) and `per_page` (default 25 for lists, 24 for cards, 20 for tributes), response includes `meta { total, page, per_page, total_pages }`.
- **Errors:** 400 validation, 401 not signed in, 403 wrong role/scope, 404 missing, 409 conflict, 500 unexpected (message logged, not leaked in production).

### 2.6 New database objects (`database/migrations/001_react_vercel.sql`)

```sql
CREATE TABLE mg_sessions (
  session_id   CHAR(64) PRIMARY KEY,          -- random token hash
  user_id      INT NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL,
  expires_at   DATETIME NOT NULL,
  ip           VARCHAR(45),
  user_agent   VARCHAR(255),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES mg_users(user_id) ON DELETE CASCADE
);

CREATE TABLE mg_audit_log (
  audit_id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  ts         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  action     VARCHAR(60) NOT NULL,
  user_id    INT NULL,
  username   VARCHAR(80) NULL,
  ip         VARCHAR(45) NULL,
  context    TEXT NULL,                       -- JSON
  INDEX idx_action (action), INDEX idx_ts (ts)
);

CREATE TABLE mg_login_attempts (
  attempt_id  BIGINT AUTO_INCREMENT PRIMARY KEY,
  ip          VARCHAR(45) NOT NULL,
  username    VARCHAR(80) NULL,
  attempted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ip_time (ip, attempted_at)
);
```

- Add `mg_sessions` cleanup: delete expired rows on login and daily (lazy cleanup is enough).
- `mg_conferences` in `schema.sql` is missing the `region` and `country` columns used by the seed insert. Fix this in the migration or update `schema.sql` before loading it.
- Remove the placeholder seed hash note in `schema.sql`; seed the superadmin with a real bcrypt hash or a first-run script.

### 2.7 Environment variables (Vercel project settings)

| Name | Use |
|---|---|
| `DATABASE_URL` or `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Hosted MySQL (TLS on) |
| `SESSION_SECRET` | Extra cookie signing / token pepper |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob (auto-set when Blob store is linked) |
| `APP_URL` | Exact origin used for origin checks and links (e.g. `https://mg-memorial.vercel.app`) |
| `NODE_ENV` | Set by Vercel |

### 2.8 Migration of existing data and files

1. Create the hosted MySQL database and run `database/schema.sql` + `001_react_vercel.sql`.
2. Dump existing rows from all 8 `mg_` tables (if a production database exists now) and import them unchanged.
3. Move `assets/uploads/**` to Vercel Blob (script loops files, uploads with same relative key), then rewrite `profile_photo_path`, `mg_media.file_path`, `mg_documents.file_path` to the new blob URLs.
4. Users keep their bcrypt hashes — bcryptjs verifies them without a reset.
5. In the UI, replace local `/assets/uploads/...` URLs with stored blob URLs. All new uploads go only to Blob.

---

## 3. Frontend Design Implementation

### 3.1 Visual system

Port `assets/css/styles.css` into `src/styles/tokens.css` + `src/styles/app.css`:

- CSS custom properties: `--mg-primary: #1a2a4a`, `--mg-primary-dark: #111d33`, `--mg-gold: #c9a84c`, `--mg-gold-light: #e8d099`, `--mg-light: #f5f3ef`, `--mg-card: #fff`, `--mg-muted: #6b7280`, `--mg-border: #dde1e7`, `--mg-danger: #b91c1c`.
- Navbar: navy, 3px gold bottom border, gold dove brand, active link in gold.
- Cards: white, 1px border, 8px radius, soft shadow, gold 2px header underline.
- Headings: Georgia serif. Body: Segoe UI / system-ui.
- Keep Bootstrap 5.3 classes (via npm import) so the markup and grid port almost 1-to-1.

### 3.2 Shared layout

- `Layout`: top navbar (brand, Dashboard, Members, Deceased, Gallery, Tributes, Reports, Recycle Bin for superadmin, Search, user menu with Change Password / Logout), main container (max 1400px), footer.
- `ProtectedRoute`: redirects to `/login?return=...` when no session; redirects to `/change-password` when `mustChangePassword`; blocks by role; viewers see read-only UI (no Add/Edit/Delete buttons).
- Feedback: toast/banner for success and error messages (replaces PHP flash messages). Auto-dismiss success after 6s.
- Confirm dialog for destructive actions (replaces `confirmDelete()`).
- Loading skeletons, empty states, and error states on every list.

### 3.3 Page behaviours (parity checklist)

| Page | Must match current behaviour |
|---|---|
| Login | Username + password, show/hide password toggle, error alert, prefill last username (optional), rate-limit message |
| Change password | Current password (skipped when forced), new ≥ 8 chars, confirm match, forced redirect on first login |
| Dashboard | 4 stat cards (total members, deceased, pending approval, pending tributes) + recent 5 deceased table |
| Members | Search (name, surname, member no, church), conference filter (hidden for conference_admin), status, component, 25/page, photo/initials, badges, view/edit/mark-deceased/delete actions per role |
| Add/Edit member | All fields from the PHP form, photo upload/replace, conference select disabled for conference_admin, "Deceased" status redirects to deceased details form |
| Mark deceased | Member mini-banner, passing/funeral/memorial/service-record sections, service status select only editable by superadmin, redirect to profile |
| Deceased list | Search, conference, year, service status, component, 24/page card grid with photo, badges, tribute snippet, view profile |
| Profile | Photo + status + memorial year, personal/funeral info table, official tribute block, roles/achievements, gallery, documents, approved tributes (all for admins), approve button for superadmin, action buttons |
| Gallery | Type + category filters, 24/page, image preview, remove button for non-viewers |
| Add media | Title, type (switches accepted formats/hint), category, caption, date taken, file |
| Add document | Title, type, description, PDF file |
| Tributes | Approved/pending filter for non-viewers, 20/page, member link, pending badge, approve/reject for superadmin, viewers see approved only |
| Add tribute | Author name, relationship, church, conference, text with 3000-char counter |
| Reports | Filters (year required, conference, component, service status), grouped-by-conference tables, "Generate printable booklet" link |
| Export booklet | Cover page, conference headers, member entries with photo/born/passed/church/component/YPD years/tribute summary, print button, print CSS (A4, hidden controls) |
| Recycle bin | Superadmin only, list of soft-deleted items with decoded summary, restore button |
| Search | ≥2 chars, members + approved tributes + documents (for admins), result counts and links |

### 3.4 Client-side rules

- Validate forms with Zod schemas that match the server rules; show inline field errors.
- Disable submit while a request is running.
- After mutations, invalidate the relevant TanStack Query keys.
- Hide or disable actions by role (viewer / conference_admin / superadmin), and the API enforces the same rules.

---

## 4. Build Phases

Each phase ends with a working slice and a check.

### Phase 0 — Prerequisites and project setup
- Confirm/create hosted MySQL 8 database. Fix the `mg_conferences` seed columns (`region`, `country`) in `schema.sql`.
- Create Vercel project and Blob store. Add env vars locally (`.env.local`) and in Vercel.
- Scaffold Vite + React + TypeScript in `frontend/` (or repo root after old files are moved), install React Router, TanStack Query, React Hook Form, Zod, Bootstrap 5.3, Font Awesome.
- Add `/api` functions support (`vercel.json` rewrites: `/api/*` functions, everything else → `index.html`).
- **Done when:** `npm run build` passes and `/api/health` returns DB connectivity status in local `vercel dev` or preview.

### Phase 1 — Backend foundation
- `api/_lib/`: `db.ts`, `http.ts`, `validation.ts`, `audit.ts`, `auth.ts`, `softDelete.ts`, `storage.ts`.
- Run `001_react_vercel.sql` (sessions, audit log, login attempts).
- Build `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/password`.
- Implement login rate limit and forced password change logic.
- **Done when:** login → cookie set → `/api/auth/me` returns user; logout clears it; 5 wrong attempts lock for 15 minutes; audit rows appear.

### Phase 2 — React shell and auth UI
- Port CSS tokens and Bootstrap import; build `Layout`, `ProtectedRoute`, `AuthProvider`, `ConfirmDialog`, toasts.
- Build Login and Change Password pages; session check on load; role-aware navbar.
- **Done when:** login/logout/forced-password flows work in the browser; refresh keeps the session; viewer sees read-only nav.

### Phase 3 — Members and dashboard
- API: `GET/POST /api/members`, `GET/PATCH/DELETE /api/members/:id`, `GET /api/conferences`, `GET /api/dashboard`.
- Pages: Dashboard, Members list, Member form (add/edit), with photo upload to Blob and conference scoping.
- **Done when:** create/edit/delete (superadmin), search/filter/pagination, photo upload, and dashboard stats all work.

### Phase 4 — Deceased records
- API: `PUT /api/members/:id/deceased` (insert or update, set member status, approval rules).
- Pages: Deceased list, Mark Deceased form, Member Profile (without media/tributes yet).
- **Done when:** mark a member deceased, edit details, approve as superadmin, view profile; conference_admin cannot approve.

### Phase 5 — Media and documents
- API: `/api/media` (GET list, POST multipart → Blob), `/api/media/:id` (DELETE soft), `/api/documents` (GET/POST), `/api/documents/:id` (DELETE soft).
- Pages: Gallery, Add Media, Add Document; profile sections wired up.
- **Done when:** image, video, and PDF uploads work with size/type validation; files accessible from Blob URLs; delete moves items to recycle bin.

### Phase 6 — Tributes
- API: `/api/tributes` (GET with filters and role scoping, POST with auto-approve for superadmin), `/api/tributes/:id` (PATCH approve/reject, DELETE soft).
- Pages: Tributes, Add Tribute (with character counter), profile tributes list with approve action.
- **Done when:** pending submission → superadmin approve/reject → viewer sees approved only.

### Phase 7 — Reports, export booklet, search, recycle bin
- API: `/api/reports/memorial` (same filters/grouping), `/api/search`, `/api/recycle-bin` (GET + POST restore).
- Pages: Reports, Export Booklet (parity with `export_memorial.php` styles), Search, Recycle Bin.
- **Done when:** booklet prints cleanly to PDF (A4, cover page, grouped entries, controls hidden); restore returns items; search covers members/tributes/documents with role rules.

### Phase 8 — Cutover, deploy, cleanup
- Data and file migration script (§2.8) run against production data; spot-check counts and media links.
- Deploy to Vercel production; set `APP_URL`; verify HTTPS cookie (`Secure`), rate limit, uploads, export print.
- Add `mg_sessions`/`mg_login_attempts` cleanup and a `vercel.json` cron or lazy cleanup.
- Remove old PHP files, old CSS/JS, and `PROJECT_PLAN.md` (see §6) once the React app is live and signed off.
- **Done when:** production URL works for all three roles; old PHP deployment is retired.

---

## 5. Security Checklist for the New Stack

- [ ] All SQL uses parameter placeholders (mysql2 `?`); no string-built WHERE values.
- [ ] Session token is 32+ random bytes, stored hashed in `mg_sessions`; cookie `HttpOnly`, `Secure`, `SameSite=Lax`; idle timeout 2 hours; regenerate token on login.
- [ ] Origin check on POST/PATCH/PUT/DELETE against `APP_URL`.
- [ ] bcrypt cost 12; password min 8 chars; `must_change_password` enforced server-side on every API call except password change/logout/me.
- [ ] Role + conference scope checks inside every handler, not only in the UI.
- [ ] Upload validation: extension allow-list, size limit, MIME/magic-byte check, safe generated filename, no user-controlled paths.
- [ ] No secrets in client bundle; only `VITE_*` values are exposed.
- [ ] Production errors return generic messages; details go to function logs.
- [ ] Audit log rows for all actions listed in §1.5.
- [ ] Login rate limit by IP (DB-backed), with expired-row cleanup.
- [ ] Blob URLs are not treated as secret; keep sensitive documents behind auth by proxying or using private blobs if needed.

---

## 6. Old files to remove after the new app is live

Do not delete until Phase 8 sign-off, because there is no git history in this folder right now.

| Path | Why it becomes unused |
|---|---|
| `config.php` | Replaced by env vars + `api/_lib` config |
| `index.php`, `login.php` | Replaced by React pages |
| `includes/**` | Replaced by API helpers/auth/validation |
| `views/**`, `forms/**`, `actions/**` | Replaced by React pages + `/api` functions |
| `assets/css/styles.css`, `assets/js/scripts.js` | Ported to `src/styles` and components |
| `assets/uploads/**` | Moved to Vercel Blob |
| `logs/` and `logs/audit.log` | Audit moves to `mg_audit_log` |
| `PROJECT_PLAN.md` | Superseded by this document |
| `.DS_Store` | macOS metadata |

Keep: `database/schema.sql` (plus new migrations) and `MIGRATION_PLAN.md`.

---

## 7. Risks and Mitigations

| Risk | Mitigation |
|---|---|
| MySQL on Vercel: connection limits / cold starts | Use a serverless-friendly MySQL host with pooling proxy, or a short-lived pooled connection per function; keep queries small |
| 100 MB video uploads through a Vercel Function | Vercel function request body limit is ~4.5 MB. Use **client uploads to Vercel Blob** (`handleUpload` / `upload` from `@vercel/blob/client`) for media and documents, then save metadata via API |
| Local uploads and `audit.log` writing break on Vercel | Blob storage + `mg_audit_log` table (Phases 1, 5) |
| Existing bcrypt hashes fail | bcryptjs supports `$2y$` PHP hashes; verify with a real seeded hash before cutover |
| `schema.sql` conference seed mismatch | Fix `mg_conferences` columns before any load |
| Lost functionality during port | Use the §3.3 parity table as the acceptance checklist |
| No git history | Initialise git and commit the current state before deleting old files |

---

## 8. Testing and Checks

- Typecheck (`tsc --noEmit`) and build (`npm run build`) must pass at the end of every phase.
- Test only the changed flow per phase: manual browser check plus API checks with curl/fetch against `vercel dev`.
- Specific flows to check by hand:
  - login rate limit, forced password change, logout;
  - conference_admin scoping (list, edit, create);
  - mark deceased + superadmin approval;
  - upload size/type rejection;
  - tribute approval visibility;
  - booklet print preview;
  - recycle bin restore.

---

## 9. Open Questions / Decisions Needed Before Phase 0

1. **MySQL host:** which provider (PlanetScale, Aiven, Railway, or existing server)? If none, is a switch to Postgres/Neon acceptable?
2. **Existing data:** is there a live database to migrate, or only the seed data?
3. **Existing uploads:** are there real files in `assets/uploads/` to move to Blob?
4. **Video size:** keep 100 MB videos via direct Blob client uploads, or lower the limit?
5. **Custom domain:** any domain to attach to the Vercel project (affects `APP_URL` and cookies)?
6. **Bundle location:** build the React app at the repo root (deleting old files at the end) or inside `frontend/` until cutover?

---

---

## 10. Build Status (updated December 2026)

| Phase | Status | Notes |
|---|---|---|
| 0 — Setup | Done (code) | Vite 8 + React 19 + TypeScript 7 app at repo root; `vercel.json`, `.env.example`, `.vercelignore`; `schema.sql` fixed (`region`/`country` added, real bcrypt seed hash). Hosted DB + Vercel project + Blob store still to create. |
| 1 — Backend foundation | Done (code) | `api/_lib/*`, `database/migrations/001_react_vercel.sql`, auth login/logout/me, password change, rate limit, audit table, `/api/health`. |
| 2 — Shell + auth UI | Done (code) | Layout, ProtectedRoute, toasts, confirm dialog, Login, Change Password, role-aware navbar. |
| 3 — Members + dashboard | Done (code) | Members list/create/edit/delete, Blob profile photo upload, conferences, dashboard, `/api/deceased` for the card list. |
| 4 — Deceased records | Done (code) | Mark deceased form, deceased list, memorial profile, superadmin service approval. |
| 5 — Media + documents | Done (code) | Client uploads to Vercel Blob via `/api/upload` (`handleUpload`), media/documents metadata APIs, gallery, add media, add document, soft deletes. |
| 6 — Tributes | Done (code) | Tributes list, add tribute with counter, superadmin approve/reject, viewer visibility rules. |
| 7 — Reports, export, search, recycle bin | Done (code) | Reports page, printable booklet route (`/reports/export`), global search, recycle bin restore. |
| 8 — Cutover, deploy, cleanup | Open | Needs hosted MySQL + Blob + Vercel project; run data/file migration; then remove old PHP files. |

**Checks run:** `tsc` for `src` and `api` passes; `npm run build` passes; Vite dev server starts and shows the login page.
**Not yet checked (needs services):** live database queries, login/rate limit, Blob uploads, and any end-to-end flow against `vercel dev` or Vercel.

**Next steps to finish Phase 8:**
1. Create a hosted MySQL 8 database and a Vercel Blob store; set env vars from `.env.example` locally and in Vercel.
2. Load `database/schema.sql`, then `database/migrations/001_react_vercel.sql`.
3. Run `vercel dev` and check `/api/health`, login, CRUD, uploads, and booklet print.
4. Deploy to Vercel; set `APP_URL` to the production URL.
5. Import live data and move files from `assets/uploads/` to Blob (rewrite `profile_photo_path`, `mg_media.file_path`, `mg_documents.file_path`).
6. After sign-off, remove the old PHP files listed in §6 and commit.

---

*This document is the design and build plan for moving the Monique Gonzalez Memorial System from PHP to React + Vercel. `PROJECT_PLAN.md` remains the reference for the original PHP behaviour until cutover is complete.*
