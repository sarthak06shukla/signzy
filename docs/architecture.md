# Architecture

The platform separates the HTTP layer from the orchestration engine. Config files define public routes, validation rules, auth policy, rate limits, workflow steps, request mappings, response mappings, and optional cache or retry behavior.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as HTTP Server
  participant V as Validator
  participant O as Orchestrator
  participant M as Mapper
  participant D as Downstream APIs
  participant P as Plugins

  C->>S: POST /api/v1/verify-pan
  S->>S: API key auth and rate limit
  S->>V: Validate request body from config
  V-->>S: Valid payload
  S->>O: Execute configured workflow
  O->>M: Map client request to vendor payload
  O->>D: HTTP call with retry/cache
  D-->>O: Vendor response
  O->>P: Optional plugin step
  O->>M: Map vendor data to final response
  O-->>S: Standard response
  S-->>C: JSON response
```

## Core Modules

- `src/server/application.js` owns HTTP routing, CORS, health checks, docs, agent routes, mock vendor routes, and dynamic workflow dispatch.
- `src/config/workflow-loader.js` reads JSON config files and validates them at startup.
- `src/engine/orchestrator.js` executes workflow steps and produces standardized responses.
- `src/engine/expression.js` maps request, response, and step fields using JSON-path-like expressions.
- `src/engine/http-client.js` performs downstream HTTP calls with timeout and retry support.
- `src/engine/plugins.js` provides a small plugin registry for reusable domain logic.
- `src/agent/workflow-agent.js` provides deterministic agent-style config generation and recommendations.

## Workflow Step Types

- `http`: Invokes a downstream REST API.
- `transform`: Builds a new object using mapping expressions.
- `parallel`: Runs multiple child steps concurrently.
- `plugin`: Calls a registered local plugin.
- `webhook`: Posts a workflow result to a callback URL.

## Design Choices

- JSON config keeps endpoints changeable without code changes.
- In-memory cache/rate-limit/logging are intentionally simple for assignment review. They can be swapped for Redis, Kafka, or a database without changing workflow config.
- Mock vendors are served through HTTP endpoints, so the engine still exercises real HTTP invocation.
- Standard response envelopes protect clients from vendor-specific response shapes.
