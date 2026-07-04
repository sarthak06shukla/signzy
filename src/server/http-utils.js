function sendJson(res, statusCode, payload, headers = {}) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers": "content-type,x-api-key,authorization",
    ...headers
  });
  res.end(body);
}

function sendHtml(res, statusCode, html) {
  res.writeHead(statusCode, {
    "content-type": "text/html; charset=utf-8",
    "content-length": Buffer.byteLength(html),
    "access-control-allow-origin": "*"
  });
  res.end(html);
}

function readRequestBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("Request body is too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJsonBody(req) {
  const raw = await readRequestBody(req);
  if (!raw) {
    return {};
  }

  try {
    return JSON.parse(raw);
  } catch (error) {
    error.statusCode = 400;
    error.code = "INVALID_JSON";
    throw error;
  }
}

function normalizeHeaders(headers) {
  return Object.entries(headers || {}).reduce((normalized, [key, value]) => {
    normalized[key.toLowerCase()] = Array.isArray(value) ? value.join(",") : value;
    return normalized;
  }, {});
}

function queryToObject(searchParams) {
  const output = {};
  for (const [key, value] of searchParams.entries()) {
    output[key] = value;
  }
  return output;
}

module.exports = {
  normalizeHeaders,
  queryToObject,
  readJsonBody,
  sendHtml,
  sendJson
};
