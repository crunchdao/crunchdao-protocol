import { AnchorProvider, Program, IdlAccounts, IdlTypes, BN } from "@coral-xyz/anchor";
import { Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";

import {
  Account,
  createTransferInstruction,
  getAccount,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { CoordinatorPool, Staking, StakingIDL } from "@crunchdao/programs";
import { getConstantValue, log } from "../utils";
import { PositionState, StakingPositions } from "../types";
import { getCurrentEpoch } from "../utils/clock";
import { getPositionState } from "../utils/position";
import { convertBigIntToBN, convertBNToBigInt } from "../utils/bn";
import { sendTransaction } from "../utils/transaction";

export type StakingConfig = IdlAccounts<Staking>["stakingConfig"];

export type VoterWeightAction = IdlTypes<Staking>["voterWeightAction"];

const STAKING_CONFIG_SEED = "staking_config_v3";
const DEPOSIT_SEED = "deposit";
const STAKING_ACCOUNT_SEED = "staking_account";
const STAKING_POSITIONS_SEED = "staking_positions";

//const POSITION_ACCOUNT_SIZE = 40; TODO we need to define the size of the stake account when creating it later

export type StakingService = {
  getUserCrnchATA: () => Promise<Account>;
  getUserStakingAccount: () => Promise<PublicKey>;
  getDepositCrnchAccount: () => Promise<Account>;
  depositAmount: (amount: number) => Promise<string>;
  withdrawAmount: (amount: number) => Promise<string>;
  getUserStakingPositions: (stakingAccount: PublicKey) => Promise<StakingPositions>;
  createVoterRecord: () => Promise<string>;
  updateVoterWeight: (action: VoterWeightAction, streamflowAccount?: PublicKey) => Promise<string>;
  getUserStakingAmountPerCoordinator: () => Promise<Map<string, bigint>>;
  getAvailableAmountToStake: () => Promise<bigint>;
  unstakeFromCoordinator: (
    coordinator: PublicKey,
    positionState: PositionState.LOCKED | PositionState.LOCKING,
    amount: bigint,
  ) => Promise<string>;
};

type StakingContext = {
  program: Program<Staking>;
  coordinatorPoolProgram: Program<CoordinatorPool>;
  CRNCH_TOKEN: PublicKey;
};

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
  return await program.methods.updateConfig(config).accounts({ signer: signer.publicKey }).rpc();
}

export async function markStakingAccountAsCoordinator(
  program: Program<Staking>,
  stakingAccount: PublicKey
): Promise<string> {
  return await program.methods
    .markStakingAccountAsCoordinator()
    .accounts({
      stakingAccount: stakingAccount,
    })
    .rpc();
}

export async function createStreamflowMetadata(
  program: Program<Staking>,
  owner_wallet: PublicKey,
  streamflowContract: PublicKey
): Promise<string> {
  const stakingAccountSeed = getConstantValue(program, "stakingAccountSeed");
  const [stakingAccountPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from(stakingAccountSeed), owner_wallet.toBuffer()],
    program.programId
  );

  const [streamflowMetadataPDA] = PublicKey.findProgramAddressSync(
    [
      Buffer.from(getConstantValue(program, "streamflowMetadataSeed")),
      stakingAccountPDA.toBuffer(),
    ],
    program.programId
  );

  log.debug(
    `Creating streamflow metadata account for wallet ${owner_wallet.toBase58()} and contract ${streamflowContract.toBase58()} from stakingAccount ${stakingAccountPDA.toBase58()} at address ${streamflowMetadataPDA.toBase58()}`
  );

  return await program.methods.createStreamflowMetadata(owner_wallet, streamflowContract).rpc();
}

export async function getStakingConfig(program: Program<Staking>): Promise<StakingConfig> {
  const [configAccount] = PublicKey.findProgramAddressSync(
    [Buffer.from(STAKING_CONFIG_SEED)],
    program.programId
  );

  return await program.account.stakingConfig.fetch(configAccount);
}

export async function getStakingConfigPDA(program: Program<Staking>): Promise<PublicKey> {
  const [configAccount] = PublicKey.findProgramAddressSync(
    [Buffer.from(STAKING_CONFIG_SEED)],
    program.programId
  );

  return configAccount;
}


export async function createStakingGovernancePool(program: Program<Staking>): Promise<string> {
  return await program.methods.createStakingGovernancePool().rpc();
}


export const StakingServiceWithContext = function (context: StakingContext): StakingService {
  const { program, coordinatorPoolProgram, CRNCH_TOKEN } = context;

  const getUserCrnchATA = async () => {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    const fromTokenAccount = await getAssociatedTokenAddressSync(
      CRNCH_TOKEN,
      walletPublicKey,
      false
    );
    return getAccount(program.provider.connection, fromTokenAccount);
  };

  const getDepositCrnchAccount = async () => {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    const connection = program.provider.connection;
    const [userDepositPDAAddress] = getPDAForSeed(DEPOSIT_SEED, walletPublicKey);
    return await getAccount(connection, userDepositPDAAddress);
  };

  /*function getUserPublicKey(): PublicKey {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    return walletPublicKey;
  }*/

  async function getUserStakingAccount(): Promise<PublicKey> {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    const [userStakingAccountPDA] = getPDAForSeed(STAKING_ACCOUNT_SEED, walletPublicKey);
    return userStakingAccountPDA;
  }

  //in pyth this is permissionless, so anyone can create a stake account for anyone else
  //we can do the same here, but for now we will assume that the signer will be the owner
  //also the seed of the stake_account is different. 
  //in pyth the position data account is seen as the parent
  //other stake_account accounts are derived from the position data account 
  /*async function withCreateStakeAccount(instructions: TransactionInstruction[]): Promise<PublicKey> {
    const nonce = crypto.randomBytes(16).toString("hex");
    const stakePositionAccountAddress = await PublicKey.createWithSeed(
      getUserPublicKey(),
      nonce,
      program.programId
    );
    
    instructions.push(
      SystemProgram.createAccountWithSeed({
        fromPubkey: getUserPublicKey(),
        newAccountPubkey: stakePositionAccountAddress,
        basePubkey: getUserPublicKey(),
        seed: nonce,
        lamports:
          await program.provider.connection.getMinimumBalanceForRentExemption(
            POSITION_ACCOUNT_SIZE
          ),
        space: POSITION_ACCOUNT_SIZE,
        programId: program.programId,
      })
    );

    instructions.push(
      await program.methods
        .createStakeAccount()
        .accounts({
          stakeAccountPositions: stakeAccountAddress,
        })
        .instruction()
    );
  }*/
  
  async function depositAmount(amount: number): Promise<string> {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    const connection = program.provider.connection;
    
    const stakingAccountAddress = await getUserStakingAccount();
    const stakingAccount = await program.account.stakingAccount.fetchNullable(stakingAccountAddress);

    const instructions: TransactionInstruction[] = [];
    if (!stakingAccount) {
      instructions.push(
          await program.methods
            .createStakeAccount()
            .accounts({
              payer: walletPublicKey,
              crunchMint: CRNCH_TOKEN,
            })
            .instruction());
      log.debug(`creating a staking account for ${walletPublicKey}`);
    }

    const [userDepositCrnchPDA] = getPDAForSeed(DEPOSIT_SEED, walletPublicKey);

    log.debug(`getting token account adddress for ${walletPublicKey.toBase58()}`);
    const fromTokenAccount = await getAssociatedTokenAddressSync(
      CRNCH_TOKEN,
      walletPublicKey,
      false
    );

    log.debug(
      `fromTokenAccountAddress ${fromTokenAccount.toBase58()} toTokenAccountAddress ${userDepositCrnchPDA.toBase58()} fetching account`
    );

    // Add token transfer instructions to transaction
    instructions.push(
      createTransferInstruction(fromTokenAccount, userDepositCrnchPDA, walletPublicKey, amount)
    );
    
    log.debug(`added transfer instruction to transaction`);
    const transaction = new Transaction().add(...instructions);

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
    const [userDepositPDAAddress] = getPDAForSeed(DEPOSIT_SEED, walletPublicKey);

    //the user's token account is the destination account for the withdraw
    //this account is owned by the user's wallet
    const toTokenAccountAddress = await getAssociatedTokenAddressSync(
      CRNCH_TOKEN,
      walletPublicKey,
      false
    );

    return await program.methods
      .withdraw(new BN(amount))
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
    PublicKey.findProgramAddressSync([Buffer.from(seed), wallet.toBuffer()], program.programId);

  async function getUserStakingPositions(stakingAccount: PublicKey): Promise<StakingPositions> {
    const [stakingPositionsPDAAddress] = getPDAForSeed(STAKING_POSITIONS_SEED, stakingAccount);
    return convertBNToBigInt(await program.account.stakingPositions.fetch(stakingPositionsPDAAddress));
  }

  async function createVoterRecord() {
    return await program.methods.createVoterRecord().rpc();
  }

  async function updateVoterWeight(
    action: VoterWeightAction,
    streamflowAccount?: PublicKey
  ): Promise<string> {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;

    const userStakingAccountAddress = await getUserStakingAccount();
    const streamflowMetadataSeed = getConstantValue(program, "streamflowMetadataSeed");

    const [streamflowMetadataPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from(streamflowMetadataSeed), userStakingAccountAddress.toBuffer()],
      program.programId
    );

    const streamflowMetadataAccountInfo = await program.provider.connection.getAccountInfo(
      streamflowMetadataPDA
    );

    if (!streamflowMetadataAccountInfo) {
      log.debug(`No streamflow metadata account found for wallet ${walletPublicKey.toBase58()}`);
    }
    const accounts: { streamflowMetadata: PublicKey | null; streamflowAccount: PublicKey | null } =
      {
        streamflowMetadata: streamflowMetadataAccountInfo ? streamflowMetadataPDA : null,
        streamflowAccount: streamflowAccount ?? null,
      };

    return await program.methods.updateVoterWeight(action).accounts(accounts).rpc();
  }

  async function getUserStakingAmountPerCoordinator(): Promise<Map<string, bigint>> {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    
    const [userStakingAccountPDA] = getPDAForSeed(STAKING_ACCOUNT_SEED, walletPublicKey);
    
    const [userStakingPositionsAccountPDA] = getPDAForSeed(
      STAKING_POSITIONS_SEED,
      userStakingAccountPDA
    );

    const stakingPositions = convertBNToBigInt(await program.account.stakingPositions.fetchNullable(userStakingPositionsAccountPDA));
    if (!stakingPositions) {
      log.info(`No staking positions account found for wallet ${walletPublicKey.toBase58()}`);
      return new Map();
    }

    const positionsMap: Map<string, bigint> = new Map();
    for (const position of stakingPositions.positions) {
      if (position.targetWithParameters.coordinatorPool == undefined) {
        continue;
      }
      const coordinatorPK = position.targetWithParameters.coordinatorPool.coordinator.toBase58();
      let currentAmount = 0n;
      if (positionsMap.has(coordinatorPK)) {
        currentAmount = positionsMap.get(coordinatorPK)!;
      }
      positionsMap.set(coordinatorPK, currentAmount + position.crnchStaked);
    }
    return positionsMap;
  }

  async function getAvailableAmountToStake(): Promise<bigint> {
    try {
      const depositAccount = await getDepositCrnchAccount();
      const depositAmount = depositAccount.amount;

      const stakedAmounts = await getUserPositionsAccount();

      let totalStaked = stakedAmounts.positions.reduce((a, b) => a + b.crnchStaked, 0n);

      return depositAmount - totalStaked;
    } catch (error) {
      log.error(`Error getting available amount to stake: ${error}`);
      return 0n;
    }
  }

  async function getUserPositionsAccount(): Promise<StakingPositions> {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    const [userStakingAccountPDA] = getPDAForSeed(STAKING_ACCOUNT_SEED, walletPublicKey);

    const [userStakingPositionsAccountPDA] = getPDAForSeed(
      STAKING_POSITIONS_SEED,
      userStakingAccountPDA
    );

    return convertBNToBigInt(await program.account.stakingPositions.fetch(userStakingPositionsAccountPDA));
  }

  async function unstakeFromCoordinator(
    coordinator: PublicKey,
    positionState: PositionState.LOCKED | PositionState.LOCKING,
    amount: bigint,
  ) {
    const stakeAccountPositions = (await getUserPositionsAccount());
    const connection = program.provider.connection;
    const currentEpoch = await getCurrentEpoch(connection);

    let remainingAmount = amount;
    const instructionPromises: Promise<TransactionInstruction>[] = [];

    const eligiblePositions = stakeAccountPositions.positions
      .map((p, i) => ({ position: p, index: i }))
      .reverse()
      .filter(
        ({ position }) =>
          position.targetWithParameters.coordinatorPool?.coordinator !==
            undefined &&
          position.targetWithParameters.coordinatorPool.coordinator.equals(
            coordinator,
          ) &&
          positionState === getPositionState(position, currentEpoch),
      );

    for (const { position, index } of eligiblePositions) {
      if (position.crnchStaked < remainingAmount) {
        instructionPromises.push(
          coordinatorPoolProgram.methods
            .undelegate(index, convertBigIntToBN(position.crnchStaked))
            .accounts({
              coordinator,
            })
            .instruction(),
        );
        remainingAmount -= position.crnchStaked;
      } else {
        instructionPromises.push(
          coordinatorPoolProgram.methods
            .undelegate(index, convertBigIntToBN(remainingAmount))
            .accounts({
              coordinator
            })
            .instruction(),
        );
        break;
      }
    }

    const instructions = await Promise.all(instructionPromises);
    return sendTransaction(connection, (program.provider as AnchorProvider).wallet, instructions);
  }

  return {
    getUserCrnchATA,
    getDepositCrnchAccount,
    depositAmount,
    withdrawAmount,
    getUserStakingAccount,
    getUserStakingPositions,
    createVoterRecord,
    updateVoterWeight,
    unstakeFromCoordinator,
    getUserStakingAmountPerCoordinator,
    getAvailableAmountToStake,
    claimAllCoordinatorPoolRewards,
  };
};

export const getStakingProgram = (provider: AnchorProvider) => {
  return new Program(StakingIDL as Staking, provider);
};
