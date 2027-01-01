# Genesis Lab

Genesis Lab is an educational scientific simulation and research workspace. Genome Foundry is an independent computational genomics division documented in [`docs/GENOME-FOUNDRY.md`](docs/GENOME-FOUNDRY.md).

## Local execution

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
```

Tests:

```bash
bun test src/tests
```

Do not deploy unfinished work or change production deployment settings without explicit approval.

## Research Copilot

Genesis Research Copilot is documented in [`docs/RESEARCH-COPILOT.md`](docs/RESEARCH-COPILOT.md).

The only secret the owner must supply for AI calls is the server-side environment variable `PPQ_API_KEY`. Also set `COPILOT_ADMIN_EMAILS` so only authorised accounts can use the shared PPQ balance. Never put the API key in frontend code or Git.

Independent Vercel hosting is documented in [`docs/VERCEL-DEPLOYMENT.md`](docs/VERCEL-DEPLOYMENT.md). The Vercel project needs `DATABASE_URL` and `SESSION_SECRET` in addition to the Copilot variables.

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
