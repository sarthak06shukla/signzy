function compilePath(pattern) {
  const keys = [];
  const source = pattern
    .replace(/\/+$/, "")
    .replace(/:[A-Za-z0-9_]+/g, (match) => {
      keys.push(match.slice(1));
      return "([^/]+)";
    });
  const regex = new RegExp(`^${source || "/"}$`);
  return { regex, keys };
}

function matchPath(pattern, pathname) {
  const compiled = compilePath(pattern);
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const match = compiled.regex.exec(normalizedPath);
  if (!match) {
    return null;
  }

  return compiled.keys.reduce((params, key, index) => {
    params[key] = decodeURIComponent(match[index + 1]);
    return params;
  }, {});
}

function matchWorkflow(workflows, method, pathname) {
  for (const workflow of workflows) {
    if (workflow.method !== method) {
      continue;
    }

    const params = matchPath(workflow.path, pathname);
    if (params) {
      return { workflow, params };
    }
  }
  return null;
}

module.exports = {
  matchPath,
  matchWorkflow
};
