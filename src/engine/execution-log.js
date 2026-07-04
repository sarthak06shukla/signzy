class ExecutionLog {
  constructor(limit = 100) {
    this.limit = limit;
    this.records = [];
  }

  add(record) {
    this.records.unshift(record);
    if (this.records.length > this.limit) {
      this.records.pop();
    }
  }

  list() {
    return [...this.records];
  }

  get(id) {
    return this.records.find((record) => record.requestId === id);
  }
}

module.exports = {
  ExecutionLog
};
