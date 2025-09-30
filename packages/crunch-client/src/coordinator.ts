import { Program } from "@coral-xyz/anchor";

import { AnchorProvider } from "@coral-xyz/anchor";
import { CoordinatorIDL, Coordinator } from "@crunchdao/programs";

export { Coordinator };

export {
  CrunchServiceWithContext,
  CrunchService,
  DesiredState,
  HardwareType,
} from "./services/crunch.service";
export { CruncherServiceWithContext, CruncherService } from "./services/cruncher.service";

export {
  CoordinatorConfig,
  CrunchAccount,
  CruncherAccount,
  ModelAccount,
  CrunchModelsAccount,
  Checkpoint,
  CheckpointClaimRecord,
  CrunchAccountServiceWithContext,
  CrunchAccountService,
} from "./services/crunch.account.service";

export { AccountWithAddress, CruncherModelWithDesiredState } from "./services/types";

export { createRemoteSigner } from "./services/transaction.remote.sign";

const programId = CoordinatorIDL.address;
export { programId };

export const getCoordinatorProgram = (provider: AnchorProvider) => {
  return new Program<Coordinator>(CoordinatorIDL, provider);
};

export { getPriorityFeeMedian } from "./services/priorityfee";

export * from "./services/coordinator.service";
