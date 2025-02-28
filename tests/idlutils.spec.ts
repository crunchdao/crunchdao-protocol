import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";

import { getConstantValue, getConstantIntValue } from "../lib/utils/idlutils";

import { Coordinator } from "../target/types/coordinator";
const IDL = require("../target/idl/coordinator.json");

describe("idlutils", () => {
  it("should get the max coordinator name length", () => {
    let provider = anchor.AnchorProvider.env();
    const program = new Program(IDL as Coordinator, provider);
    const maxCoordinatorNameLength = getConstantIntValue(
      program,
      "maxCoordinatorNameLength",
    );
    expect(maxCoordinatorNameLength).toBe(32);
  });
});
