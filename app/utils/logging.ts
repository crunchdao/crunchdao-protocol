import log from "loglevel";

// Configure loglevel:
//log.setLevel(log.levels.DEBUG);
log.disableAll();

export function setLevel(level: log.LogLevelDesc) {
  log.setLevel(level);
}

export default log;
