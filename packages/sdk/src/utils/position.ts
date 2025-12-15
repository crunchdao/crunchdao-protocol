import { BorshCoder } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";

import { Staking } from "@crunchdao/programs";
import type { Position, PositionAnchor } from "../types.js";
import { PositionState } from "../types";
import { convertBNToBigInt } from "./bn";

export const POSITION_BUFFER_SIZE = 200;
export const POSITIONS_ACCOUNT_HEADER_SIZE = 40; //POSITION_DATA_LEN

export type PositionsAccount = {
  address: PublicKey;
  data: {
    owner: PublicKey;
    positions: Position[];
    positionIndexes: number[];
  };
};

export type PositionWithIndex = {
  position: Position;
  index: number;
};

export const getPositionState = (position: Position, currentEpoch: bigint): PositionState => {
  if (currentEpoch < position.activationEpoch) {
    return PositionState.LOCKING;
  } else {
    if (position.unlockingStart === null) {
      return PositionState.LOCKED;
    } else {
      let hasActivated = position.activationEpoch <= currentEpoch;
      let unlockStarted = position.unlockingStart <= currentEpoch;
      let unlockEnded = position.unlockingStart + 1n <= currentEpoch;

      if (hasActivated && !unlockStarted) {
        return PositionState.PREUNLOCKING;
      } else if (unlockStarted && !unlockEnded) {
        return PositionState.UNLOCKING;
      } else {
        return PositionState.UNLOCKED;
      }
    }
  }
};

export const getPositionStateName = (state: PositionState): string => {
  return PositionState[state];
};

export const deserializeStakeAccountPositions = (
  address: PublicKey,
  data: Buffer,
  idl: Staking
): PositionsAccount => {
  const coder = new BorshCoder(idl);
  let i = 8; // Skip discriminator
  const owner = new PublicKey(data.subarray(i, i + 32));
  const numberOfPositions = Math.floor(
    (data.length - POSITIONS_ACCOUNT_HEADER_SIZE) / POSITION_BUFFER_SIZE
  );
  i += 32;
  const positions: PositionAnchor[] = [];
  const positionIndexes: number[] = [];
  for (let j = 0; j < numberOfPositions; j++) {
    if (data[i] === 1) {
      positions.push(coder.types.decode("position", data.subarray(i + 1)));
      positionIndexes.push(j);
    }
    i += POSITION_BUFFER_SIZE;
  }

  return {
    address,
    data: {
      owner,
      positions: positions.map((p) => convertBNToBigInt(p)),
      positionIndexes,
    },
  };
};

export class PositionsData {
  private owner: PublicKey;
  private positions: Position[];
  private positionsWithIndex: PositionWithIndex[];
  private address: PublicKey;

  public static fromPositionsAccount(positionsAccount: PositionsAccount) {
    return new PositionsData(
      positionsAccount.data.owner,
      positionsAccount.data.positions,
      positionsAccount.data.positionIndexes,
      positionsAccount.address
    );
  }

  private constructor(
    owner: PublicKey,
    positions: Position[],
    positionIndexes: number[],
    address: PublicKey
  ) {
    this.owner = owner;
    this.positions = positions;
    this.positionsWithIndex = positions.map((position, idx) => ({
      position,
      index: positionIndexes[idx] ?? idx,
    }));
    this.address = address;
  }

  public getOwner(): PublicKey {
    return this.owner;
  }

  private getPositionsWithIndex(): PositionWithIndex[] {
    return this.positionsWithIndex;
  }

  public getVotingPositionsWithIndex(): PositionWithIndex[] {
    return this.getPositionsWithIndex().filter(
      ({ position }) => position.targetWithParameters.voting !== undefined
    );
  }

  public getPositions(): Position[] {
    return this.getPositionsWithIndex().map(({ position }) => position);
  }

  public getVotingPositions(): Position[] {
    return this.getVotingPositionsWithIndex().map(({ position }) => position);
  }

  public getCoordinatorPositionsWithIndex(coordinator?: PublicKey): PositionWithIndex[] {
    return this.getPositionsWithIndex().filter(({ position }) => {
      const coordinatorPool = position.targetWithParameters.coordinatorPool;
      if (!coordinatorPool) {
        return false;
      }
      return coordinator ? coordinatorPool.coordinator.equals(coordinator) : true;
    });
  }

  public getCoordinatorPositions(coordinator?: PublicKey): Position[] {
    return this.getCoordinatorPositionsWithIndex(coordinator).map(({ position }) => position);
  }

  public getAddress(): PublicKey {
    return this.address;
  }

  public getTotalStakedAmount(): bigint {
    return this.positions.reduce((acc, position) => acc + position.amount, 0n);
  }
}
