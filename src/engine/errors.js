class AppError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = this.constructor.name;
    this.code = options.code || "APP_ERROR";
    this.statusCode = options.statusCode || 500;
    this.details = options.details || null;
    this.retryable = Boolean(options.retryable);
  }
}

class ValidationError extends AppError {
  constructor(message, details = []) {
    super(message, {
      code: "VALIDATION_ERROR",
      statusCode: 400,
      details
    });
  }
}

class AuthenticationError extends AppError {
  constructor(message = "Invalid or missing API key") {
    super(message, {
      code: "AUTHENTICATION_FAILED",
      statusCode: 401
    });
  }
}

class RateLimitError extends AppError {
  constructor(details) {
    super("Rate limit exceeded", {
      code: "RATE_LIMIT_EXCEEDED",
      statusCode: 429,
      details
    });
  }
}

class WorkflowConfigError extends AppError {
  constructor(message, details = []) {
    super(message, {
      code: "WORKFLOW_CONFIG_ERROR",
      statusCode: 500,
      details
    });
  }
}

class StepExecutionError extends AppError {
  constructor(message, options = {}) {
    super(message, {
      code: options.code || "STEP_EXECUTION_ERROR",
      statusCode: options.statusCode || 502,
      details: options.details || null,
      retryable: options.retryable
    });
    this.stepId = options.stepId;
  }
}

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  RateLimitError,
  WorkflowConfigError,
  StepExecutionError
};
