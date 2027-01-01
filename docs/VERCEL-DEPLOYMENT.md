# Independent Vercel deployment

The Vercel site (`https://genesis-lab-i7nm.vercel.app/`) hosts the Genesis Lab frontend and a serverless `/api` adapter around the existing Express backend. It does not use JRECO infrastructure.

The browser calls same-origin `/api/*`. `PPQ_API_KEY` stays on the server.

## Required Vercel environment variables

Set these in the Vercel project → Settings → Environment Variables. Reuse any values that are already present.

| Variable | Required | Purpose |
|----------|----------|---------|
| `DATABASE_URL` | Yes | Independent PostgreSQL connection string. `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `DATABASE_URL_UNPOOLED`, or `POSTGRES_URL_NON_POOLING` are accepted aliases. |
| `SESSION_SECRET` | Yes | At least 16 characters. Used to hash session tokens. |
| `PPQ_API_KEY` | Required for Copilot AI calls | Server-side PayPerQ key. Never expose it to the frontend. |
| `COPILOT_ADMIN_EMAILS` | Required to spend Copilot credits | Comma-separated administrator emails. |
| `COPILOT_ALLOWED_EMAILS` | Optional | Extra authorised researcher emails. |
| `ALLOWED_ORIGIN` | Optional | Comma-separated browser origins. If omitted, Vercel production and preview URLs are used. |
| `COOKIE_SECURE` | Optional | Defaults to true in production. |
| `PPQ_BASE_URL` | Optional | Defaults to `https://api.ppq.ai/v1`. |
| `PPQ_RESEARCH_MODEL` | Optional | Defaults to `openai/gpt-6.2-sol`. |
| `PPQ_ECONOMICAL_MODEL` | Optional | Defaults to `openai/gpt-6-luna`. |
| `COPILOT_DAILY_LIMIT_USD` | Optional | Defaults to `1`. |
| `COPILOT_MONTHLY_LIMIT_USD` | Optional | Defaults to `10`. |

Do not set `VITE_PPQ_API_KEY` or any other frontend variable containing the PPQ key.

## PostgreSQL provisioning

1. Create an independent PostgreSQL database (Neon, Vercel Postgres, Supabase, or another hosted Postgres). Do not point this Vercel project at the JRECO database.
2. Copy the pooled or direct connection string into `DATABASE_URL`. Enable SSL if the provider requires it; the serverless adapter enables SSL automatically for hosted URLs.
3. Redeploy. On the first `/api` request the adapter applies `backend/src/db/migrations/*.sql`, including Copilot spending tables.
4. Confirm `GET /api/health` returns JSON with `"database":"up"`.
5. Confirm `GET /api/copilot/status` returns JSON rather than HTTP 404.

If `DATABASE_URL` or `SESSION_SECRET` is missing, `/api/health` returns HTTP 503 JSON describing the configuration problem. That is distinct from the previous HTTP 404, which meant the API was not deployed at all.

## Local serverless-style check

```bash
cd backend
# configure backend/.env with DATABASE_URL and SESSION_SECRET
bun run migrate
bun run dev
```

The Vite dev server proxies `/api` to `http://127.0.0.1:3100`.
