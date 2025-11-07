import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import type { AnchorWallet } from "@solana/wallet-adapter-react";

import { Connection, PublicKey, TransactionInstruction, TransactionMessage } from "@solana/web3.js";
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
import { processPositions } from "./utils/position-data";
import { getCoordinatorPoolDataProxy } from "./services/coordinator-pool";
import { CoordinatorPoolDataProxy } from "./services/coordinator-pool/coordinator-pool-proxy";
import { bigintMax, bigintMin } from "./utils/bigint";
import { getDelegationRecordAddress, getDepositAddress, getStakingAccountAddress } from "./pdas";
import { PositionAccountJs } from "./staking/PositionAccountJs";

setLevel("warn");

export { CoordinatorPoolDataProxy };

export type Network = "mainnet" | "devnet" | "localnet";

export type StakingClientConfig = {
  connection: Connection;
  network?: Network;
  wallet: AnchorWallet;
};

export class StakingClient {
  private connection: Connection;
  private wallet: AnchorWallet;
  private provider: AnchorProvider;
  private network: Network;
  private stakingProgram: Program<Staking>;
  private coordinatorPoolProgram: Program<CoordinatorPool>;
  private stakingService: StakingService;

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

  getDepositCrnchAccount() {
    return this.stakingService.getDepositCrnchAccount();
  }

  getUserCrnchATA() {
    return this.stakingService.getUserCrnchATA();
  }

  getUserStakingAmountPerCoordinator(): Promise<Map<string, bigint>> {
    return this.stakingService.getUserStakingAmountPerCoordinator();
  }

  private async getDynamicPositionsAccountAddress(): Promise<PublicKey> {
    return await PublicKey.createWithSeed(
      this.wallet.publicKey,
      "staking-positions",
      this.stakingProgram.programId
    );
  }

  async getUserPositionsAccountAddress(): Promise<PublicKey> {
    return await this.getDynamicPositionsAccountAddress();
  }

  async getUserPositionsAccount(): Promise<StakingPositions> {
    const userStakingPositionsAccountAddress = await this.getUserPositionsAccountAddress();
    const positions = await this.stakingProgram.account.stakingPositions.fetch(
      userStakingPositionsAccountAddress
    );
    return convertBNToBigInt(positions);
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

  async stakeToCoordinator(coordinator: PublicKey, amount: bigint): Promise<string> {
    const signature = await this.coordinatorPoolProgram.methods
      .delegate(convertBigIntToBN(amount))
      .accounts({
        coordinator,
        stakePositions: await this.getDynamicPositionsAccountAddress(),
      })
      .rpc();

    return signature;
  }

  async unstakeFromCoordinator(coordinator: PublicKey, amount: bigint): Promise<string | null> {
    const stakeAccountPositions = await this.getUserPositionsAccount();
    const connection = this.connection;
    const currentEpoch = await getCurrentEpoch(connection);

    const instructionPromises: Promise<TransactionInstruction>[] = [];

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

    let remainingAmount = processPositions({
      positions: warmupPositions,
      stateName: "WARMUP",
      amountToUnstake: amount,
      instructionPromises,
      coordinator,
      coordinatorPoolProgram: this.coordinatorPoolProgram,
    });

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

      remainingAmount = processPositions({
        positions: activePositions,
        stateName: "ACTIVE",
        amountToUnstake: remainingAmount,
        instructionPromises,
        coordinator,
        coordinatorPoolProgram: this.coordinatorPoolProgram,
      });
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

  async getStakingPositionsAccount(): Promise<PositionAccountJs | null> {
    const [_, stakePositionAccountAddress] =
      await this.stakingService.getDynamicPositionsAccountAddressWithSeed();

    const inbuf = await this.stakingProgram.provider.connection.getAccountInfo(
      stakePositionAccountAddress
    );
    if (!inbuf) {
      return null;
    }
    const positionAccount = new PositionAccountJs(inbuf.data, this.stakingProgram.idl);
    return convertBNToBigInt(positionAccount);
  }

  async depositAmount(amount: bigint): Promise<string> {
    const userStakingAccountPDA = getStakingAccountAddress(this.wallet.publicKey);
    const stakingAccount = await this.stakingProgram.account.stakingAccount.fetchNullable(
      userStakingAccountPDA
    );

    const crunchMint = getNetworkConstants(this.network).CRNCH_TOKEN;
    const instructions: TransactionInstruction[] = [];
    if (!stakingAccount) {
      await this.stakingService.withCreateStakeAccount(instructions);
      log.debug(`creating a staking account for ${this.wallet.publicKey.toBase58()}`);
    }

    const userDepositCrnchPDA = getDepositAddress(this.wallet.publicKey);
    log.info(
      `getting token account address for ${this.wallet.publicKey.toBase58()} and ${crunchMint.toBase58()}`
    );
    const fromTokenAccount = await getAssociatedTokenAddressSync(
      crunchMint,
      this.wallet.publicKey,
      false
    );

    log.info(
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

  async withdrawAmount(amount: bigint): Promise<string> {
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
    const stakeAccountPositionsAddress = await this.getUserPositionsAccountAddress();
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
    const payerKey = simulationPayer ?? this.wallet.publicKey;

    for (const instruction of instructions.advanceDelegationRecordInstructions) {
      const { blockhash } = await this.connection.getLatestBlockhash();
      const message = new TransactionMessage({
        payerKey,
        recentBlockhash: blockhash,
        instructions: [instruction],
      }).compileToLegacyMessage();
      const res = await this.connection.simulateTransaction(message);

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

  public async claimRewards(): Promise<string> {
    const instructions = await this.getAdvanceDelegationRecordInstructions();

    if (instructions.advanceDelegationRecordInstructions.length === 0) {
      log.info("No rewards to claim");
      return "";
    }

    log.info(
      `Claiming rewards from ${instructions.advanceDelegationRecordInstructions.length} coordinator(s)`
    );

    return sendTransaction(
      this.connection,
      this.wallet,
      instructions.advanceDelegationRecordInstructions
    );
  }
}
