const fs = require("node:fs");
const path = require("node:path");
const { validateWorkflowConfig } = require("./workflow-validator");

function loadWorkflows(workflowDir) {
  const absoluteDir = path.resolve(workflowDir);
  if (!fs.existsSync(absoluteDir)) {
    return [];
  }

  const workflows = [];
  const files = fs
    .readdirSync(absoluteDir)
    .filter((file) => file.endsWith(".json"))
    .sort();

  for (const file of files) {
    const filePath = path.join(absoluteDir, file);
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const configs = Array.isArray(raw) ? raw : [raw];

    for (const workflow of configs) {
      validateWorkflowConfig(workflow);
      workflows.push({
        ...workflow,
        method: workflow.method.toUpperCase(),
        sourceFile: filePath
      });
    }
  }

  assertNoRouteCollisions(workflows);
  return workflows;
}

function assertNoRouteCollisions(workflows) {
  const seen = new Set();
  for (const workflow of workflows) {
    const key = `${workflow.method} ${workflow.path}`;
    if (seen.has(key)) {
      throw new Error(`Duplicate workflow route: ${key}`);
    }
    seen.add(key);
  }
}

module.exports = {
  loadWorkflows
};
