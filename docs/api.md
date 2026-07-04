# API Documentation

All dynamic workflow endpoints use:

```text
x-api-key: demo-key
content-type: application/json
```

## Platform Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Health check |
| GET | `/docs` | Human-readable docs page |
| GET | `/openapi.json` | Generated OpenAPI spec |
| GET | `/metrics` | Runtime counters and latency |
| GET | `/workflows` | Workflow catalog |
| GET | `/workflows/:id` | Raw workflow config |
| GET | `/executions` | Recent execution logs |
| GET | `/executions/:id` | Execution details |
| GET | `/plugins` | Registered plugins |
| POST | `/agent/configs` | Generate workflow config from natural language |
| POST | `/agent/validate-config` | Validate a workflow config |
| POST | `/agent/generate-tests` | Generate basic test cases |

## PAN Verification

```bash
curl -X POST http://localhost:3000/api/v1/verify-pan \
  -H "content-type: application/json" \
  -H "x-api-key: demo-key" \
  -d "{\"pan\":\"ABCDE1234F\",\"consent\":true}"
```

## Aadhaar With GST Enrichment

```bash
curl -X POST http://localhost:3000/api/v1/verify-aadhaar \
  -H "content-type: application/json" \
  -H "x-api-key: demo-key" \
  -d "{\"aadhaar\":\"234567890123\",\"consent\":true}"
```

## Document Intelligence

```bash
curl -X POST http://localhost:3000/api/v1/document-intelligence \
  -H "content-type: application/json" \
  -H "x-api-key: demo-key" \
  -d "{\"documentId\":\"doc-ok-001\",\"documentType\":\"PAN\",\"documentImageBase64\":\"ZmFrZS1pbWFnZQ==\",\"selfieId\":\"selfie-001\"}"
```

## Standard Response Shape

```json
{
  "success": true,
  "requestId": "uuid",
  "workflow": {
    "id": "pan-verification",
    "version": "1.0.0"
  },
  "data": {},
  "error": null,
  "meta": {
    "timestamp": "2026-01-01T00:00:00.000Z",
    "durationMs": 20,
    "trace": []
  }
}
```

## Standard Error Shape

```json
{
  "success": false,
  "requestId": "uuid",
  "data": null,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": []
  },
  "meta": {
    "timestamp": "2026-01-01T00:00:00.000Z"
  }
}
```
