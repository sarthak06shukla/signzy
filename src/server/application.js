const http = require("node:http");
const { randomUUID } = require("node:crypto");
const { WorkflowOrchestrator } = require("../engine/orchestrator");
const { HttpStepClient } = require("../engine/http-client");
const { MemoryCache } = require("../engine/cache");
const { MetricsRegistry } = require("../engine/metrics");
const { ExecutionLog } = require("../engine/execution-log");
const { RateLimiter } = require("../engine/rate-limiter");
const { createPluginRegistry } = require("../engine/plugins");
const { assertValidPayload } = require("../engine/validator");
const { AppError } = require("../engine/errors");
const { createLogger } = require("../engine/logger");
const { docsHtml, generateOpenApi } = require("./openapi");
const { authenticate, enforceRateLimit } = require("./auth");
const { matchWorkflow, matchPath } = require("./router");
const { normalizeHeaders, queryToObject, readJsonBody, sendHtml, sendJson } = require("./http-utils");
const { handleMockVendor } = require("./mock-vendors");
const {
  draftWorkflowFromPrompt,
  generateTestCases,
  recommendImprovements,
  validateConfig
} = require("../agent/workflow-agent");

function workflowSummary(workflow) {
  return {
    id: workflow.id,
    version: workflow.version,
    name: workflow.name,
    method: workflow.method,
    path: workflow.path,
    description: workflow.description,
    tags: workflow.tags || [],
    auth: workflow.auth || { type: "none" },
    steps: (workflow.steps || []).map((step) => ({
      id: step.id,
      type: step.type
    }))
  };
}

function errorPayload(error, requestId) {
  return {
    success: false,
    requestId,
    data: null,
    error: {
      code: error.code || "INTERNAL_ERROR",
      message: error.message,
      details: error.details || null
    },
    meta: {
      timestamp: new Date().toISOString()
    }
  };
}

function createApplication(options = {}) {
  const workflows = options.workflows || [];
  const logger = options.logger || createLogger();
  const cache = options.cache || new MemoryCache();
  const metrics = options.metrics || new MetricsRegistry();
  const executionLog = options.executionLog || new ExecutionLog();
  const rateLimiter = options.rateLimiter || new RateLimiter();
  const plugins = options.plugins || createPluginRegistry();
  const httpClient = options.httpClient || new HttpStepClient();
  const orchestrator = options.orchestrator || new WorkflowOrchestrator({
    httpClient,
    cache,
    logger,
    metrics,
    executionLog,
    plugins
  });

  async function handler(req, res) {
    metrics.increment("requestsTotal");

    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
        "access-control-allow-headers": "content-type,x-api-key,authorization"
      });
      res.end();
      return;
    }

    const requestId = req.headers["x-request-id"] || randomUUID();
    const url = new URL(req.url, `http://${req.headers.host || "127.0.0.1"}`);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    try {
      if (req.method === "GET" && pathname === "/health") {
        return sendJson(res, 200, {
          status: "ok",
          workflows: workflows.length,
          uptimeSeconds: Math.round(process.uptime())
        });
      }

      if (req.method === "GET" && pathname === "/docs") {
        return sendHtml(res, 200, docsHtml(workflows));
      }

      if (req.method === "GET" && pathname === "/openapi.json") {
        const protocol = req.headers["x-forwarded-proto"] || "http";
        const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost:3000";
        return sendJson(res, 200, generateOpenApi(workflows, `${protocol}://${host}`));
      }

      if (req.method === "GET" && pathname === "/metrics") {
        return sendJson(res, 200, metrics.snapshot());
      }

      if (req.method === "GET" && pathname === "/plugins") {
        return sendJson(res, 200, {
          plugins: plugins.list()
        });
      }

      if (req.method === "GET" && pathname === "/workflows") {
        return sendJson(res, 200, {
          workflows: workflows.map(workflowSummary)
        });
      }

      const workflowDetailMatch = matchPath("/workflows/:id", pathname);
      if (req.method === "GET" && workflowDetailMatch) {
        const workflow = workflows.find((item) => item.id === workflowDetailMatch.id);
        return workflow
          ? sendJson(res, 200, workflow)
          : sendJson(res, 404, { error: { code: "WORKFLOW_NOT_FOUND" } });
      }

      if (req.method === "GET" && pathname === "/executions") {
        return sendJson(res, 200, {
          executions: executionLog.list()
        });
      }

      const executionMatch = matchPath("/executions/:id", pathname);
      if (req.method === "GET" && executionMatch) {
        const record = executionLog.get(executionMatch.id);
        return record
          ? sendJson(res, 200, record)
          : sendJson(res, 404, { error: { code: "EXECUTION_NOT_FOUND" } });
      }

      if (pathname.startsWith("/agent/")) {
        return await handleAgentRoute(req, res, pathname);
      }

      if (pathname.startsWith("/mock/")) {
        const body = await readJsonBody(req);
        return handleMockVendor(req, res, pathname, body);
      }

      const workflowMatch = matchWorkflow(workflows, req.method, pathname);
      if (!workflowMatch) {
        return sendJson(res, 404, {
          success: false,
          requestId,
          error: {
            code: "ROUTE_NOT_FOUND",
            message: `${req.method} ${pathname} is not configured`
          }
        });
      }

      return await handleWorkflowRoute(req, res, url, workflowMatch.workflow, workflowMatch.params, requestId);
    } catch (error) {
      logger.error("request_failed", {
        requestId,
        method: req.method,
        path: pathname,
        error: error.message
      });

      const statusCode = error.statusCode || (error instanceof AppError ? error.statusCode : 500);
      return sendJson(res, statusCode, errorPayload(error, requestId));
    }
  }

  async function handleWorkflowRoute(req, res, url, workflow, params, requestId) {
    const authContext = authenticate(req, workflow);
    const rateDecision = enforceRateLimit(rateLimiter, req, workflow, authContext);
    const body = await readJsonBody(req);
    assertValidPayload(workflow.validation?.body || {}, body);

    const protocol = req.headers["x-forwarded-proto"] || "http";
    const baseUrl = `${protocol}://${req.headers.host || "127.0.0.1"}`;
    const requestContext = {
      baseUrl,
      auth: authContext,
      rateLimit: rateDecision,
      request: {
        id: requestId,
        method: req.method,
        path: url.pathname,
        query: queryToObject(url.searchParams),
        params,
        headers: normalizeHeaders(req.headers),
        body,
        receivedAt: new Date().toISOString()
      }
    };

    const result = await orchestrator.execute(workflow, requestContext);
    logger.info("workflow_completed", {
      requestId,
      workflowId: workflow.id,
      success: result.body.success,
      status: result.status
    });
    return sendJson(res, result.status, result.body, {
      "x-request-id": requestId,
      "x-ratelimit-limit": String(rateDecision.limit),
      "x-ratelimit-remaining": String(rateDecision.remaining)
    });
  }

  async function handleAgentRoute(req, res, pathname) {
    if (req.method !== "POST") {
      return sendJson(res, 405, {
        error: {
          code: "METHOD_NOT_ALLOWED",
          message: "Agent routes accept POST only"
        }
      });
    }

    const body = await readJsonBody(req);

    if (pathname === "/agent/configs") {
      const config = draftWorkflowFromPrompt(body.prompt || body.naturalLanguage || "");
      return sendJson(res, 200, {
        config,
        validation: validateConfig(config),
        recommendations: recommendImprovements(config),
        tests: generateTestCases(config)
      });
    }

    if (pathname === "/agent/validate-config") {
      const validation = validateConfig(body.config || body);
      return sendJson(res, validation.valid ? 200 : 400, validation);
    }

    if (pathname === "/agent/generate-tests") {
      const config = body.config || body;
      return sendJson(res, 200, {
        tests: generateTestCases(config),
        recommendations: recommendImprovements(config)
      });
    }

    return sendJson(res, 404, {
      error: {
        code: "AGENT_ROUTE_NOT_FOUND"
      }
    });
  }

  return {
    handler,
    workflows,
    orchestrator,
    metrics,
    cache,
    executionLog,
    listen(port, hostOrCallback, maybeCallback) {
      const server = http.createServer(handler);
      if (typeof hostOrCallback === "function") {
        return server.listen(port, hostOrCallback);
      }
      return server.listen(port, hostOrCallback, maybeCallback);
    }
  };
}

module.exports = {
  createApplication
};
