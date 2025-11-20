export const calculateCrunchApy = (
  epochEmission: bigint, // From season.epoch_emission
  totalStake: bigint, // Sum of all stake across all coordinators
  epochsPerYear: number = 52
) => {
  if (totalStake === 0n) return 0;

  // The reward_ratio is: FRAC_64² / totalStake
  // The reward formula is: (amount * epochEmission * reward_ratio) / FRAC_64²
  // Which simplifies to: (amount * epochEmission) / totalStake

  const epochYieldRate = Number(epochEmission) / Number(totalStake);
  return epochYieldRate * epochsPerYear * 100;
};
