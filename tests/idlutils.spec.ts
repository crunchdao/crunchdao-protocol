import { Program, AnchorProvider } from "@coral-xyz/anchor";
import { getConstantIntValue } from "@crunchdao/crunch-client";
import { Coordinator, CoordinatorIDL } from "@crunchdao/programs";

describe("idlutils", () => {
  it("should get the max coordinator name length", () => {
    let provider = AnchorProvider.env();
    const program = new Program(CoordinatorIDL as Coordinator, provider);
    const maxCoordinatorNameLength = getConstantIntValue(program, "maxCoordinatorNameLength");
    expect(maxCoordinatorNameLength).toBe(32);
  });
});
