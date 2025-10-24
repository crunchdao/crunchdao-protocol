import type { Position, StakeAccountPositions, TargetWithParameters } from "../types.js";
import { PositionState } from "../types";

export const getPositionState = (position: Position, currentEpoch: bigint): PositionState => {
  if (currentEpoch < position.activationEpoch) {
    return PositionState.LOCKING;
  }
  if (!position.unlockingStart) {
    return PositionState.LOCKED;
  }
  const hasActivated = position.activationEpoch <= currentEpoch;
  const unlockStarted = position.unlockingStart <= currentEpoch;
  const unlockEnded = position.unlockingStart + 1n <= currentEpoch;

  if (hasActivated && !unlockStarted) {
    return PositionState.PREUNLOCKING;
  } else if (unlockStarted && !unlockEnded) {
    return PositionState.UNLOCKING;
  } else {
    return PositionState.UNLOCKED;
  }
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
