const { validateWorkflowConfig } = require("../config/workflow-validator");

function draftWorkflowFromPrompt(prompt = "") {
  const normalized = prompt.toLowerCase();

  if (normalized.includes("aadhaar") || normalized.includes("aadhar")) {
    return aadhaarDraft();
  }

  if (normalized.includes("document") || normalized.includes("ocr") || normalized.includes("face")) {
    return documentDraft();
  }

  return panDraft();
}

function validateConfig(config) {
  try {
    validateWorkflowConfig(config);
    return {
      valid: true,
      errors: []
    };
  } catch (error) {
    return {
      valid: false,
      errors: error.details || [{ message: error.message }]
    };
  }
}

function recommendImprovements(config) {
  const recommendations = [];

  if (!config.auth || config.auth.type === "none") {
    recommendations.push("Add apiKey or bearer auth before exposing the workflow externally.");
  }

  if (!(config.steps || []).some((step) => step.retry || (step.branches || []).some((branch) => branch.retry))) {
    recommendations.push("Add retry settings to downstream HTTP steps.");
  }

  if (!(config.steps || []).some((step) => step.cache)) {
    recommendations.push("Cache deterministic vendor calls such as PAN lookup to reduce cost and latency.");
  }

  if (!config.rateLimit) {
    recommendations.push("Add rateLimit to protect vendors from spikes.");
  }

  if (!config.response?.body) {
    recommendations.push("Define response.body so client output stays stable even if vendors change.");
  }

  return recommendations;
}

function generateTestCases(config) {
  const path = config.path || "/api/v1/generated";
  return [
    {
      name: "rejects missing authentication",
      method: config.method || "POST",
      path,
      expectedStatus: 401
    },
    {
      name: "rejects invalid payload",
      method: config.method || "POST",
      path,
      headers: { "x-api-key": "demo-key" },
      body: {},
      expectedStatus: 400
    },
    {
      name: "executes happy path",
      method: config.method || "POST",
      path,
      headers: { "x-api-key": "demo-key" },
      body: sampleBody(config),
      expectedStatus: 200
    }
  ];
}

function sampleBody(config) {
  const body = {};
  for (const [field, rules] of Object.entries(config.validation?.body || {})) {
    if (rules.pattern === "^[A-Z]{5}[0-9]{4}[A-Z]$") {
      body[field] = "ABCDE1234F";
    } else if (rules.pattern === "^[2-9][0-9]{11}$") {
      body[field] = "234567890123";
    } else if (rules.type === "boolean") {
      body[field] = true;
    } else if (rules.enum) {
      body[field] = rules.enum[0];
    } else {
      body[field] = `${field}-sample`;
    }
  }
  return body;
}

function panDraft() {
  return {
    id: "generated-pan-verification",
    version: "1.0.0",
    name: "Generated PAN Verification",
    method: "POST",
    path: "/api/v1/generated/verify-pan",
    auth: { type: "apiKey", header: "x-api-key" },
    rateLimit: { max: 60, windowMs: 60000 },
    validation: {
      body: {
        pan: { required: true, type: "string", pattern: "^[A-Z]{5}[0-9]{4}[A-Z]$" },
        consent: { required: true, type: "boolean" }
      }
    },
    steps: [
      {
        id: "vendorA",
        type: "http",
        method: "POST",
        url: "/mock/vendor-a/pan",
        request: {
          body: {
            pan: "$.request.body.pan",
            consent: "$.request.body.consent"
          }
        },
        retry: { attempts: 3, backoffMs: 100 }
      },
      {
        id: "shape",
        type: "transform",
        mapping: {
          pan: "$.request.body.pan",
          verified: {
            "$condition": { left: "$.steps.vendorA.body.status", operator: "eq", right: "VALID" },
            "then": true,
            "else": false
          }
        }
      }
    ],
    response: {
      status: 200,
      body: "$.steps.shape.body"
    }
  };
}

function aadhaarDraft() {
  return {
    ...panDraft(),
    id: "generated-aadhaar-gst-check",
    name: "Generated Aadhaar GST Check",
    path: "/api/v1/generated/verify-aadhaar",
    validation: {
      body: {
        aadhaar: { required: true, type: "string", pattern: "^[2-9][0-9]{11}$" },
        consent: { required: true, type: "boolean" }
      }
    },
    steps: [
      {
        id: "vendorA",
        type: "http",
        method: "POST",
        url: "/mock/vendor-a/aadhaar",
        request: { body: { aadhaar: "$.request.body.aadhaar" } },
        retry: { attempts: 3, backoffMs: 100 }
      },
      {
        id: "vendorB",
        type: "http",
        method: "POST",
        url: "/mock/vendor-b/gst",
        when: { left: "$.steps.vendorA.body.status", operator: "eq", right: "SUCCESS" },
        request: {
          body: {
            name: "$.steps.vendorA.body.name",
            aadhaarLast4: "$.steps.vendorA.body.aadhaarLast4"
          }
        }
      }
    ],
    response: {
      status: 200,
      body: {
        aadhaarLast4: "$.steps.vendorA.body.aadhaarLast4",
        verified: {
          "$condition": { "left": "$.steps.vendorA.body.status", "operator": "eq", "right": "SUCCESS" },
          "then": true,
          "else": false
        },
        gstin: "$.steps.vendorB.body.gstin"
      }
    }
  };
}

function documentDraft() {
  return {
    ...panDraft(),
    id: "generated-document-intelligence",
    name: "Generated Document Intelligence",
    path: "/api/v1/generated/document-intelligence",
    validation: {
      body: {
        documentId: { required: true, type: "string" },
        documentType: { required: true, type: "string" },
        selfieId: { required: true, type: "string" }
      }
    },
    steps: [
      {
        id: "ocr",
        type: "http",
        method: "POST",
        url: "/mock/ocr/extract",
        request: { body: { documentId: "$.request.body.documentId", documentType: "$.request.body.documentType" } }
      },
      {
        id: "checks",
        type: "parallel",
        branches: [
          {
            id: "fraud",
            type: "http",
            method: "POST",
            url: "/mock/fraud/analyze",
            request: { body: { documentId: "$.steps.ocr.body.documentId" } }
          },
          {
            id: "face",
            type: "http",
            method: "POST",
            url: "/mock/face/match",
            request: { body: { faceId: "$.steps.ocr.body.faceId", selfieId: "$.request.body.selfieId" } }
          }
        ]
      }
    ],
    response: {
      status: 200,
      body: {
        documentId: "$.steps.ocr.body.documentId",
        ocrStatus: "$.steps.ocr.body.status",
        fraudRiskScore: "$.steps.fraud.body.riskScore",
        faceMatch: "$.steps.face.body.match"
      }
    }
  };
}

module.exports = {
  draftWorkflowFromPrompt,
  generateTestCases,
  recommendImprovements,
  validateConfig
};
