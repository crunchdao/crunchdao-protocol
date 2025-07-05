"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadKeypair = loadKeypair;
const web3_js_1 = require("@solana/web3.js");
const fs_1 = __importDefault(require("fs"));
function loadKeypair(path) {
    return web3_js_1.Keypair.fromSecretKey(new Uint8Array(JSON.parse(fs_1.default.readFileSync(path, "utf-8"))));
}
//# sourceMappingURL=keys.js.map