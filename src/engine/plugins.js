const { StepExecutionError } = require("./errors");

function createPluginRegistry() {
  const plugins = new Map();

  plugins.set("kycRiskDecision", (input = {}) => {
    const fraudScore = Number(input.fraudScore || 0);
    const faceConfidence = Number(input.faceConfidence || 0);
    const ocrConfidence = Number(input.ocrConfidence || 0);
    const approved = fraudScore < 0.35 && faceConfidence >= 0.85 && ocrConfidence >= 0.8;

    return {
      approved,
      riskBand: approved ? "LOW" : fraudScore >= 0.65 ? "HIGH" : "MEDIUM",
      reasons: [
        fraudScore >= 0.35 ? "Fraud score is above threshold" : null,
        faceConfidence < 0.85 ? "Face match confidence is below threshold" : null,
        ocrConfidence < 0.8 ? "OCR confidence is below threshold" : null
      ].filter(Boolean)
    };
  });

  plugins.set("normalizePanName", (input = {}) => ({
    name: String(input.name || "").trim().replace(/\s+/g, " "),
    pan: String(input.pan || "").toUpperCase()
  }));

  return {
    register(name, handler) {
      plugins.set(name, handler);
    },
    run(name, input) {
      const handler = plugins.get(name);
      if (!handler) {
        throw new StepExecutionError(`Plugin ${name} is not registered`, {
          code: "PLUGIN_NOT_FOUND",
          statusCode: 500,
          details: { name }
        });
      }
      return handler(input);
    },
    list() {
      return [...plugins.keys()];
    }
  };
}

module.exports = {
  createPluginRegistry
};
