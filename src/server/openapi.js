function validationToSchema(validation = {}) {
  const required = [];
  const properties = {};

  for (const [field, rules] of Object.entries(validation)) {
    if (rules.required) {
      required.push(field);
    }
    properties[field] = {
      type: rules.type || "string"
    };
    if (rules.pattern) {
      properties[field].pattern = rules.pattern;
    }
    if (rules.enum) {
      properties[field].enum = rules.enum;
    }
    if (rules.minLength != null) {
      properties[field].minLength = rules.minLength;
    }
    if (rules.maxLength != null) {
      properties[field].maxLength = rules.maxLength;
    }
  }

  return {
    type: "object",
    required,
    properties
  };
}

function generateOpenApi(workflows = [], serverUrl = "http://localhost:3000") {
  const paths = {
    "/health": {
      get: {
        summary: "Health check",
        responses: {
          200: {
            description: "Service is healthy"
          }
        }
      }
    },
    "/workflows": {
      get: {
        summary: "List configured workflows",
        responses: {
          200: {
            description: "Workflow catalog"
          }
        }
      }
    },
    "/metrics": {
      get: {
        summary: "Runtime counters and latency metrics",
        responses: {
          200: {
            description: "Metrics snapshot"
          }
        }
      }
    },
    "/agent/configs": {
      post: {
        summary: "Generate a draft workflow config from natural language",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["prompt"],
                properties: {
                  prompt: { type: "string" }
                }
              }
            }
          }
        },
        responses: {
          200: {
            description: "Draft config and recommendations"
          }
        }
      }
    }
  };

  for (const workflow of workflows) {
    const method = workflow.method.toLowerCase();
    paths[workflow.path] = paths[workflow.path] || {};
    paths[workflow.path][method] = {
      summary: workflow.name || workflow.id,
      description: workflow.description || "",
      tags: workflow.tags || ["workflows"],
      security: workflow.auth?.type === "apiKey" ? [{ ApiKeyAuth: [] }] : [],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: validationToSchema(workflow.validation?.body || {})
          }
        }
      },
      responses: {
        200: {
          description: "Standard orchestration response"
        },
        400: {
          description: "Validation error"
        },
        401: {
          description: "Authentication error"
        },
        429: {
          description: "Rate limit error"
        },
        502: {
          description: "Downstream or workflow error"
        }
      }
    };
  }

  return {
    openapi: "3.0.3",
    info: {
      title: "Low-Code API Orchestration Platform",
      version: "1.0.0",
      description: "Dynamic REST APIs created from workflow configuration."
    },
    servers: [
      {
        url: serverUrl
      }
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: "apiKey",
          in: "header",
          name: "x-api-key"
        }
      }
    },
    paths
  };
}

function docsHtml(workflows = []) {
  const links = workflows
    .map((workflow) => `<li><code>${workflow.method}</code> ${workflow.path} - ${workflow.name || workflow.id}</li>`)
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Low-Code API Orchestrator Docs</title>
  <style>
    body { font-family: Inter, Segoe UI, Arial, sans-serif; margin: 32px; color: #1f2937; line-height: 1.5; }
    code, pre { background: #f3f4f6; border-radius: 6px; }
    code { padding: 2px 5px; }
    pre { padding: 16px; overflow: auto; }
    a { color: #0f766e; }
  </style>
</head>
<body>
  <h1>Low-Code API Orchestrator</h1>
  <p>Dynamic endpoints are loaded from JSON config files in <code>config/workflows</code>.</p>
  <h2>Configured Endpoints</h2>
  <ul>${links}</ul>
  <h2>OpenAPI</h2>
  <p>Machine-readable docs are available at <a href="/openapi.json">/openapi.json</a>.</p>
  <pre id="openapi">Loading...</pre>
  <script>
    fetch('/openapi.json').then((response) => response.json()).then((spec) => {
      document.getElementById('openapi').textContent = JSON.stringify(spec, null, 2);
    });
  </script>
</body>
</html>`;
}

module.exports = {
  docsHtml,
  generateOpenApi
};
