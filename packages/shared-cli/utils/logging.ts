import log from "loglevel";

log.disableAll();

export function setLevel(level: log.LogLevelDesc) {
  log.setLevel(level);
}

export default log;
