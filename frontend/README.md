# DriftWatch — Frontend

React 19 + TypeScript + Vite dashboard for [DriftWatch](../README.md).

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Env

See [`.env.production`](.env.production) and the root [README](../README.md#configuration). Set `VITE_API_URL` to your API base (e.g. `http://localhost:8000/api` or `/api` on Vercel with rewrites).

## Run comparison

Open `/compare` during development. The comparison also builds independently of the main app, without API, authentication or telemetry. From this directory with Node 22.18 or later in the 22.x series, run

```bash
node --test tests/runComparison.test.mjs
node build-comparison.mjs
```

Serve `dist/compare/` as static files and open `comparison.html`. For directory hosting, rename that file to `index.html` and keep `assets/` alongside it.
