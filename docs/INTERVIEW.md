# LIC-Style Form Platform — Interview Guide (PERN Item Manager)

This document explains how the project models **insurance-style schemes** (like LIC products), **multiple forms per scheme**, and **many customer enrollments** in PostgreSQL—plus every API and JOIN you can describe in an interview.

---

## 1. Elevator pitch (45 seconds)

> “We built a **config-driven enrollment platform**: **`schemes`** are products (Term Life, Endowment, Health Plus). Each scheme has **many `form_definitions`**—application, nominee, medical—stored as **JSONB schemas**, not separate tables per form. Customers submit **one row per form** in **`form_submissions`** with answers in **`payload` JSONB**, linked by **foreign keys**. Express exposes **scheme APIs**, **form config APIs**, and **submit APIs**; Next.js **SSR** renders any form from config. Reporting uses **SQL JOINs** across `schemes` → `form_definitions` → `form_submissions` → `customers`.”

---

## 2. Domain model (LIC analogy)

| Real-world (LIC) | Our table | Example |
|------------------|-----------|---------|
| Insurance product / plan | `schemes` | `TERM_LIFE`, `ENDOWMENT`, `HEALTH_PLUS` |
| Proposal / nominee / medical form | `form_definitions` | `term-life-application`, `term-life-nominee` |
| Form layout (fields) | `schema` JSONB | text, select, date, checkbox |
| Person enrolling | `customers` | name, email, phone |
| One filled form | `form_submissions` | payload + links to scheme + form + customer |

**Many people × many forms × many schemes → still only 4 core tables** (no table-per-form).

---

## 3. Entity relationship

```
schemes (1) ──< (N) form_definitions
schemes (1) ──< (N) form_submissions
form_definitions (1) ──< (N) form_submissions
customers (1) ──< (N) form_submissions   [optional FK]
```

```mermaid
erDiagram
  schemes ||--o{ form_definitions : has
  schemes ||--o{ form_submissions : receives
  form_definitions ||--o{ form_submissions : filled_as
  customers ||--o{ form_submissions : submits
  schemes {
    uuid id PK
    string code UK
    string name
    string status
  }
  form_definitions {
    uuid id PK
    uuid scheme_id FK
    string slug UK
    string form_code
    jsonb schema
    string status
  }
  customers {
    uuid id PK
    string first_name
    string email
  }
  form_submissions {
    uuid id PK
    uuid scheme_id FK
    uuid form_definition_id FK
    uuid customer_id FK
    jsonb payload
  }
```

---

## 4. Table reference (columns)

### 4.1 `schemes`

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID PK | |
| `code` | VARCHAR UNIQUE | API key: `TERM_LIFE`, `ENDOWMENT`, `HEALTH_PLUS` |
| `name` | VARCHAR | Display name |
| `description` | TEXT | |
| `status` | VARCHAR | `active` \| `inactive` |
| `created_at`, `updated_at` | TIMESTAMPTZ | |

**File:** `backend/sql/004_lic_schemes.sql` (seed data included)

### 4.2 `form_definitions`

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID PK | |
| `scheme_id` | UUID FK → `schemes` | Which product owns this form |
| `form_code` | VARCHAR | `APPLICATION`, `NOMINEE`, `MEDICAL`, `ENROLLMENT`, `CLAIM` |
| `slug` | VARCHAR UNIQUE | URL/API: `term-life-application` |
| `name`, `description` | | |
| `version` | INT | Schema version |
| `status` | VARCHAR | `draft` \| `published` \| `archived` |
| `schema` | JSONB | `{ meta, fields[] }` |
| `submit_config` | JSONB | success message, path hint |

**Created in:** `backend/sql/002_form_definitions.sql`  
**Extended in:** `backend/sql/004_lic_schemes.sql` (`scheme_id`, `form_code`, extra seeds)

### 4.3 `customers`

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID PK | |
| `first_name`, `last_name` | VARCHAR | |
| `email`, `phone` | VARCHAR | |
| `created_at` | TIMESTAMPTZ | |

Created on submit when proposer name / email is present.

### 4.4 `form_submissions` (enrollments / responses)

| Column | Type | Notes |
|--------|------|--------|
| `id` | UUID PK | |
| `scheme_id` | FK | Denormalized for fast scheme reports |
| `form_definition_id` | FK | Which form was filled |
| `customer_id` | FK nullable | Who submitted |
| `scheme_code` | VARCHAR | Denormalized copy of `schemes.code` |
| `form_slug`, `form_code` | VARCHAR | Denormalized for listing |
| `form_version` | INT | Schema at submit time |
| `payload` | JSONB | All answers keyed by field `name` |
| `created_at` | TIMESTAMPTZ | |

**One row = one person submitted one form once** (re-submit creates another row).

---

## 5. Seed data (what to demo)

| Scheme | Code | Forms (slugs) |
|--------|------|----------------|
| Term Life | `TERM_LIFE` | `demo-registration`, `term-life-application`, `term-life-nominee` |
| Endowment | `ENDOWMENT` | `endowment-application`, `endowment-medical` |
| Health Plus | `HEALTH_PLUS` | `health-plus-enrollment`, `health-plus-claim-intimation` |

Run on Neon (after `002`):

1. `backend/sql/004_lic_schemes.sql`

Verify:

```sql
SELECT s.code, f.form_code, f.slug
FROM schemes s
JOIN form_definitions f ON f.scheme_id = s.id
ORDER BY s.code, f.form_code;
```

---

## 6. SQL JOINs (interview must-know)

### 6.1 All published forms under a scheme

```sql
SELECT f.slug, f.name, f.form_code, s.code AS scheme_code
FROM form_definitions f
INNER JOIN schemes s ON s.id = f.scheme_id
WHERE s.code = 'TERM_LIFE' AND f.status = 'published'
ORDER BY f.form_code;
```

**INNER JOIN** — only forms that belong to the scheme.

### 6.2 Submissions for a scheme with customer + form names

```sql
SELECT
  sub.id,
  sub.created_at,
  s.name AS scheme_name,
  f.name AS form_name,
  f.form_code,
  c.first_name,
  c.email,
  sub.payload
FROM form_submissions sub
INNER JOIN schemes s ON s.id = sub.scheme_id
INNER JOIN form_definitions f ON f.id = sub.form_definition_id
LEFT JOIN customers c ON c.id = sub.customer_id
WHERE s.code = 'ENDOWMENT'
ORDER BY sub.created_at DESC;
```

**LEFT JOIN customers** — include submissions even if customer insert was skipped.

### 6.3 How many submissions per form per scheme

```sql
SELECT
  s.code,
  f.form_code,
  f.slug,
  COUNT(sub.id) AS submission_count
FROM schemes s
INNER JOIN form_definitions f ON f.scheme_id = s.id
LEFT JOIN form_submissions sub ON sub.form_definition_id = f.id
GROUP BY s.code, f.form_code, f.slug
ORDER BY s.code, f.form_code;
```

**LEFT JOIN submissions** — show forms with zero enrollments.

### 6.4 One customer’s enrollment journey (all schemes/forms)

```sql
SELECT
  c.first_name,
  s.code AS scheme_code,
  f.form_code,
  sub.form_slug,
  sub.created_at,
  sub.payload
FROM customers c
INNER JOIN form_submissions sub ON sub.customer_id = c.id
INNER JOIN schemes s ON s.id = sub.scheme_id
INNER JOIN form_definitions f ON f.id = sub.form_definition_id
WHERE c.id = $1
ORDER BY sub.created_at;
```

This is what **`GET /api/customers/:id/submissions`** runs.

### 6.5 Why denormalize `scheme_code` on submissions?

Faster filters (`WHERE scheme_code = 'TERM_LIFE'`) without JOIN in dashboards; FK still enforces integrity via `scheme_id`.

---

## 7. REST APIs (implemented)

Base: `http://localhost:5000`

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | DB connectivity |
| **Schemes** | | |
| GET | `/api/schemes` | List active schemes |
| GET | `/api/schemes/:code` | Scheme + published forms (JOIN) |
| GET | `/api/schemes/:code/forms` | Forms only for scheme |
| GET | `/api/schemes/:code/submissions` | Submissions for scheme (JOIN customer, form) |
| **Forms** | | |
| GET | `/api/forms/:slug` | Form config + optional scheme info (LEFT JOIN) |
| POST | `/api/forms/:slug/submit` | Validate + insert customer + submission |
| GET | `/api/forms/:slug/submissions` | Submissions for one form |
| **Customers** | | |
| GET | `/api/customers/:id/submissions` | All submissions for customer (JOIN schemes, forms) |
| **Items** | `/api/items` | Separate CRUD module |

**Rate limiting:** `globalRateLimit` on `/api`; `writeLimiter` on submit POST.

**Code:**

- `backend/src/routes/schemes.ts`
- `backend/src/routes/forms.ts`
- `backend/src/routes/customers.ts`
- `backend/src/utils/validateFormPayload.ts`

### 7.1 POST submit body example

`POST /api/forms/term-life-application/submit`

```json
{
  "customer": {
    "firstName": "Ravi",
    "lastName": "Kumar",
    "email": "ravi@example.com",
    "phone": "9876543210"
  },
  "payload": {
    "proposerName": "Ravi Kumar",
    "email": "ravi@example.com",
    "sumAssured": "5000000",
    "termYears": "20"
  }
}
```

Or send fields at top level without `payload` wrapper (both supported).

Response `201`:

```json
{
  "message": "Application received",
  "submissionId": "uuid",
  "schemeCode": "TERM_LIFE",
  "formSlug": "term-life-application",
  "createdAt": "..."
}
```

---

## 8. Next.js (SSR + submit wiring)

**Hybrid pattern (interview-friendly):**

| Step | Where | What |
|------|--------|------|
| First paint | Server Component `forms/[slug]/page.tsx` | `await fetchFormBySlug(slug)` → HTML with form shell |
| Interactivity | Client Component `DynamicForm.tsx` (`'use client'`) | Renders fields; `onSubmit` POSTs enrollment |
| Submit API | Express | `POST /api/forms/:slug/submit` → validate → `customers` + `form_submissions` |

**Submit flow in the browser:**

1. User fills form (scheme form e.g. `term-life-application`).
2. `DynamicForm` builds `payload` from `FormData` (checkboxes handled explicitly).
3. Optional `customer` object derived from `proposerName` / `fullName` / `email` / `mobile`.
4. `fetch(`${NEXT_PUBLIC_API_URL}/forms/${slug}/submit`, { method: 'POST', body })`.
5. Backend validates required fields, INSERTs rows, returns `201` + `submissionId`.

**Env (web):** `NEXT_PUBLIC_API_URL=https://your-api.example.com/api` in production (CORS must allow your Next origin).

**Why not SSR for submit?** POST must run after user input — client submit (or Server Action) is correct; config still SSR’d.

---

## 9. Why JSONB for `schema` and `payload`

- **Different forms** under the same scheme have **different fields** — no ALTER per form.
- **payload** keys align with `fields[].name` in the definition used at submit time.
- **form_version** on submission preserves meaning when schema changes.

---

## 10. Interview Q&A (counter questions)

### How is this like LIC?

Multiple **products (schemes)**; each needs **several forms** in the enrollment journey; **many customers** submit over time; we store **definitions** and **responses** separately and join for reports.

### Why not one giant table for all LIC forms?

Would duplicate scheme metadata per row and confuse reporting. Normalized: scheme → forms → submissions.

### How do joins help ops?

“Show all nominee forms pending for Term Life” → JOIN scheme + filter `form_code = 'NOMINEE'`. “Customer Ravi’s full journey” → JOIN customer → submissions → schemes/forms.

### Scalability?

Indexes on `scheme_id`, `form_definition_id`, `customer_id`, `created_at`. JSONB GIN index on payload if search by field needed later.

### Security?

Published-only GET; server-side required-field validation; parameterized SQL; rate limits; auth/admin routes as future work.

### What if form has no scheme?

Public GET still works (LEFT JOIN). Submit requires scheme link (INNER JOIN)—enforces LIC product context.

### Difference between `slug` and `form_code`?

`slug` is URL-safe unique id (`term-life-nominee`). `form_code` is business category (`NOMINEE`) reused pattern across schemes.

---

## 11. Demo script (3 min)

1. `GET /api/schemes` → 3 schemes.
2. `GET /api/schemes/TERM_LIFE` → scheme + form list.
3. `GET /api/forms/term-life-application` → JSON schema.
4. `POST /api/forms/term-life-application/submit` → 201 + `submissionId`.
5. `GET /api/schemes/TERM_LIFE/submissions` → row with JOIN data.
6. Open `http://localhost:3000/forms/term-life-application` → SSR UI.

---

## 12. File map

```
backend/sql/002_form_definitions.sql
backend/sql/004_lic_schemes.sql
backend/scripts/run-migration.mjs
backend/scripts/setup-db.mjs
backend/src/routes/schemes.ts
backend/src/routes/forms.ts
backend/src/routes/customers.ts
backend/src/utils/validateFormPayload.ts
web/src/app/forms/[slug]/page.tsx
web/src/components/DynamicForm.tsx   ('use client' — submit wired)
docs/INTERVIEW.md
```

---

## 13. Production database: how we run SQL (Neon)

We **do not use Docker** for production DB. **Neon** is the hosted Postgres. Schema and seed live as **versioned SQL files** in git; applying them to production is a **controlled migration**, not manual clicks without trace.

### 13.1 What “dump” means (clarify in interviews)

| Term | Meaning in our project |
|------|-------------------------|
| **Schema migration** | Running `.sql` files that `CREATE TABLE` / `ALTER` / seed reference data |
| **Data dump** | `pg_dump` backup of entire DB (disaster recovery, clone)—different from migrations |
| **Seed data** | Demo schemes/forms in `002` / `004` — OK for dev/staging; **careful in prod** |

**Production norm:** run **migrations** (002 → 004 order). Use **pg_dump** only for backups, not day-to-day deploys.

### 13.2 Migration order (always)

1. `backend/docker/init.sql` or `db:setup` — base `items` (dev bootstrap).
2. `backend/sql/002_form_definitions.sql` — `form_definitions` + demo form.
3. `backend/sql/004_lic_schemes.sql` — `schemes`, `customers`, `form_submissions`, LIC seeds.

Scripts use `IF NOT EXISTS` / `ON CONFLICT` where possible so re-run is safer (still review before prod).

### 13.3 Method A — Neon SQL Editor (manual, common for learning)

1. Open **Neon Console** → project **pern-item-manager** → database **neondb**.
2. Use **Primary** branch (prod) or a **child branch** (staging) first.
3. Paste **entire file** → Run.
4. Verify:
   ```sql
   SELECT code FROM schemes;
   SELECT slug, form_code FROM form_definitions WHERE scheme_id IS NOT NULL;
   ```

**Interview line:** “We treat SQL files as migrations; Neon Editor applies them to the target branch; we verify with SELECT.”

### 13.4 Method B — CLI from your machine (production URL)

**Never commit** `DATABASE_URL`. Keep it in `backend/.env` only.

From `backend/`:

```powershell
# One migration file against DATABASE_URL in .env
npm run db:migrate -- sql/004_lic_schemes.sql
```

Implementation: `backend/scripts/run-migration.mjs` reads the file and executes via `pg` with SSL for `neon.tech`.

**Interview line:** “Same SQL as git; CI or engineer runs `run-migration.mjs` with prod `DATABASE_URL` in secrets.”

### 13.5 Method C — `psql` (alternative)

```bash
psql "$DATABASE_URL" -f backend/sql/004_lic_schemes.sql
```

Requires PostgreSQL client installed and connection string in env.

### 13.6 Dev vs production workflow (best practice)

| Environment | Branch / DB | How to apply SQL |
|-------------|-------------|------------------|
| **Local learning** | Local Postgres or Neon dev branch | SQL Editor or `db:migrate` |
| **Staging** | Neon branch `staging` | Run migrations; test APIs + Next submit |
| **Production** | Neon **primary** | Run **same** migration files after staging pass; backup first |

**Neon branches:** create a branch from prod → run `004` on branch → test → run on primary (or merge branch per Neon docs).

### 13.7 Production app config (not SQL, but required)

**Backend host (Railway, Render, VPS, etc.):**

- `DATABASE_URL` = Neon pooled connection string
- `DATABASE_SSL=true` or URL contains `neon.tech`
- `PORT` as host provides

**Next.js (Vercel, etc.):**

- `NEXT_PUBLIC_API_URL` = `https://api.yourdomain.com/api`
- `BACKEND_URL` = `https://api.yourdomain.com` (server-side health/fetch)

**CORS:** add production Next URL to `app.ts` `cors.origin`.

### 13.8 Backups before prod migration

In Neon: use **built-in backup / PITR** (plan-dependent). Optionally:

```bash
pg_dump "$DATABASE_URL" > backup-$(date +%F).sql
```

### 13.9 What we do **not** do in production

- Do not edit schema only in SQL Editor without saving the file to git.
- Do not put production `DATABASE_URL` in `.env.example` or commit secrets.
- Do not run destructive `DROP` without backup.
- Do not rely on `db:setup` `init.sql` alone for LIC tables — need `002` + `004`.

### 13.10 Deploy checklist (forms + schemes live)

- [ ] Migrations `002`, `004` applied on target DB
- [ ] `GET /health` → `database: connected`
- [ ] `GET /api/schemes` → 3 schemes
- [ ] `POST /api/forms/term-life-application/submit` → 201
- [ ] Next page submit works end-to-end
- [ ] CORS + env URLs set for prod domains

---

## 14. Interview Q&A — production & ops

### How do you deploy schema changes?

SQL files in repo → review → run on staging Neon branch → verify → run on prod with backup/PITR available.

### How is prod different from local?

Same SQL and same API code; only `DATABASE_URL` and public URLs change. No Docker required for Neon.

### How do enrollments get into prod DB?

Users submit via Next `DynamicForm` → `POST /api/forms/:slug/submit` → `form_submissions` row on **production** Postgres.

### How do you query prod enrollments safely?

Read-only SQL in Neon or admin API `GET /api/schemes/:code/submissions` (add auth in real prod).

---

## 15. One-line cheat sheet

| Question | Answer |
|----------|--------|
| Schemes | `schemes` table, code `TERM_LIFE`, etc. |
| Forms per scheme | `form_definitions.scheme_id` FK |
| Field definitions | `schema` JSONB |
| Customer responses | `form_submissions.payload` JSONB |
| Join enrollments to product | `submissions.scheme_id = schemes.id` |
| Join response to form type | `submissions.form_definition_id = form_definitions.id` |
| Join to person | `submissions.customer_id = customers.id` |
| Prod migrations | `npm run db:migrate -- sql/004_lic_schemes.sql` or Neon SQL Editor |
| Next submit | Client `DynamicForm` → `POST /api/forms/:slug/submit` |

---

*Apply `002` then `004` on your Neon branch before demoing schemes, submit API, and Next.js form submit.*