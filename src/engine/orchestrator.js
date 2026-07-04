const { randomUUID } = require("node:crypto");
const { StepExecutionError } = require("./errors");
const { evaluateCondition, mapValue, renderTemplate } = require("./expression");

function standardResponse({ success, requestId, workflow, data, error, meta }) {
  return {
    success,
    requestId,
    workflow: {
      id: workflow.id,
      version: workflow.version
    },
    data: success ? data : null,
    error: success ? null : error,
    meta: {
      timestamp: new Date().toISOString(),
      ...meta
    }
  };
}

class WorkflowOrchestrator {
  constructor(options = {}) {
    this.httpClient = options.httpClient;
    this.cache = options.cache;
    this.logger = options.logger;
    this.metrics = options.metrics;
    this.executionLog = options.executionLog;
    this.plugins = options.plugins;
  }

  async execute(workflow, requestContext) {
    const requestId = requestContext.request?.id || randomUUID();
    const started = Date.now();
    const context = {
      ...requestContext,
      request: {
        ...requestContext.request,
        id: requestId
      },
      workflow: {
        id: workflow.id,
        version: workflow.version,
        name: workflow.name
      },
      env: process.env,
      steps: {},
      meta: {
        trace: [],
        cacheHits: 0,
        skippedSteps: []
      }
    };

    try {
      for (const step of workflow.steps || []) {
        await this.runStep(step, context);
      }

      const data = workflow.response?.body
        ? mapValue(workflow.response.body, context)
        : context.steps[(workflow.steps || []).at(-1)?.id]?.body ?? {};
      const durationMs = Date.now() - started;
      const body = standardResponse({
        success: true,
        requestId,
        workflow,
        data,
        error: null,
        meta: {
          durationMs,
          trace: context.meta.trace,
          cacheHits: context.meta.cacheHits,
          skippedSteps: context.meta.skippedSteps
        }
      });

      this.metrics?.increment("workflowExecutionsTotal");
      this.metrics?.recordWorkflowDuration(durationMs);
      this.executionLog?.add({
        requestId,
        workflowId: workflow.id,
        success: true,
        durationMs,
        trace: context.meta.trace,
        createdAt: new Date().toISOString()
      });

      return {
        status: workflow.response?.status || 200,
        body,
        context
      };
    } catch (error) {
      const durationMs = Date.now() - started;
      const statusCode = error.statusCode || 500;
      const errorBody = {
        code: error.code || "WORKFLOW_FAILED",
        message: error.message,
        details: error.details || null,
        stepId: error.stepId || null
      };

      this.metrics?.increment("workflowFailuresTotal");
      this.metrics?.recordWorkflowDuration(durationMs);
      this.executionLog?.add({
        requestId,
        workflowId: workflow.id,
        success: false,
        durationMs,
        error: errorBody,
        trace: context.meta.trace,
        createdAt: new Date().toISOString()
      });

      return {
        status: statusCode,
        body: standardResponse({
          success: false,
          requestId,
          workflow,
          data: null,
          error: errorBody,
          meta: {
            durationMs,
            trace: context.meta.trace,
            cacheHits: context.meta.cacheHits,
            skippedSteps: context.meta.skippedSteps
          }
        }),
        context
      };
    }
  }

  async runStep(step, context) {
    if (!evaluateCondition(step.when, context)) {
      context.steps[step.id] = {
        id: step.id,
        skipped: true,
        body: null
      };
      context.meta.skippedSteps.push(step.id);
      context.meta.trace.push({
        stepId: step.id,
        type: step.type,
        skipped: true,
        durationMs: 0
      });
      return context.steps[step.id];
    }

    const started = Date.now();
    this.metrics?.increment("stepExecutionsTotal");

    let output;
    if (step.type === "http") {
      output = await this.runHttpStep(step, context);
    } else if (step.type === "transform") {
      output = {
        type: "transform",
        body: mapValue(step.mapping || step.body || {}, context),
        durationMs: Date.now() - started
      };
    } else if (step.type === "parallel") {
      output = await this.runParallelStep(step, context);
    } else if (step.type === "plugin") {
      output = {
        type: "plugin",
        body: this.plugins.run(step.plugin, mapValue(step.input || {}, context)),
        durationMs: Date.now() - started
      };
    } else if (step.type === "webhook") {
      output = await this.runWebhookStep(step, context);
    } else {
      throw new StepExecutionError(`Unknown step type ${step.type}`, {
        code: "UNKNOWN_STEP_TYPE",
        stepId: step.id,
        details: { type: step.type }
      });
    }

    output.id = step.id;
    output.durationMs = output.durationMs ?? Date.now() - started;
    context.steps[step.id] = output;
    context.meta.trace.push({
      stepId: step.id,
      type: step.type,
      status: output.status || "OK",
      cached: Boolean(output.cached),
      durationMs: output.durationMs
    });
    return output;
  }

  async runHttpStep(step, context) {
    const cacheKey = step.cache?.key ? renderTemplate(step.cache.key, context) : null;
    if (cacheKey) {
      const cached = this.cache?.get(cacheKey);
      if (cached) {
        this.metrics?.increment("cacheHitsTotal");
        context.meta.cacheHits += 1;
        return {
          ...cached,
          cached: true
        };
      }
    }

    this.metrics?.increment("vendorCallsTotal");
    const response = await this.httpClient.request(step, context);
    const output = {
      type: "http",
      ok: response.ok,
      status: response.status,
      headers: response.headers,
      body: response.body,
      durationMs: response.durationMs,
      attempts: response.attempts,
      url: response.url,
      method: response.method
    };

    if (cacheKey && response.ok) {
      this.cache?.set(cacheKey, output, step.cache.ttlSeconds || 60);
    }

    return output;
  }

  async runParallelStep(step, context) {
    const started = Date.now();
    const branches = step.branches || [];
    await Promise.all(branches.map((branch) => this.runStep(branch, context)));

    return {
      type: "parallel",
      body: branches.reduce((body, branch) => {
        body[branch.id] = context.steps[branch.id]?.body ?? null;
        return body;
      }, {}),
      durationMs: Date.now() - started
    };
  }

  async runWebhookStep(step, context) {
    const url = mapValue(step.url, context);
    if (!url) {
      return {
        type: "webhook",
        skipped: true,
        body: {
          delivered: false,
          reason: "No webhook URL was provided"
        }
      };
    }

    return this.runHttpStep({
      id: step.id,
      type: "http",
      method: step.method || "POST",
      url,
      request: {
        headers: step.headers || {},
        body: mapValue(step.body || {}, context)
      },
      retry: step.retry || { attempts: 2, backoffMs: 250 },
      timeoutMs: step.timeoutMs || 3000,
      failOnStatus: step.failOnStatus ?? false
    }, context);
  }
}

module.exports = {
  WorkflowOrchestrator,
  standardResponse
};
