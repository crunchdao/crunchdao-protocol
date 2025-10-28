import { Program } from "@coral-xyz/anchor";
import { PublicKey, TransactionInstruction } from "@solana/web3.js";

import { CoordinatorPool } from "@crunchdao/programs";

import { convertBigIntToBN } from "./bn";
import { log } from "./logging";
import type { StakingPositions } from "../types";

type PositionWithIndex = {
  position: StakingPositions["positions"][number];
  index: number;
};

export type ProcessPositionsParams = {
  positions: PositionWithIndex[];
  stateName: string;
  amountToUnstake: bigint;
  instructionPromises: Array<Promise<TransactionInstruction>>;
  coordinator: PublicKey;
  coordinatorPoolProgram: Program<CoordinatorPool>;
};

export const processPositions = ({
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

    const unstakeAmount = position.crnchStaked < remaining ? position.crnchStaked : remaining;
    instructionPromises.push(
      coordinatorPoolProgram.methods
        .undelegate(index, convertBigIntToBN(unstakeAmount))
        .accounts({
          coordinator,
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
