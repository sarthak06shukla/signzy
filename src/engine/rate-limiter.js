class RateLimiter {
  constructor(clock = () => Date.now()) {
    this.clock = clock;
    this.buckets = new Map();
  }

  check(key, options = {}) {
    const windowMs = Number(options.windowMs || 60_000);
    const max = Number(options.max || 100);
    const now = this.clock();
    const current = this.buckets.get(key);

    if (!current || current.resetAt <= now) {
      const bucket = {
        count: 1,
        resetAt: now + windowMs
      };
      this.buckets.set(key, bucket);
      return {
        allowed: true,
        limit: max,
        remaining: Math.max(0, max - 1),
        resetAt: bucket.resetAt
      };
    }

    current.count += 1;
    const remaining = Math.max(0, max - current.count);
    return {
      allowed: current.count <= max,
      limit: max,
      remaining,
      resetAt: current.resetAt
    };
  }
}

module.exports = {
  RateLimiter
};
