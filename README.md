# On-call

Rotation scheduling for on-call teams. Weekly handoffs, overrides, and an audit log. Built with Next.js (App Router), Postgres (Neon on Vercel), and Drizzle.

## Run locally

Requirements: Node 20+ and a Postgres database (local, Docker, or a Neon branch).

```bash
npm install
cp .env.example .env.local   # then edit DATABASE_URL and AUTH_SECRET
npm run db:migrate           # creates the tables
npm run admin:create -- you@company.com "Your Name"   # prints a one-time password
npm run dev                  # http://localhost:3000
```

`.env.local`:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `AUTH_SECRET` | 32+ character secret used to sign session cookies |
| `ONCALL_TIMEZONE` | Company timezone for handoffs, e.g. `Europe/London` |

## Scripts

- `npm run dev`: development server
- `npm run build` / `npm run start`: production build and server
- `npm test`: rotation logic unit tests
- `npm run typecheck`, `npm run lint`
- `npm run db:generate`: create a migration after changing `src/lib/db/schema.ts`
- `npm run db:migrate`: apply migrations
- `npm run admin:create -- email "Name"`: create an admin, or reset an existing admin's password

## Rules

- **Handoff:** every rotation hands off Monday 09:00 in `ONCALL_TIMEZONE`.
- **Rotation:** members take turns in order. Each person can be in only one rotation.
- **Adding a member:** they join at the end of the cycle. The current on-call keeps their period, and future periods are rebuilt.
- **Invites:** adding an email that has no account creates an invite. When that person registers, an admin must approve the account before login works.
- **Overrides:** any custom time range, in the future only. Where two overlap, the newest wins. Overrides for someone who is removed from the rotation are dropped.
- **Roles:** admins manage everything. Engineers manage shifts, members, and overrides. Only admins manage users and roles.

## Deploy to Vercel

1. Create a Neon Postgres database (Vercel Marketplace or neon.tech) and copy its pooled connection string.
2. Import the repo in Vercel. Set `DATABASE_URL`, `AUTH_SECRET`, and `ONCALL_TIMEZONE` in the project settings.
3. Run `npm run db:migrate` against the production database, with its URL in `.env.local`, before the first use.
4. Create the first admin with `npm run admin:create` against the production database.

## Run in Docker (internal network)

Runs the app and Postgres with Docker Compose. Other people on your network can reach it at `http://<host-ip>:<APP_PORT>`.

```bash
cp .env.example .env
# Edit .env: set AUTH_SECRET (openssl rand -hex 32) and POSTGRES_PASSWORD.
docker compose up -d --build                  # starts db, runs migrations, starts app
docker compose run --rm tools npm run admin:create -- you@company.com "Your Name"
```

Open `http://localhost:3000` (or `APP_PORT` from `.env`). Other people use `http://<your-ip>:<APP_PORT>`.

- Data lives in the `pgdata` Docker volume. `docker compose down` keeps it. `docker compose down -v` deletes it.
- After changing the schema, run `npm run db:generate` locally, then `docker compose up -d --build migrate`.
- Plain `http` needs `COOKIE_SECURE=false` in `.env`, which is the default there. If you put the app behind HTTPS, set it to `true`.
- The host firewall must allow the `APP_PORT` port for other machines to connect.
- Docker Desktop must be running for the app to stay available. For a team, run the compose stack on a server instead.

## Donate

This project is **free**: no paid plans, no subscriptions, no paywalled features. The only way to support it is a voluntary donation. If it's useful to you, you can donate in crypto:

| Network | Address |
|---|---|
| Bitcoin (BTC) | `bc1qxgn962xn2lmpuj7fva3p2xch076xceg3zkeaqg` |
| Ethereum (ETH) | `0xb3992DC41E971311C504800c648b6ECF20C2aD8A` |
| Solana (SOL) | `4xwvG5AGm1EESzfjMLPbgA5cdPrvi6KgWZX7p2Rp65Nu` |

Send each coin only on its own network, and double-check the address before sending. Donations are voluntary and don't unlock anything; they help keep the software going.
