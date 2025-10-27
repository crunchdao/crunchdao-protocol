import type { Position, StakeAccountPositions, TargetWithParameters } from "../types.js";
import { PositionState } from "../types";

export const getPositionState = (position: Position, currentEpoch: bigint): PositionState => {
  return currentEpoch < position.activationEpoch ? PositionState.WARMUP : PositionState.ACTIVE;
};

export const getPositionStateName = (state: PositionState): string => {
  return PositionState[state];
};

export const getAmountByTargetAndState = (options: {
  stakeAccountPositions: StakeAccountPositions;
  targetWithParameters: TargetWithParameters;
  positionState: PositionState;
  epoch: bigint;
}): bigint => {
  const { stakeAccountPositions, targetWithParameters, positionState, epoch } = options;

  return stakeAccountPositions.positions
    .filter((p) => getPositionState(p, epoch) === positionState)
    .filter((p) => {
      if (targetWithParameters.voting) {
        return p.targetWithParameters.voting !== undefined;
      }
      return (
        p.targetWithParameters.coordinatorPool?.coordinator &&
        targetWithParameters.coordinatorPool.coordinator.equals(
          p.targetWithParameters.coordinatorPool.coordinator
        )
      );
    })
    .map((p) => p.crnchStaked)
    .reduce((sum, amount) => sum + amount, 0n);
};
