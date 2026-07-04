const { AuthenticationError, RateLimitError } = require("../engine/errors");

function parseAllowedKeys() {
  return String(process.env.API_KEYS || "demo-key")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function authenticate(req, workflow) {
  const auth = workflow.auth || { type: "none" };
  if (auth.type === "none") {
    return {
      authenticated: true,
      principal: "anonymous"
    };
  }

  const headers = req.headers || {};
  const allowedKeys = parseAllowedKeys();

  if (auth.type === "apiKey") {
    const headerName = String(auth.header || "x-api-key").toLowerCase();
    const key = headers[headerName];
    if (!key || !allowedKeys.includes(String(key))) {
      throw new AuthenticationError();
    }
    return {
      authenticated: true,
      principal: `api-key:${String(key).slice(0, 6)}`,
      apiKey: key
    };
  }

  if (auth.type === "bearer") {
    const authorization = headers.authorization || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : null;
    if (!token || !allowedKeys.includes(token)) {
      throw new AuthenticationError("Invalid or missing bearer token");
    }
    return {
      authenticated: true,
      principal: `bearer:${token.slice(0, 6)}`,
      apiKey: token
    };
  }

  throw new AuthenticationError(`Unsupported auth type ${auth.type}`);
}

function enforceRateLimit(rateLimiter, req, workflow, authContext) {
  const key = [
    workflow.id,
    authContext.apiKey || authContext.principal,
    req.socket?.remoteAddress || "unknown"
  ].join(":");
  const decision = rateLimiter.check(key, workflow.rateLimit || {});

  if (!decision.allowed) {
    throw new RateLimitError({
      limit: decision.limit,
      remaining: decision.remaining,
      resetAt: new Date(decision.resetAt).toISOString()
    });
  }

  return decision;
}

module.exports = {
  authenticate,
  enforceRateLimit
};
