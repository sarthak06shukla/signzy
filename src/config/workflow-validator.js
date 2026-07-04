const { WorkflowConfigError } = require("../engine/errors");

const SUPPORTED_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const SUPPORTED_STEP_TYPES = new Set(["http", "transform", "parallel", "plugin", "webhook"]);

function validateWorkflowConfig(workflow) {
  const errors = [];

  if (!workflow || typeof workflow !== "object") {
    throw new WorkflowConfigError("Workflow config must be an object");
  }

  requireString(workflow, "id", errors);
  requireString(workflow, "version", errors);
  requireString(workflow, "path", errors);
  requireString(workflow, "method", errors);

  if (workflow.method && !SUPPORTED_METHODS.has(String(workflow.method).toUpperCase())) {
    errors.push({
      path: "method",
      message: `Unsupported HTTP method ${workflow.method}`
    });
  }

  if (workflow.path && !String(workflow.path).startsWith("/")) {
    errors.push({
      path: "path",
      message: "Workflow path must start with /"
    });
  }

  if (!Array.isArray(workflow.steps) || workflow.steps.length === 0) {
    errors.push({
      path: "steps",
      message: "Workflow must include at least one step"
    });
  } else {
    const ids = new Set();
    workflow.steps.forEach((step, index) => validateStep(step, `steps[${index}]`, errors, ids));
  }

  if (errors.length) {
    throw new WorkflowConfigError(`Workflow ${workflow.id || "<unknown>"} is invalid`, errors);
  }

  return true;
}

function requireString(object, field, errors) {
  if (!object[field] || typeof object[field] !== "string") {
    errors.push({
      path: field,
      message: `${field} is required`
    });
  }
}

function validateStep(step, path, errors, ids) {
  if (!step || typeof step !== "object") {
    errors.push({
      path,
      message: "Step must be an object"
    });
    return;
  }

  requireString(step, "id", errors);
  requireString(step, "type", errors);

  if (step.id) {
    if (ids.has(step.id)) {
      errors.push({
        path: `${path}.id`,
        message: `Duplicate step id ${step.id}`
      });
    }
    ids.add(step.id);
  }

  if (step.type && !SUPPORTED_STEP_TYPES.has(step.type)) {
    errors.push({
      path: `${path}.type`,
      message: `Unsupported step type ${step.type}`
    });
  }

  if (step.type === "http") {
    requireString(step, "url", errors);
    if (step.method && !SUPPORTED_METHODS.has(String(step.method).toUpperCase())) {
      errors.push({
        path: `${path}.method`,
        message: `Unsupported HTTP method ${step.method}`
      });
    }
  }

  if (step.type === "parallel") {
    if (!Array.isArray(step.branches) || step.branches.length === 0) {
      errors.push({
        path: `${path}.branches`,
        message: "Parallel step must include branches"
      });
    } else {
      step.branches.forEach((branch, index) => validateStep(branch, `${path}.branches[${index}]`, errors, ids));
    }
  }

  if (step.type === "plugin") {
    requireString(step, "plugin", errors);
  }
}

module.exports = {
  validateWorkflowConfig
};
