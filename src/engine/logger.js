const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

function createLogger(options = {}) {
  const minLevel = options.level || process.env.LOG_LEVEL || "info";
  const minValue = LEVELS[minLevel] || LEVELS.info;

  function write(level, event, fields = {}) {
    if ((LEVELS[level] || LEVELS.info) < minValue) {
      return;
    }

    const record = {
      ts: new Date().toISOString(),
      level,
      event,
      ...fields
    };

    const line = JSON.stringify(record);
    if (level === "error") {
      console.error(line);
    } else {
      console.log(line);
    }
  }

  return {
    debug: (event, fields) => write("debug", event, fields),
    info: (event, fields) => write("info", event, fields),
    warn: (event, fields) => write("warn", event, fields),
    error: (event, fields) => write("error", event, fields)
  };
}

module.exports = {
  createLogger
};
