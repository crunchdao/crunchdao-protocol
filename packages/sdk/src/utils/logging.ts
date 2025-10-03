import log from "loglevel";

log.disableAll();

function setLevel(level: log.LogLevelDesc) {
  log.setLevel(level);
}

export { log, setLevel };
