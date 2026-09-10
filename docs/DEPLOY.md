# FeeFlow Deployment Guide

## Architecture

```
GitHub (main) → GitHub Actions SSH → VPS
VPS: Nginx (443) → Node/Express (4000) → MongoDB Atlas
PM2 manages the Node process as "feeflow"
```

**Canonical VPS path:** `/var/www/feeflow`
**PM2 process name:** `feeflow`
**Build output:** `dist/` (Vite)

---

## Local Development

1. Copy `.env.example` to `.env`, set `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGIN=http://localhost:5173`.
2. Seed test data:
   ```bash
   npm run reset:students -- --confirm
   npm run verify:students
   ```
3. Run API + frontend:
   ```bash
   npm run dev:all
   ```
4. Health check: `GET http://localhost:4000/api/health` → `"status": "ok"`

### Staff Bootstrap

On an empty database:
- `POST /api/auth/bootstrap-admin` with `{ name, email, password }` (min 12 chars), or
- Set `BOOTSTRAP_SUPERADMIN_EMAIL` / `BOOTSTRAP_SUPERADMIN_PASSWORD` before starting.

---

## VPS Production — First Deployment

### 1. Server prerequisites

```bash
# Node.js 20+, npm, git, nginx, certbot
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
npm install -g pm2 tsx
```

### 2. Clone and configure

```bash
sudo mkdir -p /var/www/feeflow
sudo chown $USER:$USER /var/www/feeflow
git clone <repo-url> /var/www/feeflow
cd /var/www/feeflow
cp .env.example .env
# Edit .env with production values (see checklist below)
```

### 3. Create log directory

```bash
sudo mkdir -p /var/log/feeflow
sudo chown $USER:$USER /var/log/feeflow
```

### 4. Build and start

```bash
npm ci --omit=dev
npm run build
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup   # Follow the printed command to enable on boot
```

### 5. Nginx

```bash
sudo cp docs/nginx-production.conf /etc/nginx/sites-available/feeflow
sudo ln -sf /etc/nginx/sites-available/feeflow /etc/nginx/sites-enabled/feeflow
# Edit server_name to your domain
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d fees.example.com
```

### 6. Verify

```bash
curl -sf https://fees.example.com/api/health
pm2 list
pm2 logs feeflow --lines 20
```

---

## Environment Variable Checklist

| Variable | Required | Notes |
|---|---|---|
| `NODE_ENV` | Yes | Must be `production` (set by PM2 ecosystem config) |
| `PORT` | Yes | Default `4000` |
| `MONGODB_URI` | Yes | Atlas connection string |
| `JWT_SECRET` | Yes | Min 32 chars, cryptographically random |
| `JWT_EXPIRES_IN` | No | Default `8h` |
| `CORS_ORIGIN` | Yes | Your domain, e.g. `https://fees.example.com`. Never `*` |
| `SMTP_HOST` | For email | SMTP server hostname |
| `SMTP_PORT` | For email | Usually `587` or `465` |
| `SMTP_USER` | For email | SMTP username |
| `SMTP_PASS` | For email | SMTP password |
| `SMTP_FROM` | For email | Sender address |
| `WHATSAPP_TOKEN` | For WhatsApp | Meta Cloud API access token |
| `WHATSAPP_PHONE_NUMBER_ID` | For WhatsApp | Meta phone number ID |
| `WHATSAPP_TEMPLATE_NAME` | Optional | Meta-approved template name for outbound messages |
| `WHATSAPP_TEMPLATE_LANG` | Optional | Template language code (default `en`) |
| `SMS_PROVIDER` | Not yet | Shows "not configured" when unset |
| `SMS_API_KEY` | Not yet | — |
| `UPLOAD_DIR` | No | Default `storage/private-uploads` |
| `UPLOAD_MAX_BYTES` | No | Default ~10MB |

**Never commit `.env` or actual credentials.**

---

## Subsequent Deployments (Automated)

Pushing to `main` triggers `.github/workflows/deploy.yml`:

1. SSH into VPS
2. `git fetch && git reset --hard origin/main`
3. `npm ci --omit=dev`
4. `npm run build`
5. `pm2 reload feeflow --update-env`
6. Health check (retries 6 times over 30s)

No destructive database operations run during deployment.

---

## Manual Deployment Commands

```bash
cd /var/www/feeflow

# Pull latest
git pull origin main

# Install & build
npm ci --omit=dev
npm run build

# Reload (graceful)
pm2 reload feeflow --update-env

# Verify
curl -sf http://127.0.0.1:4000/api/health
```

---

## PM2 Commands

```bash
pm2 list                     # Show all processes
pm2 logs feeflow --lines 50  # View recent logs
pm2 restart feeflow          # Hard restart
pm2 reload feeflow           # Graceful reload
pm2 stop feeflow             # Stop
pm2 delete feeflow           # Remove from PM2
pm2 start ecosystem.config.cjs  # Re-create from config
pm2 save                     # Persist process list
pm2 monit                    # Live monitoring
```

---

## Nginx Commands

```bash
sudo nginx -t                    # Test config
sudo systemctl reload nginx      # Apply changes
sudo systemctl status nginx      # Check status
sudo certbot renew --dry-run     # Test cert renewal
```

---

## Rollback Procedure

If a deployment causes issues:

```bash
cd /var/www/feeflow

# 1. Check what the previous commit was
cat .deploy-previous-commit

# 2. Reset to previous commit
git reset --hard $(cat .deploy-previous-commit)

# 3. Reinstall and rebuild
npm ci --omit=dev
npm run build

# 4. Reload
pm2 reload feeflow --update-env

# 5. Verify
curl -sf http://127.0.0.1:4000/api/health
```

**Note:** This is a simple rollback. It does not handle database migrations. If a deployment included schema changes that were already applied, manual database intervention may be required.

For emergency rollback without rebuild:
```bash
# If the previous dist/ still exists and only server code changed:
git reset --hard $(cat .deploy-previous-commit)
pm2 restart feeflow
```

---

## Health Check

```bash
# Local
curl http://127.0.0.1:4000/api/health

# Public
curl https://fees.example.com/api/health
```

Response:
```json
{
  "status": "ok",
  "database": "connected",
  "uptime": 3600,
  "timestamp": "2026-08-19T10:00:00.000Z",
  "version": "0.0.0"
}
```

Returns `503` with `"status": "degraded"` if database is disconnected.

Does **not** expose credentials, env vars, or stack traces.

---

## Security Notes

- `.env`, `.git/`, `server/`, `node_modules/`, `storage/`, `uploads/` are blocked by Nginx
- Production error responses never include stack traces
- `CORS_ORIGIN` must be set to your exact domain(s)
- Health endpoint exposes only safe operational data
- File downloads require authentication via `/api/files/:id`
- No public static access to uploaded files

---

## Vercel Preview

1. Connect repo to Vercel
2. Set `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGIN` in Vercel project settings
3. Deploy — `vercel.json` routes `/api/*` to `api/index.ts`, serves `dist/`
4. Use a **separate database** for preview; never run `reset:students` against production
