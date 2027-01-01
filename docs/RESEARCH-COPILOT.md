# Genesis Research Copilot

Genesis Research Copilot is an AI-assisted study-design and interpretation layer for Genesis Lab. It uses the PayPerQ (PPQ) API through the existing Genesis backend. The browser never receives the PPQ API key.

## Required server configuration

The production frontend talks to `/api/` on the same host. On the independent Vercel deployment this is served by the serverless adapter documented in [`VERCEL-DEPLOYMENT.md`](VERCEL-DEPLOYMENT.md). Configure these on the backend host:

| Variable | Purpose |
|----------|---------|
| `PPQ_API_KEY` | **Required for AI calls.** Server-side PPQ credential. |
| `COPILOT_ADMIN_EMAILS` | Comma-separated administrator emails. Required to spend credits and change limits. |
| `COPILOT_ALLOWED_EMAILS` | Optional extra authorised researcher emails. |
| `PPQ_BASE_URL` | Defaults to `https://api.ppq.ai/v1` |
| `PPQ_RESEARCH_MODEL` | Defaults to `openai/gpt-6.2-sol` |
| `PPQ_ECONOMICAL_MODEL` | Defaults to `openai/gpt-6-luna` |
| `COPILOT_DAILY_LIMIT_USD` | Default local daily cap (`1`) |
| `COPILOT_MONTHLY_LIMIT_USD` | Default local monthly cap (`10`) |

If `PPQ_API_KEY` is already present in the protected server environment, reuse it. Do not commit `.env` files. Do not depend on JRECO for the Vercel deployment.

After deploying backend code, apply migrations:

```bash
cd backend
bun run migrate
```

## Access control

Copilot AI endpoints require a signed-in Genesis account whose email is listed as an administrator or authorised researcher. Public visitors cannot spend the owner's API credits.

Application spending limits, rate limits, duplicate-request protection, output-token caps, and expensive-request approval are **local protections**. They do not control other applications that share the same PPQ account.

## Scientific integrity

- Retrieved PubMed, Europe PMC, NCBI Gene, ClinVar, GWAS Catalog, Ensembl, and UniProt records are used to verify citations.
- Unverified publications, DOIs, and associations are rejected.
- Causal variants and statistical associations are labelled separately.
- Gene removal is not treated as disease elimination.
- Numerical findings come only from Genesis simulation engines.
- In silico results are not clinical validation, treatment evidence, or proof of a cure.

Uploaded genomic variants remain on-device and are not sent to the Copilot.
