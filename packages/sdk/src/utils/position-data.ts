import { Program } from "@coral-xyz/anchor";
import { PublicKey, TransactionInstruction } from "@solana/web3.js";

import { CoordinatorPool } from "@crunchdao/programs";

import { convertBigIntToBN } from "./bn";
import { log } from "./logging";
import type { Position } from "../types";

type PositionWithIndex = {
  position: Position;
  index: number;
};

export type ProcessPositionsParams = {
  stakePositionsAddress: PublicKey;
  positions: PositionWithIndex[];
  stateName: string;
  amountToUnstake: bigint;
  instructionPromises: Array<Promise<TransactionInstruction>>;
  coordinator: PublicKey;
  coordinatorPoolProgram: Program<CoordinatorPool>;
};

export const processPositions = ({
  stakePositionsAddress,
  positions,
  stateName,
  amountToUnstake,
  instructionPromises,
  coordinator,
  coordinatorPoolProgram,
}: ProcessPositionsParams): bigint => {
  if (positions.length > 0) {
    log.info(`Found ${positions.length} ${stateName} position(s) for undelegation`);
    log.debug(positions);
  }

  let remaining = amountToUnstake;

  for (const { position, index } of positions) {
    if (remaining === 0n) {
      break;
    }

    const unstakeAmount = position.amount < remaining ? position.amount : remaining;
    instructionPromises.push(
      coordinatorPoolProgram.methods
        .undelegate(index, convertBigIntToBN(unstakeAmount))
        .accounts({
          coordinator,
          stakePositions: stakePositionsAddress,
        })
        .instruction()
    );

    if (unstakeAmount === remaining) {
      remaining = 0n;
      break;
    }

    remaining -= unstakeAmount;
  }

  return remaining;
};
