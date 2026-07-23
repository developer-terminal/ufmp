# FeeFlow Deployment Guide

## Local development (MongoDB Atlas)

1. Copy `.env.example` to `.env` and set `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGIN=http://localhost:5173`.
2. Seed the 72-student test dataset:
   ```powershell
   npm run reset:students -- --confirm
   npm run verify:students
   ```
3. Run API + frontend together:
   ```powershell
   npm run dev:all
   ```
4. Health check: `GET http://localhost:4000/api/health` → `"database": "connected"`.

Default admin credentials (seeded on first API start):

- `admin@ruseducation.in` / `admin`
- `superadmin@ruseducation.in` / `superadmin`

## Vercel preview

1. Connect the repo to Vercel.
2. Set environment variables in the Vercel project:
   - `MONGODB_URI`
   - `JWT_SECRET`
   - `CORS_ORIGIN` (your preview URL, e.g. `https://feeflow-preview.vercel.app`)
3. Deploy — `vercel.json` routes `/api/*` to `api/index.ts` and serves the Vite build from `dist/`.
4. Use a **separate Atlas database** for preview; never run `reset:students --confirm` against production.

## VPS production (monolith)

1. Build the frontend and run Express on one port:
   ```bash
   npm ci
   npm run build
   NODE_ENV=production npm run start
   ```
   Express serves `dist/` when `NODE_ENV=production`.
2. Process manager:
   ```bash
   pm2 start npm --name feeflow -- start
   pm2 save
   ```
3. Nginx reverse proxy example:
   ```nginx
   server {
     listen 80;
     server_name fees.example.com;
     location / {
       proxy_pass http://127.0.0.1:4000;
       proxy_http_version 1.1;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
     }
   }
   ```
4. Point `MONGODB_URI` at your production Atlas cluster.
5. Upload receipts are stored under `uploads/` — persist this directory on the VPS or move to object storage later.

## Safety

- `npm run reset:students -- --confirm` backs up then wipes MSU students before re-seeding 72 records.
- Canonical seed file: `server/seed/mari_students.json` only (not in frontend runtime).
- Do not run reset scripts against production without a dedicated backup strategy.
