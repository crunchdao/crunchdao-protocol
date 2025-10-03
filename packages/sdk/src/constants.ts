import { Program } from "@coral-xyz/anchor";
import { AnchorProvider } from "@coral-xyz/anchor";
import { CoordinatorIDL, Coordinator } from "@crunchdao/programs";

export const programId = CoordinatorIDL.address;

export const getCoordinatorProgram = (provider: AnchorProvider) => {
  return new Program<Coordinator>(CoordinatorIDL, provider);
};
