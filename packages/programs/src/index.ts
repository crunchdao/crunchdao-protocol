// Coordinator exports
export { Coordinator } from './coordinator';
export type { Coordinator as CoordinatorProgram } from './coordinator';
import CoordinatorIDL from './coordinator.json';
export { CoordinatorIDL };

// Staking exports  
export { Staking } from './staking';
export type { Staking as StakingProgram } from './staking';
import StakingIDL from './staking.json';
export { StakingIDL };

// Re-export all types for convenience
export * from './coordinator';
export * from './staking';