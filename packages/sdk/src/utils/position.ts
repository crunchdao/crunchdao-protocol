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
  };
};

export const getPositionState = (position: Position, currentEpoch: bigint): PositionState => {
  return currentEpoch < position.activationEpoch ? PositionState.WARMUP : PositionState.ACTIVE;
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
  for (let j = 0; j < numberOfPositions; j++) {
    if (data[i] === 1) {
      positions.push(coder.types.decode("position", data.subarray(i + 1)));
    }
    i += POSITION_BUFFER_SIZE;
  }

  return {
    address,
    data: {
      owner,
      positions: positions.map((p) => convertBNToBigInt(p)),
    },
  };
};

export class PositionsData {
  private owner: PublicKey;
  private positions: Position[];
  private address: PublicKey;

  public static fromPositionsAccount(positionsAccount: PositionsAccount) {
    return new PositionsData(
      positionsAccount.data.owner,
      convertBNToBigInt(positionsAccount.data.positions),
      positionsAccount.address
    );
  }

  private constructor(owner: PublicKey, positions: Position[], address: PublicKey) {
    this.owner = owner;
    this.positions = positions;
    this.address = address;
  }

  public getOwner(): PublicKey {
    return this.owner;
  }

  public getVotingPositions(): Position[] {
    return this.positions.filter((position) => position.targetWithParameters.voting !== undefined);
  }

  public getCoordinatorPositions(coordinator?: PublicKey): Position[] {
    if (!coordinator) {
      return this.positions.filter(
        ({ targetWithParameters }) => targetWithParameters.coordinatorPool !== undefined
      );
    } else {
      return this.positions.filter(({ targetWithParameters }) =>
        targetWithParameters.coordinatorPool?.coordinator.equals(coordinator)
      );
    }
  }
  public getAddress(): PublicKey {
    return this.address;
  }

  public getTotalStakedAmount(): bigint {
    return this.positions.reduce((acc, position) => acc + position.amount, 0n);
  }
}
