import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import type { AnchorWallet } from "@solana/wallet-adapter-react";

import { Connection, PublicKey, TransactionInstruction } from "@solana/web3.js";
import {
  createTransferInstruction,
  getAssociatedTokenAddressSync,
  TokenAccountNotFoundError,
} from "@solana/spl-token";

import { Staking, CoordinatorPool, StakingIDL, CoordinatorPoolIDL } from "@crunchdao/programs";
import { getCurrentEpoch } from "./utils/clock";
import { getPositionState } from "./utils/position";
import { convertBigIntToBN, convertBNToBigInt } from "./utils/bn";
import { sendTransaction } from "./utils/transaction";
import { PositionState, StakingPositions } from "./types";
import { StakingService, StakingServiceWithContext } from "./services/staking";
import { getNetworkConstants } from "./config";
import { log } from "./utils";

export type StakingClientConfig = {
  connection: Connection;
  network?: "mainnet" | "devnet" | "localnet";
  wallet: AnchorWallet;
};

export class StakingClient {
  connection: Connection;
  wallet: AnchorWallet;
  provider: AnchorProvider;
  network: "mainnet" | "devnet" | "localnet";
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

  async getUserPositionsAccount(): Promise<StakingPositions> {
    const userStakingAccountPDA = this.stakingService.getPDAForStakingAccount(
      this.wallet.publicKey
    );

    const userStakingPositionsAccountPDA =
      this.stakingService.getPDAForStakingPositions(userStakingAccountPDA);

    return convertBNToBigInt(
      await this.stakingProgram.account.stakingPositions.fetch(userStakingPositionsAccountPDA)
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

  async unstakeFromCoordinator(
    coordinator: PublicKey,
    positionState: PositionState.LOCKED | PositionState.LOCKING,
    amount: bigint
  ) {
    const stakeAccountPositions = await this.getUserPositionsAccount();
    const connection = this.connection;
    const currentEpoch = await getCurrentEpoch(connection);

    let remainingAmount = amount;
    const instructionPromises: Promise<TransactionInstruction>[] = [];

    const eligiblePositions = stakeAccountPositions.positions
      .map((p, i) => ({ position: p, index: i }))
      .reverse()
      .filter(
        ({ position }) =>
          position.targetWithParameters.coordinatorPool?.coordinator !== undefined &&
          position.targetWithParameters.coordinatorPool.coordinator.equals(coordinator) &&
          positionState === getPositionState(position, currentEpoch)
      );

    for (const { position, index } of eligiblePositions) {
      if (position.crnchStaked < remainingAmount) {
        instructionPromises.push(
          this.coordinatorPoolProgram.methods
            .undelegate(index, convertBigIntToBN(position.crnchStaked))
            .accounts({
              coordinator,
            })
            .instruction()
        );
        remainingAmount -= position.crnchStaked;
      } else {
        instructionPromises.push(
          this.coordinatorPoolProgram.methods
            .undelegate(index, convertBigIntToBN(remainingAmount))
            .accounts({
              coordinator,
            })
            .instruction()
        );
        break;
      }
    }

    const instructions = await Promise.all(instructionPromises);
    return sendTransaction(connection, this.wallet, instructions);
  }

  async depositAmount(amount: number): Promise<string> {
    const userStakingAccountPDA = this.stakingService.getPDAForStakingAccount(
      this.wallet.publicKey
    );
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

    const userDepositCrnchPDA = this.stakingService.getPDAForDeposit(this.wallet.publicKey);
    log.debug(`getting token account adddress for ${this.wallet.publicKey.toBase58()}`);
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
    const userDepositPDAAddress = this.stakingService.getPDAForDeposit(this.wallet.publicKey);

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
}
