"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setLevel = setLevel;
const loglevel_1 = __importDefault(require("loglevel"));
loglevel_1.default.disableAll();
function setLevel(level) {
    loglevel_1.default.setLevel(level);
}
exports.default = loglevel_1.default;
//# sourceMappingURL=logging.js.map