# GrowEasy CSV Importer

AI-powered CSV importer that maps leads from any CSV layout (Facebook Lead
Ads, Google Ads, Excel sheets, real-estate CRM exports, sales reports,
manual spreadsheets) onto the fixed GrowEasy CRM schema.

## Stack

- **Frontend**: Next.js 14 (App Router, TypeScript)
- **Backend**: Node.js + Express (TypeScript)
- **AI**: pluggable provider — OpenAI, Gemini, or Anthropic (switch via env var)
- **CSV parsing**: `csv-parse` (backend, authoritative) / `papaparse` (frontend, preview only)

## Architecture

```
frontend/          Next.js app
  app/page.tsx      4-step flow: upload -> preview -> confirm -> results
  components/       UploadZone, DataTable, StepRail, StatCard
  lib/api.ts         calls backend /api/import
  lib/types.ts        CRM record shape shared with backend

backend/           Express API
  src/server.ts               app entrypoint
  src/routes/import.ts         POST /api/import — upload, parse, extract, skip logic
  src/services/csvParser.ts    CSV -> raw rows (handles quoted commas/newlines)
  src/services/aiExtractor.ts  batches rows to the LLM, prompt, validation, retry
  src/types.ts                 CRM schema + enums
```

Design decisions worth knowing about:

- **No AI call happens until "Confirm"** — the preview step only does
  client-side CSV parsing (papaparse), matching the spec exactly.
- **The skip rule (no email AND no mobile) is enforced in backend code**,
  not left to the AI to decide — this is deterministic and cheap, and
  keeps the AI's job scoped to field mapping rather than business rules.
- **Batching + one retry per failed batch** — `aiExtractor.ts` chunks rows
  (`AI_BATCH_SIZE`, default 25) and retries a failed batch once before
  falling back to empty records for that batch, so one bad batch can't
  crash the whole import.
- **Enum fields are validated in code** — `crm_status` and `data_source`
  are coerced to `null` if the AI returns anything outside the allowed
  list, rather than trusting the raw string.

## Setup

### 1. Backend

```bash
cd backend
cp .env.example .env
# edit .env: set AI_PROVIDER and the matching API key
npm install
npm run dev      # http://localhost:4000
```

### 2. Frontend

```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev      # http://localhost:3000
```

Open `http://localhost:3000`, upload a CSV, preview it, click confirm, and
the results table will show imported vs. skipped records.

## Environment variables (backend/.env)

| Variable | Description |
|---|---|
| `AI_PROVIDER` | `openai` \| `gemini` \| `anthropic` |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | required if provider is `openai` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | required if provider is `gemini` |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | required if provider is `anthropic` |
| `AI_BATCH_SIZE` | rows sent to the LLM per request (default 25) |
| `FRONTEND_ORIGIN` | CORS origin, default `http://localhost:3000` |

## Deploying

- **Frontend** → Vercel: import the `frontend/` folder as the project root,
  set `NEXT_PUBLIC_API_BASE_URL` to your deployed backend URL.
- **Backend** → Railway/Render: import the `backend/` folder, set the env
  vars above, expose the port from `PORT`.

## Not yet implemented (left as follow-ups)

- Automated tests
- Virtualized table for very large CSVs (currently scrolls a bounded-height table)
- Dark mode
- Dockerfiles

## Position applied for

_(fill in: Intern / Full-Time)_
