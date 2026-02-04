import { Program } from "@coral-xyz/anchor";
import { PublicKey, TransactionInstruction } from "@solana/web3.js";

import { CoordinatorPool, Staking } from "@crunchdao/programs";

import { convertBigIntToBN } from "./bn";
import { log } from "./logging";
import type { PositionWithIndex } from "./position";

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
  /** Override signer for PDA derivation (e.g., multisig vault) */
  signer?: PublicKey;
};

export type ProcessVotingPositionsParams = BaseProcessPositionsParams & {
  stakePositionsAddress: PublicKey;
  stakingProgram: Program<Staking>;
  /** Override signer for PDA derivation (e.g., multisig vault) */
  signer?: PublicKey;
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
    const { position } = positionWithIndex;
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
  signer,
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
          ...(signer ? { signer } : {}),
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
  signer,
}: ProcessVotingPositionsParams): bigint =>
  handlePositions({
    positions,
    stateName,
    amountToUnstake,
    instructionPromises,
    buildInstruction: ({ index }, unstakeAmount) =>
      stakingProgram.methods
        .closePosition(index, { voting: {} }, convertBigIntToBN(unstakeAmount))
        .accounts({
          ...(signer ? { userKey: signer } : {}),
          stakePositions: stakePositionsAddress,
        })
        .instruction(),
  });
