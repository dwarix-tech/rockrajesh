# Rock Rajesh Academy – Backend (Phase 2 Foundation)

Node.js + Express + SQLite (`node:sqlite`) REST API for Rock Rajesh Academy.

## Features
- **Online Admissions (`POST /api/admissions`)** with multipart photo upload and sequential `RRA-YYYY-XXXX` reference numbers.
- **Contact Enquiries (`POST /api/enquiries`)** persisted to SQLite.
- **Role-Based Auth (`POST /api/auth/login`, `GET /api/auth/me`)** for `student`, `parent`, `master`, `branch`, and `admin` roles using JWT + bcrypt.
- **Portal & Admin APIs (`/api/dashboard/summary`, `/api/admissions`, `/api/enquiries`)** with branch-scoped authorization.

## Run Locally (Node.js 22+)
```bash
cd backend
npm install
cp .env.example .env   # optional
npm run dev            # starts on http://localhost:5000
```

## Run Tests
```bash
npm test
```

## Demo Portal Accounts (seeded automatically on first boot)
| Role | Login ID | Password |
|---|---|---|
| Super Admin | `rockrajeshacademy@gmail.com` | `Admin@2026` |
| Branch Admin (Bhimadolu) | `BA-BHIMADOLU` | `Branch@2026` |
| Master (Bhimadolu) | `MAS-001` | `Master@2026` |
| Student | `RRA-2026-0001` | `Student@2026` |
| Parent | `9063030366` | `Parent@2026` |
