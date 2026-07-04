class MemoryCache {
  constructor(clock = () => Date.now()) {
    this.clock = clock;
    this.items = new Map();
  }

  get(key) {
    const item = this.items.get(key);
    if (!item) {
      return undefined;
    }
    if (item.expiresAt <= this.clock()) {
      this.items.delete(key);
      return undefined;
    }
    return item.value;
  }

  set(key, value, ttlSeconds) {
    this.items.set(key, {
      value,
      expiresAt: this.clock() + Number(ttlSeconds || 60) * 1000
    });
  }

  stats() {
    return {
      size: this.items.size
    };
  }
}

module.exports = {
  MemoryCache
};
