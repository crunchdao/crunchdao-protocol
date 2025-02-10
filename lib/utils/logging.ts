import log from "loglevel";

//log.disableAll();

export function setLevel(level: log.LogLevelDesc) {
  log.setLevel("debug");
}

log.setLevel("debug");

export default log;
