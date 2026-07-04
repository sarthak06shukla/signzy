class MetricsRegistry {
  constructor() {
    this.startedAt = new Date().toISOString();
    this.counters = {
      requestsTotal: 0,
      workflowExecutionsTotal: 0,
      workflowFailuresTotal: 0,
      stepExecutionsTotal: 0,
      cacheHitsTotal: 0,
      vendorCallsTotal: 0
    };
    this.workflowDurationsMs = [];
  }

  increment(name, amount = 1) {
    this.counters[name] = (this.counters[name] || 0) + amount;
  }

  recordWorkflowDuration(durationMs) {
    this.workflowDurationsMs.push(durationMs);
    if (this.workflowDurationsMs.length > 500) {
      this.workflowDurationsMs.shift();
    }
  }

  snapshot() {
    const durations = [...this.workflowDurationsMs].sort((a, b) => a - b);
    const percentile = (p) => {
      if (!durations.length) {
        return 0;
      }
      const index = Math.min(durations.length - 1, Math.floor((p / 100) * durations.length));
      return durations[index];
    };

    return {
      startedAt: this.startedAt,
      counters: this.counters,
      latencyMs: {
        p50: percentile(50),
        p95: percentile(95),
        max: durations.at(-1) || 0
      }
    };
  }
}

module.exports = {
  MetricsRegistry
};
