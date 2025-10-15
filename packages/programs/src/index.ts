export { Coordinator } from "./coordinator";
export type { Coordinator as CoordinatorProgram } from "./coordinator";
import CoordinatorIDL from "./coordinator.json";
export { CoordinatorIDL };

export { Staking } from "./staking";
export type { Staking as StakingProgram } from "./staking";
import StakingIDL from "./staking.json";
export { StakingIDL };

export { CoordinatorPool } from "./coordinator_pool";
export type { CoordinatorPool as CoordinatorPoolProgram } from "./coordinator_pool";
import CoordinatorPoolIDL from "./coordinator_pool.json";
export { CoordinatorPoolIDL };

export * from "./coordinator";
export * from "./staking";
export * from "./coordinator_pool";
