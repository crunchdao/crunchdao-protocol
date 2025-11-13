import { Program } from "@coral-xyz/anchor";
import { PublicKey, TransactionInstruction } from "@solana/web3.js";

import { CoordinatorPool, Staking } from "@crunchdao/programs";

import { convertBigIntToBN } from "./bn";
import { log } from "./logging";
import type { Position } from "../types";

type PositionWithIndex = {
  position: Position;
  index: number;
};

type BaseProcessPositionsParams = {
  positions: PositionWithIndex[];
  stateName: string;
  amountToUnstake: bigint;
  instructionPromises: Array<Promise<TransactionInstruction>>;
};

export type ProcessDelegatePositionsParams = BaseProcessPositionsParams & {
  stakePositionsAddress: PublicKey;
  coordinator: PublicKey;
  coordinatorPoolProgram: Program<CoordinatorPool>;
};

export type ProcessVotingPositionsParams = BaseProcessPositionsParams & {
  stakePositionsAddress: PublicKey;
  stakingProgram: Program<Staking>;
};

type HandlePositionsParams = BaseProcessPositionsParams & {
  buildInstruction: (
    positionWithIndex: PositionWithIndex,
    unstakeAmount: bigint
  ) => Promise<TransactionInstruction>;
};

const handlePositions = ({
  positions,
  stateName,
  amountToUnstake,
  instructionPromises,
  buildInstruction,
}: HandlePositionsParams): bigint => {
  if (positions.length > 0) {
    log.info(`Found ${positions.length} ${stateName} position(s) for undelegation`);
    log.debug(positions);
  }

  let remaining = amountToUnstake;

  for (const positionWithIndex of positions) {
    const { position, index } = positionWithIndex;
    if (remaining === 0n) {
      break;
    }

    const unstakeAmount = position.amount < remaining ? position.amount : remaining;
    instructionPromises.push(buildInstruction(positionWithIndex, unstakeAmount));

    if (unstakeAmount === remaining) {
      remaining = 0n;
      break;
    }

    remaining -= unstakeAmount;
  }
  return remaining;
};

export const processDelegatePositions = ({
  stakePositionsAddress,
  positions,
  stateName,
  amountToUnstake,
  instructionPromises,
  coordinator,
  coordinatorPoolProgram,
}: ProcessDelegatePositionsParams): bigint =>
  handlePositions({
    positions,
    stateName,
    amountToUnstake,
    instructionPromises,
    buildInstruction: ({ index }, unstakeAmount) =>
      coordinatorPoolProgram.methods
        .undelegate(index, convertBigIntToBN(unstakeAmount))
        .accounts({
          coordinator,
          stakePositions: stakePositionsAddress,
        })
        .instruction(),
  });

export const processVotingPositions = ({
  stakePositionsAddress,
  positions,
  stateName,
  amountToUnstake,
  instructionPromises,
  stakingProgram,
}: ProcessVotingPositionsParams): bigint =>
  handlePositions({
    positions,
    stateName,
    amountToUnstake,
    instructionPromises,
    buildInstruction: ({ index, position }, unstakeAmount) =>
      stakingProgram.methods
        .closePosition(index, position.targetWithParameters, convertBigIntToBN(unstakeAmount))
        .accounts({
          stakePositions: stakePositionsAddress,
        })
        .instruction(),
  });
