import { Program } from "@coral-xyz/anchor";

import { AnchorProvider } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import CoordinatorIDL from "../target/idl/coordinator.json";
import type { Coordinator } from "../target/types/coordinator";

export {
  CrunchServiceWithContext,
  CrunchService,
  DesiredState,
} from "./services/crunch.service";

export {
  CruncherServiceWithContext,
  CruncherService,
} from "./services/cruncher.service";

export {
  CrunchModelsAccount,
  ModelAccount,
  CrunchAccount,
} from "./services/crunch.account.service";

export {
  AccountWithAddress,
  CruncherModelWithDesiredState,
} from "./services/types";

export { createRemoteSigner } from "./services/transaction.remote.sign";
export const getCoordinatorProgram = (provider: AnchorProvider) => {
  return new Program(CoordinatorIDL as Coordinator, provider);
};

export const fetchModel = async (
  program: Program<Coordinator>,
  modelAddress: PublicKey,
) => {
  return await program.account.model.fetch(modelAddress);
};
