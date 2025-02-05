import { AnchorProvider, Program, IdlAccounts } from "@coral-xyz/anchor";
import * as anchor from "@coral-xyz/anchor"; // anchor.BN is the correct type, importing BN in statement above will cause type errors

import {
  ComputeBudgetProgram,
  Keypair,
  PublicKey,
  Transaction,
} from "@solana/web3.js";
import {
  Account,
  createTransferInstruction,
  getAccount,
  getAssociatedTokenAddressSync,
  TokenAccountNotFoundError,
} from "@solana/spl-token";

import log from "../utils/logging";

import { Staking } from "../../target/types/staking";
type StakingConfig = IdlAccounts<Staking>["stakingConfig"];
type StakingPool = IdlAccounts<Staking>["stakingPool"];
type StakingPositions = IdlAccounts<Staking>["stakingPositions"];

export type StakingService = {
  getUserCrunchAccount: () => Promise<Account>;
  getDepositCrunchAccount: () => Promise<Account>;
  stakeAmount: (amount: number) => Promise<string>;
  withdrawAmount: (amount: number) => Promise<string>;
  getUserStakingAccount: () => Promise<PublicKey>;
  getCoordinatorStakingPool: (
    coordinatorPublicKey: PublicKey
  ) => Promise<StakingPool>;
  addStakeToPool: (
    coordinator: PublicKey,
    amount_crnch: number
  ) => Promise<string>;
  removeStakeFromPool: (
    coordinator: PublicKey,
    amount_shares: number
  ) => Promise<string>;
  getUserStakingPositions: () => Promise<StakingPositions>;
};

type StakingContext = {
  program: Program<Staking>;
  CRNCH_TOKEN: PublicKey;
};

const SEED_STAKING_CONFIG = "staking_config";
const SEED_DEPOSIT = "deposit";
const STAKING_ACCOUNT_SEED = "staking_account";
const STAKING_POOL_SEED = "staking_pool";
const STAKING_POSITIONS_SEED = "staking_positions";
// declare WalletTokenAccountDoesNotExistError
export class WalletTokenAccountDoesNotExistError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WalletTokenAccountDoesNotExistError";
  }
}

//creating the staking config is a one time setup,
//it is outside of the StakingServiceWithContext because it needs
//different keypairs than the users wallet keypair
export async function createStakingConfig(
  program: Program<Staking>,
  signer: Keypair,
  config: StakingConfig
): Promise<string> {
  return await program.methods
    .initConfig(config)
    .accounts({ signer: signer.publicKey })
    .signers([signer])
    .rpc();
}

export async function updateStakingConfig(
  program: Program<Staking>,
  signer: Keypair,
  config: StakingConfig
): Promise<string> {
  return await program.methods
    .updateConfig(config)
    .accounts({ signer: signer.publicKey })
    .rpc();
}

export async function createStakingPool(
  program: Program<Staking>,
  signer: Keypair,
  stakingAccount: PublicKey
): Promise<string> {
  return await program.methods
    .createStakingPool(signer.publicKey)
    .accounts({
      stakingAccount: stakingAccount,
      signer: signer.publicKey,
    })
    .signers([signer])
    .rpc();
}

export async function getStakingConfig(
  program: Program<Staking>
): Promise<StakingConfig> {
  const [configAccount] = PublicKey.findProgramAddressSync(
    [Buffer.from(SEED_STAKING_CONFIG)],
    program.programId
  );

  return await program.account.stakingConfig.fetch(configAccount);
}

export const StakingServiceWithContext = function (
  context: StakingContext
): StakingService {
  const { program, CRNCH_TOKEN } = context;

  const getUserCrunchAccount = async () => {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    const fromTokenAccount = await getAssociatedTokenAddressSync(
      CRNCH_TOKEN,
      walletPublicKey,
      false
    );
    return getAccount(program.provider.connection, fromTokenAccount);
  };

  const getDepositCrunchAccount = async () => {
    const wallet = requireWallet();

    const walletPublicKey = wallet.publicKey!;
    const connection = program.provider.connection;
    const [userDepositPDAAddress] = getPDAForSeed(
      SEED_DEPOSIT,
      walletPublicKey
    );
    return await await getAccount(connection, userDepositPDAAddress);
  };

  async function getUserStakingAccount(): Promise<PublicKey> {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    const [userDepositPDAAddress] = getPDAForSeed(
      STAKING_ACCOUNT_SEED,
      walletPublicKey
    );
    return userDepositPDAAddress;
  }

  async function stakeAmount(amount: number): Promise<string> {
    const wallet = requireWallet();

    const walletPublicKey = wallet.publicKey!;

    const connection = program.provider.connection;

    const [userDepositPDAAddress] = getPDAForSeed(
      SEED_DEPOSIT,
      walletPublicKey
    );

    try {
      const toAccount = await getAccount(connection, userDepositPDAAddress);
      log.info(`User deposit account found ${toAccount.address.toBase58()}`);
    } catch (e) {
      if (e instanceof TokenAccountNotFoundError) {
        const message = `TokenAccount not found for ${userDepositPDAAddress.toBase58()}, creating deposit account with ${walletPublicKey.toBase58()}`;
        //log.error(message);

        const tx = await program.methods
          .createStakeAccount()
          .accounts({
            payer: walletPublicKey,
            crunchMint: CRNCH_TOKEN,
          })
          .rpc();
        log.debug("created deposit account", tx);
      } else {
        throw e;
      }
    }

    log.debug(
      `getting token account adddress for ${walletPublicKey.toBase58()}`
    );
    const fromTokenAccount = await getAssociatedTokenAddressSync(
      CRNCH_TOKEN,
      walletPublicKey,
      false
    );
    log.debug(
      `fromTokenAccountAddress ${fromTokenAccount.toBase58()} toTokenAccountAddress ${userDepositPDAAddress.toBase58()} fetching account`
    );

    // Add token transfer instructions to transaction
    const transaction = new Transaction().add(
      createTransferInstruction(
        fromTokenAccount,
        userDepositPDAAddress,
        walletPublicKey,
        amount
      )
    );
    // Sign transaction, broadcast, and confirm
    const blockhash = await connection.getLatestBlockhash();
    transaction.recentBlockhash = blockhash.blockhash;
    transaction.feePayer = walletPublicKey;

    const signed = await wallet.signTransaction(transaction);
    const signature = await connection.sendRawTransaction(signed.serialize());
    log.debug("Transaction sent: ", signature);
    return signature;
  }

  async function withdrawAmount(amount: number): Promise<string> {
    const wallet = requireWallet();

    const walletPublicKey = wallet.publicKey!;

    //the user's deposit PDA token account is the source account for the withdraw
    const [userDepositPDAAddress] = getPDAForSeed(
      SEED_DEPOSIT,
      walletPublicKey
    );

    //the user's token account is the destination account for the withdraw
    //this account is owned by the user's wallet
    const toTokenAccountAddress = await getAssociatedTokenAddressSync(
      CRNCH_TOKEN,
      walletPublicKey,
      false
    );

    return await program.methods
      .withdraw(new anchor.BN(amount))
      .accounts({
        userWallet: toTokenAccountAddress,
        userDeposit: userDepositPDAAddress,
        crunchMint: CRNCH_TOKEN,
      })
      .rpc();
  }

  function requireWallet() {
    const wallet = (program.provider as AnchorProvider).wallet;
    if (!wallet.publicKey) {
      throw new Error("Wallet not connected");
    }
    return wallet;
  }

  const getPDAForSeed = (seed: string, wallet: PublicKey) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from(seed), wallet.toBuffer()],
      program.programId
    );

  async function getCoordinatorStakingPool(
    coordinatorPublicKey: PublicKey
  ): Promise<StakingPool> {
    const [userDepositPDAAddress] = getPDAForSeed(
      STAKING_POOL_SEED,
      coordinatorPublicKey
    );
    return await program.account.stakingPool.fetch(userDepositPDAAddress);
  }

  async function addStakeToPool(
    coordinator: PublicKey,
    amount_crnch: number
  ): Promise<string> {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    const stakingAccount = await getUserStakingAccount();
    const additionalComputeBudgetInstruction =
      ComputeBudgetProgram.setComputeUnitLimit({
        units: 1_400_000,
      });
    return await program.methods
      .stake(coordinator, new anchor.BN(amount_crnch))
      .accounts({
        stakingAccount: stakingAccount,
        signer: walletPublicKey,
      })
      .preInstructions([additionalComputeBudgetInstruction])
      .rpc();
  }

  async function removeStakeFromPool(
    coordinator: PublicKey,
    amount_shares: number
  ): Promise<string> {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    const stakingAccount = await getUserStakingAccount();
    return await program.methods
      .unstake(coordinator, new anchor.BN(amount_shares))
      .accounts({
        stakingAccount: stakingAccount,
        signer: walletPublicKey,
      })
      .rpc();
  }

  async function getUserStakingPositions(): Promise<StakingPositions> {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    const [stakingPositionsPDAAddress] = getPDAForSeed(
      STAKING_POSITIONS_SEED,
      walletPublicKey
    );
    return await program.account.stakingPositions.fetch(
      stakingPositionsPDAAddress
    );
  }

  return {
    getUserCrunchAccount,
    getDepositCrunchAccount,
    stakeAmount,
    withdrawAmount,
    getUserStakingAccount,
    getCoordinatorStakingPool,
    addStakeToPool,
    getUserStakingPositions,
    removeStakeFromPool,
  };
};
