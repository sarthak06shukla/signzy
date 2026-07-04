const { ValidationError } = require("./errors");

function typeOf(value) {
  if (Array.isArray(value)) {
    return "array";
  }
  if (value === null) {
    return "null";
  }
  return typeof value;
}

function validatePayload(schema = {}, payload = {}, rootPath = "body") {
  const errors = [];
  validateObject(schema, payload, rootPath, errors);
  return errors;
}

function validateObject(schema, payload, path, errors) {
  for (const [field, rules] of Object.entries(schema || {})) {
    const fieldPath = `${path}.${field}`;
    const value = payload ? payload[field] : undefined;
    const missing = value === undefined || value === null || value === "";

    if (rules.required && missing) {
      errors.push({
        path: fieldPath,
        code: "required",
        message: `${fieldPath} is required`
      });
      continue;
    }

    if (missing) {
      continue;
    }

    if (rules.type && typeOf(value) !== rules.type) {
      errors.push({
        path: fieldPath,
        code: "type",
        message: `${fieldPath} must be ${rules.type}`
      });
      continue;
    }

    if (rules.enum && !rules.enum.includes(value)) {
      errors.push({
        path: fieldPath,
        code: "enum",
        message: `${fieldPath} must be one of ${rules.enum.join(", ")}`
      });
    }

    if (rules.pattern && !new RegExp(rules.pattern).test(String(value))) {
      errors.push({
        path: fieldPath,
        code: "pattern",
        message: `${fieldPath} does not match ${rules.pattern}`
      });
    }

    if (rules.minLength != null && String(value).length < Number(rules.minLength)) {
      errors.push({
        path: fieldPath,
        code: "minLength",
        message: `${fieldPath} must be at least ${rules.minLength} characters`
      });
    }

    if (rules.maxLength != null && String(value).length > Number(rules.maxLength)) {
      errors.push({
        path: fieldPath,
        code: "maxLength",
        message: `${fieldPath} must be at most ${rules.maxLength} characters`
      });
    }

    if (rules.min != null && Number(value) < Number(rules.min)) {
      errors.push({
        path: fieldPath,
        code: "min",
        message: `${fieldPath} must be greater than or equal to ${rules.min}`
      });
    }

    if (rules.max != null && Number(value) > Number(rules.max)) {
      errors.push({
        path: fieldPath,
        code: "max",
        message: `${fieldPath} must be less than or equal to ${rules.max}`
      });
    }

    if (rules.fields && typeOf(value) === "object") {
      validateObject(rules.fields, value, fieldPath, errors);
    }
  }
}

function assertValidPayload(schema, payload) {
  const errors = validatePayload(schema, payload);
  if (errors.length) {
    throw new ValidationError("Request validation failed", errors);
  }
}

module.exports = {
  assertValidPayload,
  validatePayload
};
