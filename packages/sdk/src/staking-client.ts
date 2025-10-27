import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import type { AnchorWallet } from "@solana/wallet-adapter-react";

import { Connection, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import {
  createTransferInstruction,
  getAssociatedTokenAddressSync,
  TokenAccountNotFoundError,
} from "@solana/spl-token";

import { Staking, CoordinatorPool, StakingIDL, CoordinatorPoolIDL } from "@crunchdao/programs";
import { epochToDate, getCurrentEpoch } from "./utils/clock";
import { getPositionState } from "./utils/position";
import { convertBigIntToBN, convertBNToBigInt } from "./utils/bn";
import { sendTransaction } from "./utils/transaction";
import { PositionState, StakingPositions } from "./types";
import { StakingService, StakingServiceWithContext } from "./services/staking";
import { getNetworkConstants } from "./config";
import { log, setLevel } from "./utils";
import { getCoordinatorPoolDataProxy } from "./services/coordinator-pool";
import { CoordinatorPoolDataProxy } from "./services/coordinator-pool/coordinator-pool-proxy";
import { bigintMax, bigintMin } from "./utils/bigint";
import {
  getDelegationRecordAddress,
  getDepositAddress,
  getStakingAccountAddress,
  getStakingPositionsAddress,
} from "./pdas";

setLevel("debug");

export { CoordinatorPoolDataProxy };

export type Network = "mainnet" | "devnet" | "localnet";

export type StakingClientConfig = {
  connection: Connection;
  network?: Network;
  wallet: AnchorWallet;
};

export class StakingClient {
  connection: Connection;
  wallet: AnchorWallet;
  provider: AnchorProvider;
  network: Network;
  stakingProgram: Program<Staking>;
  coordinatorPoolProgram: Program<CoordinatorPool>;
  stakingService: StakingService;

  constructor(config: StakingClientConfig) {
    const { connection, network, wallet } = config;

    this.connection = connection;
    this.wallet = wallet;
    this.network = network || "localnet";

    this.provider = new AnchorProvider(this.connection, this.wallet, {
      skipPreflight: true,
    });

    this.stakingProgram = new Program(StakingIDL as Staking, this.provider);
    this.coordinatorPoolProgram = new Program(CoordinatorPoolIDL as CoordinatorPool, this.provider);
    this.stakingService = StakingServiceWithContext({
      program: this.stakingProgram,
      CRNCH_TOKEN: getNetworkConstants(this.network).CRNCH_TOKEN,
    });
  }

  getUserPositionsAccountAddress(): PublicKey {
    const userStakingAccountPDA = getStakingAccountAddress(this.wallet.publicKey);
    return getStakingPositionsAddress(userStakingAccountPDA);
  }

  async getUserPositionsAccount(): Promise<StakingPositions> {
    const userStakingPositionsAccountAddress = this.getUserPositionsAccountAddress();

    return convertBNToBigInt(
      await this.stakingProgram.account.stakingPositions.fetch(userStakingPositionsAccountAddress)
    );
  }

  async getAvailableAmountToStake(): Promise<bigint> {
    try {
      const depositAccount = await this.stakingService.getDepositCrnchAccount();
      const depositAmount = depositAccount.amount;

      const stakedAmounts = await this.getUserPositionsAccount();

      let totalStaked = stakedAmounts.positions.reduce((a, b) => a + b.crnchStaked, 0n);

      return depositAmount - totalStaked;
    } catch (error) {
      if (error instanceof TokenAccountNotFoundError) {
        return 0n;
      }
      log.error(`Error getting available amount to stake: ${error}`);
      throw error;
    }
  }

  async unstakeFromCoordinator(coordinator: PublicKey, amount: bigint): Promise<string | null> {
    const stakeAccountPositions = await this.getUserPositionsAccount();
    const connection = this.connection;
    const currentEpoch = await getCurrentEpoch(connection);

    const instructionPromises: Promise<TransactionInstruction>[] = [];

    // Helper function to process positions of a given state
    // Returns the remaining amount after processing
    const processPositions = (
      positions: Array<{ position: StakingPositions["positions"][number]; index: number }>,
      stateName: string,
      amountToUnstake: bigint
    ): bigint => {
      if (positions.length > 0) {
        log.info(`Found ${positions.length} ${stateName} position(s) for undelegation`);
        log.debug(positions);
      }

      let remaining = amountToUnstake;

      for (const { position, index } of positions) {
        if (remaining === 0n) {
          break;
        }

        if (position.crnchStaked < remaining) {
          // Position has less than we need - unstake entire position
          instructionPromises.push(
            this.coordinatorPoolProgram.methods
              .undelegate(index, convertBigIntToBN(position.crnchStaked))
              .accounts({
                coordinator,
              })
              .instruction()
          );
          remaining -= position.crnchStaked;
        } else {
          // Position has enough - unstake only what we need
          instructionPromises.push(
            this.coordinatorPoolProgram.methods
              .undelegate(index, convertBigIntToBN(remaining))
              .accounts({
                coordinator,
              })
              .instruction()
          );
          remaining = 0n;
          break;
        }
      }

      return remaining;
    };

    // First, unstake from WARMUP positions
    const warmupPositions = stakeAccountPositions.positions
      .map((p, i) => ({ position: p, index: i }))
      .reverse()
      .filter(
        ({ position }) =>
          position.targetWithParameters.coordinatorPool?.coordinator !== undefined &&
          position.targetWithParameters.coordinatorPool.coordinator.equals(coordinator) &&
          PositionState.WARMUP === getPositionState(position, currentEpoch)
      );

    let remainingAmount = processPositions(warmupPositions, "WARMUP", amount);

    // If amount is still remaining, unstake from ACTIVE positions
    if (remainingAmount > 0n) {
      const activePositions = stakeAccountPositions.positions
        .map((p, i) => ({ position: p, index: i }))
        .reverse()
        .filter(
          ({ position }) =>
            position.targetWithParameters.coordinatorPool?.coordinator !== undefined &&
            position.targetWithParameters.coordinatorPool.coordinator.equals(coordinator) &&
            PositionState.ACTIVE === getPositionState(position, currentEpoch)
        );

      remainingAmount = processPositions(activePositions, "ACTIVE", remainingAmount);
    }

    const instructions = await Promise.all(instructionPromises);
    if (instructions.length === 0) {
      log.info("No eligible positions found for undelegation");
      return null;
    }

    const totalUnstaked = amount - remainingAmount;
    log.info(
      `Unstaking ${totalUnstaked} CRNCH from ${instructions.length} position(s) (${
        remainingAmount > 0n ? `${remainingAmount} remaining` : "fully unstaked"
      })`
    );

    if (remainingAmount > 0n) {
      log.warn(
        `Could not unstake full amount. Remaining: ${remainingAmount} CRNCH (insufficient eligible positions)`
      );
    }

    return sendTransaction(connection, this.wallet, instructions);
  }

  async depositAmount(amount: number): Promise<string> {
    const userStakingAccountPDA = getStakingAccountAddress(this.wallet.publicKey);
    const stakingAccount = await this.stakingProgram.account.stakingAccount.fetchNullable(
      userStakingAccountPDA
    );

    const crunchMint = getNetworkConstants(this.network).CRNCH_TOKEN;
    const instructions: TransactionInstruction[] = [];
    if (!stakingAccount) {
      instructions.push(
        await this.stakingProgram.methods
          .createStakeAccount()
          .accounts({
            payer: this.wallet.publicKey,
            crunchMint: crunchMint,
          })
          .instruction()
      );
      log.debug(`creating a staking account for ${this.wallet.publicKey.toBase58()}`);
    }

    const userDepositCrnchPDA = getDepositAddress(this.wallet.publicKey);
    log.debug(`getting token account address for ${this.wallet.publicKey.toBase58()}`);
    const fromTokenAccount = await getAssociatedTokenAddressSync(
      crunchMint,
      this.wallet.publicKey,
      false
    );

    log.debug(
      `fromTokenAccountAddress ${fromTokenAccount.toBase58()} toTokenAccountAddress ${userDepositCrnchPDA.toBase58()} fetching account`
    );

    // Add token transfer instructions to transaction
    instructions.push(
      createTransferInstruction(
        fromTokenAccount,
        userDepositCrnchPDA,
        this.wallet.publicKey,
        amount
      )
    );

    return sendTransaction(this.connection, this.wallet, instructions);
  }

  async withdrawAmount(amount: number): Promise<string> {
    const walletPublicKey = this.wallet.publicKey!;

    //the user's deposit PDA token account is the source account for the withdraw
    const userDepositPDAAddress = getDepositAddress(this.wallet.publicKey);

    const crunchMint = getNetworkConstants(this.network).CRNCH_TOKEN;
    //the user's token account is the destination account for the withdraw
    //this account is owned by the user's wallet
    const toTokenAccountAddress = await getAssociatedTokenAddressSync(
      crunchMint,
      walletPublicKey,
      false
    );

    return await this.stakingProgram.methods
      .withdraw(new BN(amount))
      .accounts({
        userWallet: toTokenAccountAddress,
        userDeposit: userDepositPDAAddress,
        crunchMint: crunchMint,
      })
      .rpc();
  }

  public async getDelegationRecord(coordinator: PublicKey, stakeAccountPositions: PublicKey) {
    return this.coordinatorPoolProgram.account.delegationRecord
      .fetchNullable(getDelegationRecordAddress(coordinator, stakeAccountPositions))
      .then((record) => convertBNToBigInt(record));
  }

  public async getPoolDataAccount(): Promise<CoordinatorPoolDataProxy> {
    const poolDataProxy = await getCoordinatorPoolDataProxy(this.coordinatorPoolProgram);
    return poolDataProxy;
  }

  async getAdvanceDelegationRecordInstructions(payer?: PublicKey) {
    const poolData = await this.getPoolDataAccount();
    const stakeAccountPositionsAddress = this.getUserPositionsAccountAddress();
    const stakeAccountPositions = await this.getUserPositionsAccount();
    const allCoordinators = await poolData.extractCoordinatorData();
    const coordinators = allCoordinators
      .map((coordinator) => {
        const positionsWithCoordinator = stakeAccountPositions.positions.filter(
          ({ targetWithParameters }) =>
            targetWithParameters.coordinatorPool?.coordinator.equals(coordinator.pubkey)
        );

        let lowestEpoch;
        for (const position of positionsWithCoordinator) {
          lowestEpoch = bigintMin(position.activationEpoch, lowestEpoch);
        }

        return {
          ...coordinator,
          lowestEpoch,
        };
      })
      .filter(({ lowestEpoch }) => lowestEpoch !== undefined);

    const delegationRecords = await Promise.all(
      coordinators.map(({ pubkey }) =>
        this.getDelegationRecord(pubkey, stakeAccountPositionsAddress)
      )
    );

    let lowestEpoch: bigint | undefined;
    for (const [index, coordinator] of coordinators.entries()) {
      const maximum = bigintMax(coordinator.lowestEpoch, delegationRecords[index]?.lastEpoch);
      lowestEpoch = bigintMin(lowestEpoch, maximum);
    }

    const currentEpoch = await getCurrentEpoch(this.connection);

    // Filter out delegationRecord that are up to date
    const filteredCoordinators = coordinators.filter((_, index) => {
      return !(delegationRecords[index]?.lastEpoch === currentEpoch);
    });

    // anchor does not calculate the correct pda for other programs
    // therefore we need to manually calculate the pdas
    const advanceDelegationRecordInstructions = await Promise.all(
      filteredCoordinators.map(({ pubkey }) =>
        this.coordinatorPoolProgram.methods
          .claim()
          .accountsPartial({
            userKey: payer ?? this.wallet.publicKey,
            coordinator: pubkey,
            stakeAccountPositions: stakeAccountPositionsAddress,
          })
          .instruction()
      )
    );

    /* TODO: implement merging positions when we have the dynamic postions array
    const mergePositionsInstruction = await Promise.all(
      publishers.map(({ pubkey }) =>
        this.integrityPoolProgram.methods
          .mergeDelegationPositions()
          .accounts({
            owner: this.wallet.publicKey,
            publisher: pubkey,
            stakeAccountPositions,
          })
          .instruction()
      )
    );*/

    return {
      advanceDelegationRecordInstructions,
      lowestEpoch,
    };
  }

  public async getClaimableRewards(simulationPayer?: PublicKey) {
    const instructions = await this.getAdvanceDelegationRecordInstructions(simulationPayer);

    let totalRewards = 0n;
    const simulationLogs: string[][] = [];

    for (const instruction of instructions.advanceDelegationRecordInstructions) {
      const tx = new Transaction().add(instruction);
      tx.feePayer = simulationPayer ?? this.wallet.publicKey;
      const res = await this.connection.simulateTransaction(tx);

      if (res.value.logs) {
        simulationLogs.push(res.value.logs);
      }

      const val = res.value.returnData?.data[0];
      if (val === undefined) {
        continue;
      }
      const buffer = Buffer.from(val, "base64").reverse();
      totalRewards += BigInt("0x" + buffer.toString("hex"));
    }

    return {
      totalRewards,
      expiry:
        instructions.lowestEpoch === undefined
          ? undefined
          : epochToDate(instructions.lowestEpoch + 53n),
      simulationLogs,
    };
  }
}
