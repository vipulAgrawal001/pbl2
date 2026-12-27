# SmartCare AI — Hospital Discovery, Doctor Booking & Emergency Ambulance Platform

SmartCare AI is a full-stack healthcare web platform that guides patients through a structured, non-diagnostic symptom questionnaire, recommends nearby hospitals transparently based on specialty match, distance, and live doctor availability, prevents appointment double-booking at the database level, and provides real-time emergency ambulance dispatch coordination.

## Architecture Overview

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, Framer Motion (`motion`), Lucide icons, Recharts, Leaflet + OpenStreetMap, and a lazy-loaded Three.js hero scene (`HeroDNA3D`) with `prefers-reduced-motion` and low-power fallbacks.
- **Backend:** Express + TypeScript REST API + WebSocket dispatch hub (`ws` at `/ws/dispatch`) served on port `3000` alongside Vite middleware (`server.ts`).
- **Database:** Local relational SQLite (`node:sqlite` at `./data/smartcare.db`) with 16 normalized tables, foreign keys, WAL mode, ACID transactions, and a partial unique index (`idx_unique_doctor_slot`) that guarantees zero double-booking. A portable Supabase PostgreSQL + PostGIS + Row Level Security migration is also included at `supabase/schema.sql`.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. On startup, the server initializes `./data/smartcare.db` and seeds labeled sample hospitals, doctors, symptom questionnaires, red-flag rules, ambulance units, and demo role accounts.

### Running Unit Tests

```bash
npx --yes tsx --test src/lib/clinicalEngine.test.ts
```

### Production Build

```bash
npm run build
npm start
```

## Environment Variables

Copy `.env.example` to `.env` and set values as needed:

- `SESSION_SECRET` — Secret used to sign HMAC-SHA256 session tokens (optional in local dev; an ephemeral CSPRNG key is generated per process if unset).
- `SQLITE_DB_PATH` — Optional path to the SQLite file (defaults to `./data/smartcare.db`).
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` — Optional, when deploying the included `supabase/schema.sql` to Supabase PostgreSQL + PostGIS.

## Sample Role Accounts (Seeded Demo Data)

| Role | Email | Password | Portal |
| --- | --- | --- | --- |
| Patient | `patient@smartcare.demo` | `Patient123!` | `/dashboard` |
| Doctor | `doctor@smartcare.demo` | `Doctor123!` | `/doctor-portal` |
| Hospital Admin | `admin@smartcare.demo` | `Admin123!` | `/admin` |
| Super Admin | `superadmin@smartcare.demo` | `Super123!` | `/super-admin` |

## Clinical Safety & Non-Diagnostic Notice

SmartCare AI does **not** diagnose medical conditions. Symptom guidance suggests relevant medical departments based on patient-reported inputs and hospital-configured rules. Emergency red-flag rules immediately block standard booking and display local helpline and ambulance dispatch actions. Ambulance status pages display only verified hospital-entered dispatch updates and unit/driver details.
