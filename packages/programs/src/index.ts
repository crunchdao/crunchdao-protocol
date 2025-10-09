export { Coordinator } from "./coordinator";
export type { Coordinator as CoordinatorProgram } from "./coordinator";
import CoordinatorIDL from "./coordinator.json";
export { CoordinatorIDL };

export { Staking } from "./staking";
export type { Staking as StakingProgram } from "./staking";
import StakingIDL from "./staking.json";
export { StakingIDL };

export * from "./coordinator";
export * from "./staking";
export * from "./staking-pool";