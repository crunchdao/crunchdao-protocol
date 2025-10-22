import { Program } from "@coral-xyz/anchor";

export const getConstantValue = (program: Program<any>, constantName: string) => {
  const constant = program.idl.constants.find(
    (constant: { name: string; value: unknown }) => constant.name === constantName
  );
  if (!constant) {
    throw new Error(`Constant '${constantName}' not found in program IDL`);
  }

  // If the value is a string with surrounding quotes, parse it
  if (
    typeof constant.value === "string" &&
    constant.value.startsWith('"') &&
    constant.value.endsWith('"')
  ) {
    return JSON.parse(constant.value);
  }

  return constant.value;
};

export const getConstantIntValue = (program: Program<any>, constantName: string) => {
  return Number(getConstantValue(program, constantName));
};
