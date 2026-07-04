# Low-Code API Orchestration Platform

Config-driven REST API orchestration platform for KYC-style integrations. Users define APIs in JSON config, and the engine handles request validation, field mapping, downstream HTTP calls, conditional/parallel execution, response transformation, retries, caching, logging, auth, metrics, OpenAPI docs, and standardized responses.

The implementation is intentionally dependency-light: it uses built-in Node.js APIs only, so reviewers can run it without installing a framework.

## Quick Start

```bash
npm start
```

Server defaults:

- Base URL: `http://localhost:3000`
- API key header: `x-api-key: demo-key`
- Docs: `http://localhost:3000/docs`
- OpenAPI JSON: `http://localhost:3000/openapi.json`

Run tests:

```bash
npm test
```

## Implemented Requirements

- Dynamic API creation through config files in `config/workflows`
- Request validation with type, required, enum, pattern, and length rules
- Request and response field mapping with JSON-path-like expressions
- HTTP API invocation through real in-process mock vendors
- Multiple API orchestration with serial, conditional, and parallel steps
- Conditional execution through `when` clauses
- Error handling with standardized JSON errors
- Retry mechanism per HTTP step
- Standardized response format
- Execution logging at `/executions`
- API key authentication
- Rate limiting
- Caching
- Metrics endpoint
- OpenAPI generation
- Workflow versioning
- Webhook step support
- Plugin architecture
- Docker, CI, and Kubernetes sample deployment
- Agentic helper endpoints for config generation, config validation, recommendations, and test case generation

## Main Dynamic APIs

```text
POST /api/v1/verify-pan
POST /api/v1/verify-aadhaar
POST /api/v1/document-intelligence
```

Example:

```bash
curl -X POST http://localhost:3000/api/v1/verify-pan \
  -H "content-type: application/json" \
  -H "x-api-key: demo-key" \
  -d "{\"pan\":\"ABCDE1234F\",\"consent\":true}"
```

## Config Example

```json
{
  "id": "pan-verification",
  "version": "1.0.0",
  "method": "POST",
  "path": "/api/v1/verify-pan",
  "validation": {
    "body": {
      "pan": {
        "required": true,
        "type": "string",
        "pattern": "^[A-Z]{5}[0-9]{4}[A-Z]$"
      }
    }
  },
  "steps": [
    {
      "id": "vendorA",
      "type": "http",
      "method": "POST",
      "url": "/mock/vendor-a/pan",
      "request": {
        "body": {
          "pan": "$.request.body.pan"
        }
      }
    }
  ],
  "response": {
    "status": 200,
    "body": "$.steps.vendorA.body"
  }
}
```

## Project Structure

```text
config/workflows/        Sample low-code workflow definitions
docs/                    Architecture, API docs, and sample requests
src/agent/               Deterministic AI-agent helper
src/config/              Config loader and config validation
src/engine/              Orchestration engine, mapper, retries, cache, plugins
src/server/              HTTP server, auth, OpenAPI, mock vendors
tests/                   Node test suite
```

## Architecture

```mermaid
flowchart LR
  Client["Client API Request"] --> Server["HTTP Server"]
  Server --> Auth["Auth + Rate Limit"]
  Auth --> Validator["Request Validator"]
  Validator --> Engine["Workflow Orchestrator"]
  Engine --> Mapper["Field Mapper"]
  Engine --> Cache["TTL Cache"]
  Engine --> VendorA["Vendor A Mock API"]
  Engine --> VendorB["Vendor B Mock API"]
  Engine --> OCR["OCR Mock API"]
  Engine --> Fraud["Fraud Mock API"]
  Engine --> Face["Face Match Mock API"]
  Engine --> Plugins["Plugin Registry"]
  Engine --> Response["Standard Response"]
  Response --> Client
```

## Agentic AI Bonus

The deterministic agent endpoints simulate the requested agent behavior without external API keys:

```bash
curl -X POST http://localhost:3000/agent/configs \
  -H "content-type: application/json" \
  -d "{\"prompt\":\"Create an API that validates PAN using Vendor A\"}"
```

Supported agent routes:

- `POST /agent/configs`
- `POST /agent/validate-config`
- `POST /agent/generate-tests`

## Docker

```bash
docker build -t low-code-api-orchestrator .
docker run -p 3000:3000 -e API_KEYS=demo-key low-code-api-orchestrator
```

Or:

```bash
docker compose up --build
```

## Deployment

No database is required for the assignment deployment. See [docs/deployment.md](docs/deployment.md) for Render deployment steps and the PDF screenshot checklist.
