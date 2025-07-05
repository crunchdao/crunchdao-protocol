"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getConstantIntValue = exports.getConstantValue = void 0;
const getConstantValue = (program, constantName) => {
    const constant = program.idl.constants.find((constant) => constant.name === constantName);
    if (!constant) {
        throw new Error(`Constant '${constantName}' not found in program IDL`);
    }
    return constant.value;
};
exports.getConstantValue = getConstantValue;
const getConstantIntValue = (program, constantName) => {
    return Number((0, exports.getConstantValue)(program, constantName));
};
exports.getConstantIntValue = getConstantIntValue;
//# sourceMappingURL=idlutils.js.map