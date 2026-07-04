const { randomUUID } = require("node:crypto");

function isPlainObject(value) {
  return Object.prototype.toString.call(value) === "[object Object]";
}

function splitPath(path) {
  return path
    .replace(/^\$\./, "")
    .replace(/^\$/, "")
    .split(".")
    .filter(Boolean)
    .flatMap((segment) => {
      const parts = [];
      const matcher = /([^\[\]]+)|\[(\d+)\]/g;
      let match;
      while ((match = matcher.exec(segment))) {
        parts.push(match[1] ?? Number(match[2]));
      }
      return parts.length ? parts : [segment];
    });
}

function resolvePath(context, path, fallback = undefined) {
  if (path === "$") {
    return context;
  }

  if (typeof path !== "string") {
    return fallback;
  }

  let current = context;
  for (const part of splitPath(path)) {
    if (current == null || !(part in Object(current))) {
      return fallback;
    }
    current = current[part];
  }
  return current;
}

function stringifyTemplateValue(value) {
  if (value == null) {
    return "";
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

function renderTemplate(template, context) {
  if (typeof template !== "string") {
    return template;
  }

  return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, rawPath) => {
    const normalized = rawPath.trim().startsWith("$")
      ? rawPath.trim()
      : `$.${rawPath.trim()}`;
    return stringifyTemplateValue(resolvePath(context, normalized, ""));
  });
}

function evaluateCondition(condition, context) {
  if (condition == null) {
    return true;
  }

  if (typeof condition === "boolean") {
    return condition;
  }

  if (typeof condition === "string") {
    return Boolean(mapValue(condition, context));
  }

  if (Array.isArray(condition.all)) {
    return condition.all.every((item) => evaluateCondition(item, context));
  }

  if (Array.isArray(condition.any)) {
    return condition.any.some((item) => evaluateCondition(item, context));
  }

  if (condition.not) {
    return !evaluateCondition(condition.not, context);
  }

  const left = mapValue(condition.left, context);
  const right = mapValue(condition.right, context);
  const operator = condition.operator || "truthy";

  switch (operator) {
    case "truthy":
      return Boolean(left);
    case "falsy":
      return !left;
    case "exists":
      return left !== undefined && left !== null;
    case "notExists":
      return left === undefined || left === null;
    case "eq":
      return left === right;
    case "neq":
      return left !== right;
    case "gt":
      return Number(left) > Number(right);
    case "gte":
      return Number(left) >= Number(right);
    case "lt":
      return Number(left) < Number(right);
    case "lte":
      return Number(left) <= Number(right);
    case "in":
      return Array.isArray(right) && right.includes(left);
    case "contains":
      return Array.isArray(left) ? left.includes(right) : String(left || "").includes(String(right));
    case "matches":
      return new RegExp(String(right)).test(String(left || ""));
    default:
      return false;
  }
}

function mapValue(template, context) {
  if (typeof template === "string") {
    if (template === "$uuid") {
      return randomUUID();
    }
    if (template === "$now") {
      return new Date().toISOString();
    }
    if (template.startsWith("$.")) {
      return resolvePath(context, template);
    }
    if (template.includes("{{")) {
      return renderTemplate(template, context);
    }
    return template;
  }

  if (Array.isArray(template)) {
    return template.map((item) => mapValue(item, context));
  }

  if (!isPlainObject(template)) {
    return template;
  }

  if (Object.prototype.hasOwnProperty.call(template, "$literal")) {
    return template.$literal;
  }

  if (Object.prototype.hasOwnProperty.call(template, "$path")) {
    return resolvePath(context, template.$path, template.default);
  }

  if (Object.prototype.hasOwnProperty.call(template, "$template")) {
    return renderTemplate(template.$template, context);
  }

  if (Object.prototype.hasOwnProperty.call(template, "$condition")) {
    return evaluateCondition(template.$condition, context)
      ? mapValue(template.then, context)
      : mapValue(template.else, context);
  }

  if (Array.isArray(template.$merge)) {
    return template.$merge.reduce((merged, item) => {
      const value = mapValue(item, context);
      if (isPlainObject(value)) {
        Object.assign(merged, value);
      }
      return merged;
    }, {});
  }

  if (Array.isArray(template.$concat)) {
    return template.$concat.map((item) => stringifyTemplateValue(mapValue(item, context))).join("");
  }

  if (Object.prototype.hasOwnProperty.call(template, "$upper")) {
    return String(mapValue(template.$upper, context) || "").toUpperCase();
  }

  if (Object.prototype.hasOwnProperty.call(template, "$lower")) {
    return String(mapValue(template.$lower, context) || "").toLowerCase();
  }

  const output = {};
  for (const [key, value] of Object.entries(template)) {
    output[key] = mapValue(value, context);
  }
  return output;
}

module.exports = {
  evaluateCondition,
  isPlainObject,
  mapValue,
  renderTemplate,
  resolvePath
};
