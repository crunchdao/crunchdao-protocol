import { AnchorProvider, Program } from "@coral-xyz/anchor";

import StakingIDL from "../target/idl/staking.json";
import type { Staking } from "../target/types/staking";

export { StakingServiceWithContext } from "./services/staking.service";

export const getStakingProgram = (provider: AnchorProvider) => {
  return new Program(StakingIDL as Staking, provider);
};
