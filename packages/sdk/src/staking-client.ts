import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import type { AnchorWallet } from "@solana/wallet-adapter-react";

import { Connection, PublicKey, TransactionInstruction, TransactionMessage } from "@solana/web3.js";
import {
  createTransferInstruction,
  getAssociatedTokenAddressSync,
  TokenAccountNotFoundError,
} from "@solana/spl-token";
import {
  getTokenOwnerRecordAddress,
  PROGRAM_VERSION_V2,
  withCreateTokenOwnerRecord,
} from "@solana/spl-governance";

import { Staking, CoordinatorPool, StakingIDL, CoordinatorPoolIDL } from "@crunchdao/programs";
import { epochToDate, getCurrentEpoch } from "./utils/clock";
import { getPositionState } from "./utils/position";
import { convertBigIntToBN, convertBNToBigInt } from "./utils/bn";
import { sendTransaction } from "./utils/transaction";
import { PositionState, Season } from "./types";
import { StakingConfig, StakingService, StakingServiceWithContext } from "./services/staking";
import { getNetworkConstants } from "./config";
import { calculateCrunchApy, log, PositionsData, setLevel } from "./utils";
import { processDelegatePositions, processVotingPositions } from "./utils/position-data";
import { getCoordinatorPoolDataProxy } from "./services/coordinator-pool";
import { CoordinatorPoolDataProxy } from "./services/coordinator-pool/coordinator-pool-proxy";
import { bigintMax, bigintMin } from "./utils/bigint";
import {
  getCoordinatorAddress,
  getDelegationRecordAddress,
  getDepositAddress,
  getSeasonsAddress,
  getStakingAccountAddress,
} from "./pdas";
import { deserializeStakeAccountPositions } from "./utils/position";
import { GOVERNANCE_ADDRESS } from "./constants";
import { getStakingConfig } from "./services/staking";
import { StakingStatistics } from "./staking_statistics";
import { Network, ClientConfig } from "./utils/client";
setLevel("warn");

export { CoordinatorPoolDataProxy };
export { ClientConfig as StakingClientConfig };
export { Network };

export class StakingClient {
  private connection: Connection;
  private wallet: AnchorWallet;
  /** The owner/staker identity for PDA derivation. In multisig mode this is the vault,
   *  otherwise it defaults to wallet.publicKey. */
  private owner: PublicKey;
  private provider: AnchorProvider;
  private network: Network;
  private stakingProgram: Program<Staking>;
  private coordinatorPoolProgram: Program<CoordinatorPool>;
  private stakingService: StakingService;
  private activeSeason: Season | null = null;

  public static getStatistics(provider?: AnchorProvider): StakingStatistics {
    let stakingProgram: Program<Staking>;
    let coordinatorPoolProgram: Program<CoordinatorPool>;

    if (provider) {
      stakingProgram = new Program(StakingIDL as Staking, provider);
      coordinatorPoolProgram = new Program(CoordinatorPoolIDL as CoordinatorPool, provider);
    } else {
      // When no provider is passed, create programs without provider
      // These programs use the environment's default provider
      stakingProgram = new Program(StakingIDL as Staking) as unknown as Program<Staking>;
      coordinatorPoolProgram = new Program(
        CoordinatorPoolIDL as CoordinatorPool
      ) as unknown as Program<CoordinatorPool>;
    }

    return new StakingStatistics(stakingProgram, coordinatorPoolProgram);
  }

  /**
   * Get staking statistics using the client's programs.
   * Use this method when you need access to methods that require network calls.
   */
  public getStatisticsInstance(): StakingStatistics {
    return new StakingStatistics(this.stakingProgram, this.coordinatorPoolProgram);
  }
  constructor(config: ClientConfig) {
    const { connection, network, wallet, owner } = config;

    this.connection = connection;
    this.wallet = wallet;
    this.owner = owner ?? wallet.publicKey;
    this.network = network || "localnet";

    this.provider = new AnchorProvider(this.connection, this.wallet, {
      skipPreflight: true,
    });

    this.stakingProgram = new Program(StakingIDL as Staking, this.provider);
    this.coordinatorPoolProgram = new Program(CoordinatorPoolIDL as CoordinatorPool, this.provider);
    this.stakingService = StakingServiceWithContext({
      program: this.stakingProgram,
      CRNCH_TOKEN: getNetworkConstants(this.network).CRNCH_TOKEN,
      owner: this.owner !== wallet.publicKey ? this.owner : undefined,
    });
  }

  getDepositCrnchAccount() {
    return this.stakingService.getDepositCrnchAccount();
  }

  getUserCrnchATA() {
    return this.stakingService.getUserCrnchATA();
  }

  /**
   *
   * @param _coordinatorAddress
   * @returns for now unused but later calculation per coordinator might differ
   */
  /* eslint-disable-next-line @typescript-eslint/no-unused-vars */
  public async getApyForCoordinator(_coordinatorAddress: PublicKey): Promise<number> {
    // Get coordinator pool data with events
    if (!this.activeSeason) {
      const seasonsAddress = getSeasonsAddress();
      const seasons = convertBNToBigInt(
        await this.coordinatorPoolProgram.account.seasons.fetch(seasonsAddress)
      );
      const currentEpoch = await getCurrentEpoch(this.connection, this.network);
      this.activeSeason =
        seasons.seasons.find(
          (season) => season.startEpoch <= currentEpoch && season.endEpoch >= currentEpoch
        ) || null;
      if (!this.activeSeason) {
        throw new Error(`No active season found for epoch ${currentEpoch}`);
      }
    }

    const poolDataProxy = await getCoordinatorPoolDataProxy(this.coordinatorPoolProgram);
    return calculateCrunchApy(this.activeSeason.epochEmission, poolDataProxy.getTotalStaked());
  }

  public async getUserStakingAmountPerCoordinator(): Promise<Map<string, bigint>> {
    const stakingPositions = await this.getStakingPositions();

    if (!stakingPositions) {
      log.debug(`No staking positions account found for wallet ${this.owner.toBase58()}`);
      return new Map();
    }

    const positionsMap: Map<string, bigint> = new Map();
    for (const position of stakingPositions.getCoordinatorPositions()) {
      const coordinatorPK = position.targetWithParameters.coordinatorPool!.coordinator.toBase58();
      let currentAmount = 0n;
      if (positionsMap.has(coordinatorPK)) {
        currentAmount = positionsMap.get(coordinatorPK)!;
      }
      positionsMap.set(coordinatorPK, currentAmount + position.amount);
    }
    return positionsMap;
  }

  async getStakingPositionsAddress(): Promise<PublicKey> {
    return await this.stakingService.getDynamicPositionsAccountAddress();
  }

  async getStakingPositions(): Promise<PositionsData | null> {
    const stakePositionAccountAddress = await this.getStakingPositionsAddress();

    const inbuf = await this.stakingProgram.provider.connection.getAccountInfo(
      stakePositionAccountAddress
    );
    if (!inbuf) {
      return null;
    }
    const positionsAccount = deserializeStakeAccountPositions(
      stakePositionAccountAddress,
      inbuf.data,
      this.stakingProgram.idl
    );
    return PositionsData.fromPositionsAccount(positionsAccount);
  }

  async getAmountsGroupedByState(): Promise<Map<PositionState, bigint>> {
    const stakingPositions = await this.getStakingPositions();
    const amountsMap: Map<PositionState, bigint> = new Map();

    if (!stakingPositions) {
      log.debug(`No staking positions account found for wallet ${this.owner.toBase58()}`);
      return amountsMap;
    }

    const currentEpoch = await getCurrentEpoch(this.connection, this.network);

    for (const position of stakingPositions.getPositions()) {
      const state = getPositionState(position, currentEpoch);
      let currentAmount = amountsMap.get(state) || 0n;
      amountsMap.set(state, currentAmount + position.amount);
    }

    return amountsMap;
  }

  async getAvailableAmountToStake(): Promise<bigint> {
    try {
      const depositAccount = await this.stakingService.getDepositCrnchAccount();
      const depositAmount = depositAccount.amount;

      const positions = await this.getStakingPositions();
      if (!positions) {
        return 0n;
      }
      return depositAmount - positions.getTotalStakedAmount();
    } catch (error) {
      if (error instanceof TokenAccountNotFoundError) {
        return 0n;
      }
      log.error(`Error getting available amount to stake: ${error}`);
      throw error;
    }
  }

  async stakeToCoordinatorInstructions(
    coordinatorWallet: PublicKey,
    amount: bigint
  ): Promise<TransactionInstruction[]> {
    const stakePositionsAddress = await this.stakingService.getDynamicPositionsAccountAddress();

    // Derive the coordinator PDA from the wallet address
    const coordinatorPDA = getCoordinatorAddress(coordinatorWallet);

    const instruction = await this.coordinatorPoolProgram.methods
      .delegate(convertBigIntToBN(amount))
      .accounts({
        signer: this.owner,
        coordinator: coordinatorPDA,
        stakePositions: stakePositionsAddress,
      })
      .instruction();

    return [instruction];
  }

  async stakeToCoordinator(coordinatorWallet: PublicKey, amount: bigint): Promise<string> {
    const instructions = await this.stakeToCoordinatorInstructions(coordinatorWallet, amount);
    return sendTransaction(this.connection, this.wallet, instructions);
  }

  async unstakeFromCoordinatorInstructions(
    coordinatorWallet: PublicKey,
    amount: bigint
  ): Promise<TransactionInstruction[]> {
    const stakeAccountPositions = await this.getStakingPositions();
    if (!stakeAccountPositions) {
      return [];
    }
    const currentEpoch = await getCurrentEpoch(this.connection, this.network);

    // Derive the coordinator PDA from the wallet address
    const coordinatorPDA = getCoordinatorAddress(coordinatorWallet);

    const instructionPromises: Promise<TransactionInstruction>[] = [];

    // First, unstake from LOCKING positions
    // Note: Positions are stored with coordinator.owner (wallet), not the PDA
    const lockingPositions = stakeAccountPositions
      .getCoordinatorPositionsWithIndex(coordinatorWallet)!
      .reverse()
      .filter(({ position }) => PositionState.LOCKING === getPositionState(position, currentEpoch));

    const stakePositionsAddress = await this.stakingService.getDynamicPositionsAccountAddress();
    let remainingAmount = processDelegatePositions({
      stakePositionsAddress,
      positions: lockingPositions,
      stateName: "LOCKING",
      amountToUnstake: amount,
      instructionPromises,
      coordinator: coordinatorPDA,
      coordinatorPoolProgram: this.coordinatorPoolProgram,
      signer: this.owner,
    });

    // If amount is still remaining, unstake from ACTIVE positions
    if (remainingAmount > 0n) {
      // Note: Positions are stored with coordinator.owner (wallet), not the PDA
      const activePositions = stakeAccountPositions
        .getCoordinatorPositionsWithIndex(coordinatorWallet)!
        .reverse()
        .filter(
          ({ position }) => PositionState.LOCKED === getPositionState(position, currentEpoch)
        );

      remainingAmount = processDelegatePositions({
        stakePositionsAddress,
        positions: activePositions,
        stateName: "LOCKED",
        amountToUnstake: remainingAmount,
        instructionPromises,
        coordinator: coordinatorPDA,
        coordinatorPoolProgram: this.coordinatorPoolProgram,
        signer: this.owner,
      });
    }

    const instructions = await Promise.all(instructionPromises);
    if (instructions.length === 0) {
      log.info("No eligible positions found for undelegation");
      return [];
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

    return instructions;
  }

  async unstakeFromCoordinator(
    coordinatorWallet: PublicKey,
    amount: bigint
  ): Promise<string | null> {
    const instructions = await this.unstakeFromCoordinatorInstructions(coordinatorWallet, amount);
    if (instructions.length === 0) return null;
    return sendTransaction(this.connection, this.wallet, instructions);
  }

  public async hasGovernanceRecord(config: StakingConfig): Promise<boolean> {
    const tokenOwnerRecordAddress = await getTokenOwnerRecordAddress(
      GOVERNANCE_ADDRESS,
      config.crnchGovernanceRealm,
      config.crnchMint,
      this.owner
    );
    const voterAccountInfo = await this.stakingProgram.provider.connection.getAccountInfo(
      tokenOwnerRecordAddress
    );

    return Boolean(voterAccountInfo);
  }

  public async stakeToGovernanceInstructions(
    amount: bigint,
    options?: {
      createVoterRecordIfMissing: boolean;
    }
  ): Promise<TransactionInstruction[]> {
    options = options || { createVoterRecordIfMissing: true };

    const globalConfig = await getStakingConfig(this.stakingProgram);
    const instructions: TransactionInstruction[] = [];

    if (options.createVoterRecordIfMissing && !(await this.hasGovernanceRecord(globalConfig))) {
      await withCreateTokenOwnerRecord(
        instructions,
        GOVERNANCE_ADDRESS,
        PROGRAM_VERSION_V2,
        globalConfig.crnchGovernanceRealm,
        this.owner,
        globalConfig.crnchMint,
        this.owner
      );
    }

    const stakeAccountPositionsAddress =
      await this.stakingService.getDynamicPositionsAccountAddress();

    instructions.push(
      await this.stakingProgram.methods
        .createPosition(
          {
            voting: {},
          },
          new BN(amount.toString())
        )
        .accounts({
          stakePositions: stakeAccountPositionsAddress,
        })
        .instruction(),

      await this.stakingProgram.methods
        .mergeTargetPositions({ voting: {} })
        .accountsPartial({
          userKey: this.owner,
          stakePositions: stakeAccountPositionsAddress,
        })
        .instruction()
    );

    return instructions;
  }

  public async stakeToGovernance(
    amount: bigint,
    options?: {
      createVoterRecordIfMissing: boolean;
    }
  ): Promise<string> {
    const instructions = await this.stakeToGovernanceInstructions(amount, options);
    return sendTransaction(this.connection, this.wallet, instructions);
  }

  public async unstakeFromGovernanceInstructions(
    amount: bigint
  ): Promise<TransactionInstruction[]> {
    const positionsData = await this.getStakingPositions();
    if (!positionsData) {
      log.info("No staking positions found for governance unstake");
      return [];
    }
    const currentEpoch = await getCurrentEpoch(this.connection, this.network);

    let remainingAmount = amount;
    const instructionPromises: Promise<TransactionInstruction>[] = [];

    const votingPositionsWithIndex = positionsData.getVotingPositionsWithIndex().reverse();

    // Separate positions by state
    const lockingPositions = votingPositionsWithIndex.filter(
      ({ position }) => PositionState.LOCKING === getPositionState(position, currentEpoch)
    );
    const lockedPositions = votingPositionsWithIndex.filter(
      ({ position }) => PositionState.LOCKED === getPositionState(position, currentEpoch)
    );

    const stakePositionsAddress = await this.stakingService.getDynamicPositionsAccountAddress();

    // Process LOCKING positions first
    remainingAmount = processVotingPositions({
      stakePositionsAddress,
      positions: lockingPositions,
      stateName: "LOCKING",
      amountToUnstake: remainingAmount,
      instructionPromises,
      stakingProgram: this.stakingProgram,
      signer: this.owner,
    });

    // If there is still remaining amount, process LOCKED positions
    if (remainingAmount > 0n && lockedPositions.length > 0) {
      remainingAmount = processVotingPositions({
        stakePositionsAddress,
        positions: lockedPositions,
        stateName: "LOCKED",
        amountToUnstake: remainingAmount,
        instructionPromises,
        stakingProgram: this.stakingProgram,
        signer: this.owner,
      });
    }
    const instructions = await Promise.all(instructionPromises);
    if (instructions.length === 0) {
      log.info("No governance positions available to close");
      return [];
    }

    if (remainingAmount > 0n) {
      log.warn(
        `Could not unstake full governance amount. Remaining: ${remainingAmount} CRNCH (insufficient eligible positions)`
      );
    }

    return instructions;
  }

  public async unstakeFromGovernance(amount: bigint): Promise<string> {
    const instructions = await this.unstakeFromGovernanceInstructions(amount);
    if (instructions.length === 0) return "";
    return sendTransaction(this.connection, this.wallet, instructions);
  }

  async depositAmountInstructions(amount: bigint): Promise<TransactionInstruction[]> {
    const userStakingAccountPDA = getStakingAccountAddress(this.owner);
    const stakingAccount = await this.stakingProgram.account.stakingAccount.fetchNullable(
      userStakingAccountPDA
    );

    const crunchMint = getNetworkConstants(this.network).CRNCH_TOKEN;
    const instructions: TransactionInstruction[] = [];
    if (!stakingAccount) {
      await this.stakingService.withCreateStakeAccount(instructions);
      log.debug(`creating a staking account for ${this.owner.toBase58()}`);
    }

    const userDepositCrnchPDA = getDepositAddress(this.owner);
    log.info(
      `getting token account address for ${this.owner.toBase58()} and ${crunchMint.toBase58()}`
    );
    const fromTokenAccount = await getAssociatedTokenAddressSync(
      crunchMint,
      this.owner,
      this.owner !== this.wallet.publicKey // allowOwnerOffCurve for PDA owners (multisig vault)
    );

    log.info(
      `fromTokenAccountAddress ${fromTokenAccount.toBase58()} toTokenAccountAddress ${userDepositCrnchPDA.toBase58()} fetching account`
    );

    // Add token transfer instructions to transaction
    instructions.push(
      createTransferInstruction(fromTokenAccount, userDepositCrnchPDA, this.owner, amount)
    );

    return instructions;
  }

  async depositAmount(amount: bigint): Promise<string> {
    const instructions = await this.depositAmountInstructions(amount);
    return sendTransaction(this.connection, this.wallet, instructions);
  }

  async withdrawAmountInstructions(amount: bigint): Promise<TransactionInstruction[]> {
    //the user's deposit PDA token account is the source account for the withdraw
    const userDepositPDAAddress = getDepositAddress(this.owner);

    const crunchMint = getNetworkConstants(this.network).CRNCH_TOKEN;

    //the user's token account is the destination account for the withdraw
    //this account is owned by the owner
    const toTokenAccountAddress = await getAssociatedTokenAddressSync(
      crunchMint,
      this.owner,
      this.owner !== this.wallet.publicKey
    );

    const stakePositionsAddress = await this.stakingService.getDynamicPositionsAccountAddress();

    const instruction = await this.stakingProgram.methods
      .withdraw(new BN(amount))
      .accounts({
        payer: this.owner,
        userWallet: toTokenAccountAddress,
        userDeposit: userDepositPDAAddress,
        crunchMint: crunchMint,
        stakePositions: stakePositionsAddress,
      })
      .instruction();

    return [instruction];
  }

  async withdrawAmount(amount: bigint): Promise<string> {
    const instructions = await this.withdrawAmountInstructions(amount);
    return sendTransaction(this.connection, this.wallet, instructions);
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
    const stakeAccountPositions = await this.getStakingPositions();
    if (!stakeAccountPositions) {
      throw new Error("No stake account positions found");
    }
    const allCoordinators = await poolData.extractCoordinatorData();
    const coordinators = allCoordinators
      .map((coordinator) => {
        const positionsWithCoordinator = stakeAccountPositions.getCoordinatorPositions(
          coordinator.pubkey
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

    const stakePositionAccountAddress =
      await this.stakingService.getDynamicPositionsAccountAddress();
    const delegationRecords = await Promise.all(
      coordinators.map(({ pubkey }) =>
        this.getDelegationRecord(pubkey, stakePositionAccountAddress)
      )
    );

    let lowestEpoch: bigint | undefined;
    for (const [index, coordinator] of coordinators.entries()) {
      const maximum = bigintMax(coordinator.lowestEpoch, delegationRecords[index]?.lastEpoch);
      lowestEpoch = bigintMin(lowestEpoch, maximum);
    }

    const currentEpoch = await getCurrentEpoch(this.connection, this.network);

    // Filter out delegationRecord that are up to date
    const filteredCoordinators = coordinators.filter((_, index) => {
      return !(delegationRecords[index]?.lastEpoch === currentEpoch);
    });

    payer = payer ?? this.wallet.publicKey;
    // anchor does not calculate the correct pda for other programs
    // therefore we need to manually calculate the pdas
    const advanceDelegationRecordInstructions = await Promise.all(
      filteredCoordinators.map(({ pubkey }) => {
        const stakeAccountAddress = getStakingAccountAddress(this.owner);
        const stakeAccountCustodyAddress = getDepositAddress(this.owner);
        return this.coordinatorPoolProgram.methods
          .claim()
          .accountsPartial({
            payer: payer!,
            stakePositions: stakePositionAccountAddress,
            coordinator: pubkey,
            stakeAccountCustody: stakeAccountCustodyAddress,
            stakeAccount: stakeAccountAddress,
          })
          .instruction();
      })
    );

    let mergePositionsInstructions: TransactionInstruction[] = [];
    const mergeDelegationPositionsFn = (
      this.coordinatorPoolProgram.methods as Record<string, (() => any) | undefined>
    ).mergeDelegationPositions;
    if (typeof mergeDelegationPositionsFn === "function") {
      mergePositionsInstructions = await Promise.all(
        coordinators.map(({ pubkey }) =>
          mergeDelegationPositionsFn
            .call(this.coordinatorPoolProgram.methods)
            .accounts({
              owner: this.owner,
              coordinator: pubkey,
              stakeAccountPositions: stakePositionAccountAddress,
            })
            .instruction()
        )
      );
    }

    return {
      advanceDelegationRecordInstructions,
      mergePositionsInstructions,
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
          : epochToDate(instructions.lowestEpoch + 53n, this.network),
      simulationLogs,
    };
  }

  public async claimRewardsInstructions(): Promise<TransactionInstruction[]> {
    const instructions = await this.getAdvanceDelegationRecordInstructions();

    const instructionsToSend = [
      ...instructions.advanceDelegationRecordInstructions,
      ...instructions.mergePositionsInstructions,
    ];

    if (instructionsToSend.length === 0) {
      log.info("No rewards to claim");
      return [];
    }

    log.info(
      `Claiming rewards from ${instructions.advanceDelegationRecordInstructions.length} coordinator(s) and merging positions for ${instructions.mergePositionsInstructions.length} coordinator(s)`
    );

    return instructionsToSend;
  }

  public async claimRewards(): Promise<string> {
    const instructions = await this.claimRewardsInstructions();
    if (instructions.length === 0) return "";
    return sendTransaction(this.connection, this.wallet, instructions);
  }
}
