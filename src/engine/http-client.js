const { StepExecutionError } = require("./errors");
const { mapValue, renderTemplate } = require("./expression");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveUrl(rawUrl, context) {
  const rendered = renderTemplate(rawUrl, context);
  if (!rendered) {
    throw new StepExecutionError("HTTP step is missing url", {
      code: "HTTP_URL_MISSING"
    });
  }

  if (rendered.startsWith("http://") || rendered.startsWith("https://")) {
    return rendered;
  }

  const baseUrl = context.baseUrl || "http://127.0.0.1:3000";
  return new URL(rendered, baseUrl).toString();
}

function appendQuery(url, query) {
  const target = new URL(url);
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== null) {
      target.searchParams.set(key, String(value));
    }
  }
  return target.toString();
}

function parseBody(text) {
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

class HttpStepClient {
  constructor(options = {}) {
    this.fetchImpl = options.fetchImpl || globalThis.fetch;
    if (!this.fetchImpl) {
      throw new Error("This runtime requires global fetch. Use Node.js 18 or newer.");
    }
  }

  async request(step, context) {
    const started = Date.now();
    const requestConfig = step.request || {};
    const method = (step.method || "GET").toUpperCase();
    const headers = {
      "content-type": "application/json",
      ...mapValue(requestConfig.headers || {}, context)
    };
    const query = mapValue(requestConfig.query || {}, context);
    const body = mapValue(requestConfig.body, context);
    const url = appendQuery(resolveUrl(step.url, context), query);
    const retry = step.retry || {};
    const attempts = Math.max(1, Number(retry.attempts || 1));
    const backoffMs = Number(retry.backoffMs || 100);
    const timeoutMs = Number(step.timeoutMs || 5000);
    let lastError;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await this.fetchImpl(url, {
          method,
          headers,
          body: method === "GET" || method === "HEAD" ? undefined : JSON.stringify(body ?? {}),
          signal: controller.signal
        });
        clearTimeout(timeout);

        const responseText = await response.text();
        const parsedBody = parseBody(responseText);
        const result = {
          ok: response.ok,
          status: response.status,
          statusText: response.statusText,
          headers: Object.fromEntries(response.headers.entries()),
          body: parsedBody,
          durationMs: Date.now() - started,
          attempts: attempt,
          url,
          method
        };

        if (!response.ok && step.failOnStatus !== false) {
          const retryable = response.status >= 500 && attempt < attempts;
          if (retryable) {
            await sleep(backoffMs * attempt);
            continue;
          }

          throw new StepExecutionError(`HTTP step ${step.id} returned ${response.status}`, {
            code: "HTTP_STEP_FAILED",
            statusCode: response.status >= 500 ? 502 : response.status,
            retryable: response.status >= 500,
            stepId: step.id,
            details: result
          });
        }

        return result;
      } catch (error) {
        clearTimeout(timeout);
        lastError = error;

        if (error instanceof StepExecutionError && !error.retryable) {
          throw error;
        }

        if (attempt < attempts) {
          await sleep(backoffMs * attempt);
          continue;
        }
      }
    }

    if (lastError instanceof StepExecutionError) {
      throw lastError;
    }

    throw new StepExecutionError(`HTTP step ${step.id} failed`, {
      code: "HTTP_STEP_FAILED",
      statusCode: 502,
      retryable: true,
      stepId: step.id,
      details: {
        message: lastError ? lastError.message : "Unknown HTTP failure"
      }
    });
  }
}

module.exports = {
  HttpStepClient
};
