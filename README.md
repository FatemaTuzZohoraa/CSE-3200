# RUET Club Management System

React + Tailwind frontend, Node/Express + PostgreSQL backend, JWT + bcrypt auth, Socket.IO notifications, Recharts analytics.

## Features
- Registration, email verification, JWT login (bcrypt hashed passwords)
- Roles: student, club leader (president of a club), admin
- Club profiles, club announcements (members are notified live)
- Events: create, register, bKash/cash payment review, attendance tracking, PDF/CSV export
- Membership applications, member list and removal
- Achievement showcase (presidents add achievements for their club)
- Real-time notifications (Socket.IO + saved in the database)
- Dashboards: admin analytics, club leader analytics, personalised event recommendations

## Run locally
```bash
# database: create it, then run the schema and every migration in order
psql club_hub -f schema.sql
psql club_hub -v ON_ERROR_STOP=1 -f backend/migrations/001_membership.sql
# ... 002 through 006, in numeric order

cd backend && cp .env.example .env   # fill in DATABASE_URL, JWT_SECRET (16+ chars) ...
npm install && npm run dev           # http://localhost:5000

cd frontend && npm install && npm run dev
```
Create the first admin with `npx tsx src/scripts/createAdmin.ts` (inside `backend/`).

## Deploy (Neon + Render + Vercel)
1. **Neon**: create a project, copy the connection string (it ends with `?sslmode=require`).
   Run `schema.sql` and `backend/migrations/001...006` against it with `psql "<connection string>" -f ...`.
2. **Render**: New Web Service from this repo; `render.yaml` holds the settings (root `backend`).
   Set the env vars listed in it. `FRONTEND_URL` is the Vercel URL, `APP_BASE_URL` is the Render URL.
   Never set `DEV_AUTO_VERIFY` or `SKIP_EMAIL_VERIFICATION` on the server.
3. **Vercel**: import the repo with root directory `frontend`; add the env var
   `VITE_API_URL=https://<your-render-service>.onrender.com`. `vercel.json` handles page refreshes.
4. Open the Vercel URL, register, verify, and run through: join club, register for event, approve payment, mark attendance.

Render's free tier sleeps when idle, so the first request after a pause is slow and sockets reconnect.

## API testing
Import `postman/ruet-club-api.postman_collection.json` into Postman. Run **Auth / Login** first;
it stores the token in the `token` variable for the other requests.
