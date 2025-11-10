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
