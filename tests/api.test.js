const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { createApplication } = require("../src/server/application");
const { loadWorkflows } = require("../src/config/workflow-loader");

const silentLogger = {
  debug() {},
  info() {},
  warn() {},
  error() {}
};

let server;
let baseUrl;

test.before(async () => {
  process.env.API_KEYS = "demo-key";
  const workflowDir = path.join(__dirname, "..", "config", "workflows");
  const workflows = loadWorkflows(workflowDir);
  const app = createApplication({ workflows, logger: silentLogger });

  server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server.closeIdleConnections?.();
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
});

async function api(pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    method: options.method || "GET",
    headers: {
      "content-type": "application/json",
      ...(options.headers || {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const body = await response.json();
  return { response, body };
}

test("health and workflow catalog are available", async () => {
  const health = await api("/health");
  assert.equal(health.response.status, 200);
  assert.equal(health.body.status, "ok");
  assert.equal(health.body.workflows, 3);

  const catalog = await api("/workflows");
  assert.equal(catalog.response.status, 200);
  assert.ok(catalog.body.workflows.some((workflow) => workflow.path === "/api/v1/verify-pan"));
});

test("dynamic workflow enforces API key auth", async () => {
  const result = await api("/api/v1/verify-pan", {
    method: "POST",
    body: {
      pan: "ABCDE1234F",
      consent: true
    }
  });

  assert.equal(result.response.status, 401);
  assert.equal(result.body.error.code, "AUTHENTICATION_FAILED");
});

test("dynamic workflow validates request body", async () => {
  const result = await api("/api/v1/verify-pan", {
    method: "POST",
    headers: { "x-api-key": "demo-key" },
    body: {
      pan: "BAD",
      consent: true
    }
  });

  assert.equal(result.response.status, 400);
  assert.equal(result.body.error.code, "VALIDATION_ERROR");
  assert.equal(result.body.error.details[0].path, "body.pan");
});

test("PAN workflow calls vendor, transforms response, and uses cache", async () => {
  const request = {
    method: "POST",
    headers: { "x-api-key": "demo-key" },
    body: {
      pan: "ABCDE1234F",
      consent: true
    }
  };

  const first = await api("/api/v1/verify-pan", request);
  assert.equal(first.response.status, 200);
  assert.equal(first.body.success, true);
  assert.equal(first.body.data.verified, true);
  assert.equal(first.body.data.vendor.name, "VendorA");

  const second = await api("/api/v1/verify-pan", request);
  assert.equal(second.response.status, 200);
  assert.equal(second.body.meta.cacheHits, 1);
  assert.equal(second.body.meta.trace[0].cached, true);
});

test("Aadhaar workflow conditionally enriches GST data", async () => {
  const result = await api("/api/v1/verify-aadhaar", {
    method: "POST",
    headers: { "x-api-key": "demo-key" },
    body: {
      aadhaar: "234567890123",
      consent: true
    }
  });

  assert.equal(result.response.status, 200);
  assert.equal(result.body.success, true);
  assert.equal(result.body.data.identityVerified, true);
  assert.equal(result.body.data.gst.fetched, true);
  assert.equal(result.body.data.gst.gstin, "29ABCDE1234F1Z5");
});

test("document workflow performs OCR then parallel fraud and face checks", async () => {
  const result = await api("/api/v1/document-intelligence", {
    method: "POST",
    headers: { "x-api-key": "demo-key" },
    body: {
      documentId: "doc-ok-001",
      documentType: "PAN",
      documentImageBase64: "ZmFrZS1pbWFnZQ==",
      selfieId: "selfie-001"
    }
  });

  assert.equal(result.response.status, 200);
  assert.equal(result.body.success, true);
  assert.equal(result.body.data.approved, true);
  assert.equal(result.body.data.ocr.extractedFields.pan, "ABCDE1234F");
  assert.equal(result.body.data.face.match, true);
  assert.ok(result.body.meta.skippedSteps.includes("callback"));
});

test("agent helper drafts and validates workflow config", async () => {
  const result = await api("/agent/configs", {
    method: "POST",
    body: {
      prompt: "Create an API that validates PAN using Vendor A"
    }
  });

  assert.equal(result.response.status, 200);
  assert.equal(result.body.validation.valid, true);
  assert.equal(result.body.config.path, "/api/v1/generated/verify-pan");
  assert.ok(result.body.tests.length >= 3);
});

test("OpenAPI document includes configured routes", async () => {
  const result = await api("/openapi.json");
  assert.equal(result.response.status, 200);
  assert.ok(result.body.paths["/api/v1/verify-pan"].post);
  assert.ok(result.body.paths["/api/v1/document-intelligence"].post);
});
