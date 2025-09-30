import { AnchorProvider, Program } from "@coral-xyz/anchor";

import { StakingIDL, Staking } from "@crunchdao/programs";

export {
  StakingServiceWithContext,
  createStakingConfig,
  StakingConfig,
} from "./services/staking.service";

export const getStakingProgram = (provider: AnchorProvider) => {
  return new Program(StakingIDL as Staking, provider);
};
