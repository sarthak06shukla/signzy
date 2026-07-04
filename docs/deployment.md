# Deployment Guide

This project does not require a database for the assignment demo.

Stateful pieces are intentionally in memory:

- Workflow definitions are JSON files under `config/workflows`.
- Vendor APIs are mocked inside the same service.
- Cache, rate limits, metrics, and execution logs reset when the process restarts.

For production, replace in-memory cache/rate-limit/log storage with Redis or a database. For this assignment, deploying a single web service is enough.

## Render Deployment

1. Push this repository to GitHub.
2. Open Render and create a new Web Service from the GitHub repo.
3. Render will detect `render.yaml`; approve the blueprint settings.
4. If creating manually, use:

```text
Runtime: Node
Build Command: npm install
Start Command: npm start
Health Check Path: /health
```

Environment variables:

```text
NODE_ENV=production
API_KEYS=demo-key,company-review-key
WORKFLOW_DIR=config/workflows
VENDOR_A_KEY=vendor-a-demo-secret
VENDOR_B_KEY=vendor-b-demo-secret
```

After deploy, verify:

```text
https://your-render-url.onrender.com/health
https://your-render-url.onrender.com/docs
https://your-render-url.onrender.com/openapi.json
```

## PDF Screenshot Checklist

- Render service deployed successfully.
- `/health` showing `status: ok`.
- `/docs` page.
- `/openapi.json` with dynamic routes.
- Postman or curl response for `/api/v1/verify-pan`.
- Postman or curl response for `/api/v1/verify-aadhaar`.
- Postman or curl response for `/api/v1/document-intelligence`.
- Local `npm test` output showing all tests passing.
