const path = require("node:path");
const { createApplication } = require("./server/application");
const { loadWorkflows } = require("./config/workflow-loader");
const { createLogger } = require("./engine/logger");

async function main() {
  const logger = createLogger();
  const port = Number(process.env.PORT || 3000);
  const workflowDir = process.env.WORKFLOW_DIR
    ? path.resolve(process.env.WORKFLOW_DIR)
    : path.join(__dirname, "..", "config", "workflows");
  const workflows = loadWorkflows(workflowDir);
  const app = createApplication({ workflows, logger });

  app.listen(port, "0.0.0.0", () => {
    logger.info("server_started", {
      port,
      workflowDir,
      workflows: workflows.map((workflow) => `${workflow.method} ${workflow.path}`)
    });
  });
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = {
  main
};
