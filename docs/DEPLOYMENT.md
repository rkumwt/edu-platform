# Deploying on the Mac mini

Everything runs in Docker on one Mac mini. The internet reaches it only
through a **Cloudflare Tunnel**: the Mac makes an outbound connection to
Cloudflare, so there are no open router ports, no static IP and no TLS
certificates to manage.

```
visitor ──https──▶ Cloudflare ──tunnel──▶ cloudflared ─┬─▶ web:3000    yourdomain.com
                                                        ├─▶ admin:3001  admin.yourdomain.com
                                                        └─▶ api:4000    api.yourdomain.com
                                    api ─▶ postgres, redis, storage volume
          migrate (runs on every start, before api)     backup (nightly, ./backups)
```

| Service        | What it does                                                                   |
| -------------- | ------------------------------------------------------------------------------ |
| `postgres`     | PostgreSQL 17, data in the `postgres-data` volume                              |
| `redis`        | Queues (mail, push, imports) and rate limits; AOF persistence                  |
| `migrate`      | `prisma migrate deploy` + idempotent seeders, then exits; the API waits for it |
| `api`          | NestJS API; uploads in the `storage` volume                                    |
| `web`, `admin` | Next.js standalone servers                                                     |
| `cloudflared`  | The tunnel                                                                     |
| `backup`       | Nightly database dump + uploads archive, test-restored, 14-day retention       |

All commands below run from the repo folder on the Mac mini and go through
`./scripts/prod.sh`, which is `docker compose --env-file .env.production -f docker-compose.prod.yml`
plus a few shortcuts (`./scripts/prod.sh help`).

---

## 1. Prepare the Mac mini (once)

1. **macOS settings** so the site survives power cuts and stays awake:
   - System Settings → Energy: turn on _Prevent automatic sleeping when the display is off_
     and _Start up automatically after a power failure_.
   - System Settings → Users & Groups → _Automatically log in as_ your user
     (Docker Desktop runs inside your login session). Keep FileVault on if you like;
     then auto-login is unavailable and you must log in once after each reboot.
   - Or in Terminal: `sudo pmset -a sleep 0 disksleep 0 autorestart 1`
2. **Docker Desktop** (Apple silicon): install, then in Settings:
   - General → _Start Docker Desktop when you sign in_: on.
   - Resources → Memory: **6 GB or more** (Next.js builds need it), Disk: 64 GB+.
3. **Homebrew tools**: `brew install git cloudflared`
4. **Domain on Cloudflare**: the domain's nameservers must point to Cloudflare
   (free plan is fine).

## 2. Get the code

```bash
git clone git@github.com:rkumwt/edu-platform.git ~/edu-platform
cd ~/edu-platform
```

## 3. Create the tunnel (once)

```bash
cloudflared tunnel login                 # opens the browser; pick your domain
cloudflared tunnel create edu            # prints the tunnel ID, writes ~/.cloudflared/<ID>.json
cp ~/.cloudflared/<ID>.json deploy/cloudflared/
cloudflared tunnel route dns edu yourdomain.com
cloudflared tunnel route dns edu admin.yourdomain.com
cloudflared tunnel route dns edu api.yourdomain.com
```

The `route dns` commands create proxied CNAME records pointing at the tunnel.
The credentials JSON is a secret (it's git-ignored); keep a copy in your password manager.

## 4. Configure

```bash
cp .env.production.example .env.production
chmod 600 .env.production
```

Fill in `.env.production`:

- `DOMAIN` (bare, e.g. `rpscprep.in`) and `TUNNEL_ID`.
- `POSTGRES_PASSWORD`: `openssl rand -hex 24`
- `JWT_ACCESS_SECRET`, `STORAGE_SIGNING_SECRET`: `openssl rand -base64 48` (each)
- `TWO_FACTOR_ENCRYPTION_KEY`: `openssl rand -base64 32`
- **SMTP**: your mail provider's SMTP host, port, user and password, and `MAIL_FROM`
  on your domain (set up SPF/DKIM for it at the provider so mail isn't marked spam).
- **Razorpay** live (or `rzp_test_`) keys and the webhook secret.
- Business details (`NEXT_PUBLIC_*`): real legal name, address, phone. They're baked
  into the web build, so rebuild after changing them.
- Optional: Google sign-in.

Values derived from `DOMAIN` (`WEB_URL`, `ADMIN_URL`, `CORS_ORIGINS`, `COOKIE_DOMAIN=.yourdomain.com`,
`STORAGE_PUBLIC_BASE_URL`, `DATABASE_URL`, …) are set in `docker-compose.prod.yml`;
don't add them. The API refuses to start in production if any origin isn't `https://`,
the cookie domain is missing, cookies aren't Secure, or the mock payment gateway is selected,
and it lists every problem in `./scripts/prod.sh logs api`.

Write the tunnel config from the template:

```bash
./scripts/prod.sh tunnel-config
```

## 5. First start

```bash
./scripts/prod.sh build                 # ~10 min the first time
# Web Push keys (once): copy the two lines into .env.production
./scripts/prod.sh run --rm --no-deps api node dist/cli.js push:vapid
./scripts/prod.sh up -d
./scripts/prod.sh ps                    # all "healthy"; migrate "exited (0)"
```

The first `up` creates the database, applies every migration and seeds roles,
permissions and exams. **Demo questions/tests/plans are not seeded in production**
(`SEED_DEMO=false`).

Create the first Super Admin (prints the invite link and emails it):

```bash
./scripts/prod.sh invite-admin you@example.com
```

Open the link, set a password and 2FA, then create plans, tests and content in the admin panel.

> Public pages that list exams/plans are pre-rendered during the build, when the API
> isn't running yet. They show up empty for the first few minutes and fill in on the
> 5-minute revalidation.

### Cloudflare dashboard settings

- SSL/TLS → Edge Certificates: _Always Use HTTPS_ on, minimum TLS 1.2.
- Speed → Optimization: **Rocket Loader off** (it breaks Next.js scripts).
- Network: WebSockets on (default; QR login uses them).
- Caching: leave defaults (Cloudflare doesn't cache HTML or API JSON unless told to).
- Optional extra lock for the admin panel: Zero Trust → Access → an application for
  `admin.yourdomain.com` allowing only your email (free for up to 50 users).

### Provider settings

- **Razorpay** → Webhooks: `https://api.yourdomain.com/api/v1/payments/webhooks/razorpay`,
  events `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed`.
- **Google sign-in** → authorised redirect URI:
  `https://api.yourdomain.com/api/v1/auth/google/callback` (and `GOOGLE_CALLBACK_URL` to the same).

### Check it

```bash
curl -s https://api.yourdomain.com/api/v1/health        # {"status":"ok",...}
./scripts/prod.sh backup && ./scripts/prod.sh verify-backup   # first backup + test restore
```

- Visit the site, sign up, receive the verification email.
- Check headers at https://securityheaders.com (HSTS, CSP frame-ancestors, nosniff, …).
- In Chrome on the live site: Settings → Notifications → enable and send a test push.

## 6. Updating

```bash
cd ~/edu-platform
git pull
./scripts/prod.sh up -d --build
```

`up` rebuilds changed images, runs `migrate` (pending migrations + seeders) and
restarts the API only if it succeeded. If a migration fails the old containers
keep running; see `./scripts/prod.sh logs migrate`.

Migrations only go forward. To roll back a release, check out the previous
commit and `up -d --build`; if that release's migration changed data, restore the
backup taken before the update (`./scripts/prod.sh backup` before risky updates).

Clean up old images occasionally: `docker image prune -f`.

## 7. Backups and restore

The `backup` service runs every night at `BACKUP_TIME_UTC` (default 21:00 UTC = 02:30 IST) and writes:

```
backups/db/edu-YYYYMMDD-HHMMSS.dump              # pg_dump custom format
backups/storage/storage-YYYYMMDD-HHMMSS.tar.gz   # every uploaded file
```

After each run it **test-restores the dump into a scratch database** (`edu_restore_check`),
checks the migrations table and the number of tables, lists the uploads archive, and
drops the scratch database. Results are in `./scripts/prod.sh logs backup`. Backups
older than `BACKUP_RETENTION_DAYS` (14) are deleted, but only after a successful run.

```bash
./scripts/prod.sh backup                                  # back up now
./scripts/prod.sh verify-backup                           # test the latest backup
./scripts/prod.sh verify-backup backups/db/edu-20261202-210000.dump
```

**Keep a copy off the Mac mini.** `./backups` is a plain folder: include it in
Time Machine on an external disk, or copy it regularly to another machine or
cloud storage of your choice. Backups contain personal data, so keep that
destination encrypted.

Also keep these outside the Mac mini (password manager): `.env.production`
(especially `TWO_FACTOR_ENCRYPTION_KEY`, `STORAGE_SIGNING_SECRET`, the VAPID keys)
and `deploy/cloudflared/<ID>.json`. A database restore without the same
`TWO_FACTOR_ENCRYPTION_KEY` means every admin must set up 2FA again.

### Restore

```bash
./scripts/prod.sh restore                                  # latest database + uploads
./scripts/prod.sh restore backups/db/edu-20261202-210000.dump backups/storage/storage-20261202-210000.tar.gz
./scripts/prod.sh restore backups/db/edu-20261202-210000.dump none   # database only
```

It asks you to type `RESTORE`, stops the tunnel and apps, replaces the database
(drop + recreate + `pg_restore`) and the uploads volume, then starts everything
again. `migrate` re-applies any migrations newer than the backup.

### Moving to a new machine

Steps 1–4 on the new Mac (reuse `.env.production` and the tunnel JSON), copy
`backups/` over, `./scripts/prod.sh up -d --build`, then `./scripts/prod.sh restore`.
Stop the old machine's stack first: two connectors for the same tunnel would split traffic.

## 8. Logs and monitoring

```bash
./scripts/prod.sh ps
./scripts/prod.sh logs -f api              # JSON logs (pino); also web, admin, migrate, backup, cloudflared
./scripts/prod.sh logs --since 1h api | grep '"level":50'   # errors
docker stats
```

Container logs rotate automatically (5 × 10 MB per service). Every service has
`restart: unless-stopped`, and api/web/admin/postgres/redis have healthchecks.
For an outside uptime check, point any monitor at `https://api.yourdomain.com/api/v1/health`
(503 means the database or Redis is down).

## 9. Security checklist

- No host ports are published; only `cloudflared` talks to the outside.
- API: Helmet headers (HSTS, CSP for API responses, `nosniff`, same-site CORP), CORS
  limited to `https://yourdomain.com` and `https://admin.yourdomain.com`, cookies
  `Secure; HttpOnly; SameSite=Lax; Domain=.yourdomain.com`, rate limits per real visitor IP
  (from Cloudflare's `X-Forwarded-For`, trusted only from the private Docker network).
- Web/admin: `X-Frame-Options: DENY`, `frame-ancestors 'none'`, HSTS, strict referrer
  and permissions policies; admin pages also send `X-Robots-Tag: noindex`.
- Images run as the unprivileged `node` user; only the uploads folder is writable.
- `.env.production` is `chmod 600`, git-ignored and never copied into images (`.dockerignore`).
- Keep macOS and Docker Desktop updated; `git pull && ./scripts/prod.sh up -d --build --pull always`
  also refreshes the base images.

## Troubleshooting

| Symptom                     | Check                                                                                                     |
| --------------------------- | --------------------------------------------------------------------------------------------------------- |
| `api` keeps restarting      | `./scripts/prod.sh logs api`: the env validation lists every bad variable                                 |
| `migrate` exited 1          | `./scripts/prod.sh logs migrate`; fix, then `./scripts/prod.sh up -d`                                     |
| Cloudflare error 1033       | Tunnel not connected: `./scripts/prod.sh logs cloudflared` (credentials JSON name must match `TUNNEL_ID`) |
| 502 from Cloudflare         | Tunnel up but the service isn't: `./scripts/prod.sh ps`                                                   |
| Logged out on every refresh | `DOMAIN` must be the bare domain; cookies are set on `.DOMAIN`                                            |
| Emails not arriving         | `./scripts/prod.sh exec api node dist/cli.js mail:test you@example.com`                                   |
| Build killed / exit 137     | Give Docker Desktop more memory (step 1)                                                                  |
