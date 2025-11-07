import { AnchorProvider, Program, IdlAccounts, IdlTypes } from "@coral-xyz/anchor";
import { Keypair, PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";

import { Account, getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { Staking, StakingIDL } from "@crunchdao/programs";
import { getConstantValue, log } from "../utils";
import { StakingPositions } from "../types";

import { convertBNToBigInt } from "../utils/bn";
import { getStakingAccountAddress, getStakingPositionsAddress, getDepositAddress } from "../pdas";

log.setLevel("debug");
export type StakingConfig = IdlAccounts<Staking>["stakingConfig"];

export type VoterWeightAction = IdlTypes<Staking>["voterWeightAction"];

const STAKING_CONFIG_SEED = "staking_config_v3";

const POSITION_BUFFER_SIZE = 200;
const POSITION_ACCOUNT_SIZE = 40 + POSITION_BUFFER_SIZE; // 40 bytes header + space for 1 position

export type StakingService = {
  getUserCrnchATA: () => Promise<Account>;
  getUserStakingAccount: () => Promise<PublicKey>;
  getDepositCrnchAccount: () => Promise<Account>;
  getUserStakingPositions: (stakingAccount: PublicKey) => Promise<StakingPositions>;
  createVoterRecord: () => Promise<string>;
  updateVoterWeight: (action: VoterWeightAction, streamflowAccount?: PublicKey) => Promise<string>;
  getUserStakingAmountPerCoordinator: () => Promise<Map<string, bigint>>;
  withCreateStakeAccount: (instructions: TransactionInstruction[]) => Promise<PublicKey>;
  getDynamicPositionsAccountAddressWithSeed: () => Promise<[string, PublicKey]>;
};

type StakingContext = {
  program: Program<Staking>;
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

export async function updateStakingConfigInstruction(
  program: Program<Staking>,
  config: StakingConfig,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await program.methods.updateConfig(config).accounts({ signer }).instruction();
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
  const { program, CRNCH_TOKEN } = context;

  const getUserCrnchATA = async () => {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    const fromTokenAccount = getAssociatedTokenAddressSync(CRNCH_TOKEN, walletPublicKey, false);
    return getAccount(program.provider.connection, fromTokenAccount);
  };

  const getDepositCrnchAccount = async () => {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    const connection = program.provider.connection;
    const userDepositPDAAddress = getDepositAddress(walletPublicKey);
    return await getAccount(connection, userDepositPDAAddress);
  };

  function getUserPublicKey(): PublicKey {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    return walletPublicKey;
  }

  /*async function getDynamicPositionsAccountAddress(): Promise<PublicKey> {
    return (await getDynamicPositionsAccountAddressWithSeed())[1];
  }*/

  async function getDynamicPositionsAccountAddressWithSeed(): Promise<[string, PublicKey]> {
    const userPublicKey = getUserPublicKey();
    // Seed must be max 32 bytes for createAccountWithSeed
    const seed = "staking-positions";
    const stakePositionAccountAddress = await PublicKey.createWithSeed(
      userPublicKey,
      seed,
      program.programId
    );
    log.debug(
      `Generating stake position account address with seed ${seed} and address ${stakePositionAccountAddress.toBase58()}`
    );
    return [seed, stakePositionAccountAddress];
  }

  async function getUserStakingAccount(): Promise<PublicKey> {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;
    return getStakingAccountAddress(walletPublicKey);
  }

  async function withCreateStakeAccount(
    instructions: TransactionInstruction[]
  ): Promise<PublicKey> {
    const [seed, stakePositionAccountAddress] = await getDynamicPositionsAccountAddressWithSeed();

    log.debug(
      `Creating stake position account at address ${stakePositionAccountAddress.toBase58()} with seed ${seed}`
    );

    // Check if the dynamic positions account already exists
    const existingAccount = await program.provider.connection.getAccountInfo(
      stakePositionAccountAddress
    );
    const rentLamports = await program.provider.connection.getMinimumBalanceForRentExemption(
      POSITION_ACCOUNT_SIZE
    );

    log.debug(`Dynamic positions account check:
      Address: ${stakePositionAccountAddress.toBase58()}
      Exists: ${!!existingAccount}
      Size: ${POSITION_ACCOUNT_SIZE} bytes
      Rent: ${rentLamports} lamports
      Program ID (owner): ${program.programId.toBase58()}
      From/Base: ${getUserPublicKey().toBase58()}
      Seed: ${seed}`);

    if (!existingAccount) {
      log.debug(`Dynamic positions account does not exist, creating it`);
      instructions.push(
        SystemProgram.createAccountWithSeed({
          fromPubkey: getUserPublicKey(),
          newAccountPubkey: stakePositionAccountAddress,
          basePubkey: getUserPublicKey(),
          seed: seed,
          lamports: rentLamports,
          space: POSITION_ACCOUNT_SIZE,
          programId: program.programId,
        })
      );
    } else {
      log.debug(`Dynamic positions account already exists:
        Owner: ${existingAccount.owner.toBase58()}
        Size: ${existingAccount.data.length} bytes
        Lamports: ${existingAccount.lamports}`);
    }

    instructions.push(
      await program.methods
        .createStakeAccount()
        .accounts({
          payer: getUserPublicKey(),
          crunchMint: CRNCH_TOKEN,
          stakeAccountPositions: stakePositionAccountAddress,
        })
        .instruction()
    );

    return stakePositionAccountAddress;
  }

  function requireWallet() {
    const wallet = (program.provider as AnchorProvider).wallet;
    if (!wallet.publicKey) {
      throw new Error("Wallet not connected");
    }
    return wallet;
  }

  async function getUserStakingPositions(stakingAccount: PublicKey): Promise<StakingPositions> {
    const stakingPositionsPDAAddress = getStakingPositionsAddress(stakingAccount);
    return convertBNToBigInt(
      await program.account.stakingPositions.fetch(stakingPositionsPDAAddress)
    );
  }

  async function createVoterRecord() {
    const wallet = requireWallet();
    const signer = wallet.publicKey!;
    const stakingAccount = await getUserStakingAccount();
    const voterRecordSeed = getConstantValue(program, "voterRecordSeed");
    const [voterRecord] = PublicKey.findProgramAddressSync(
      [Buffer.from(voterRecordSeed), stakingAccount.toBuffer()],
      program.programId
    );
    const config = await getStakingConfigPDA(program);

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

    const [seed, stakePositionAccountAddress] = await getDynamicPositionsAccountAddressWithSeed();
    const accounts: {
      stakingPositions: PublicKey;
      streamflowMetadata: PublicKey | null;
      streamflowAccount: PublicKey | null;
    } = {
      streamflowMetadata: streamflowMetadataAccountInfo ? streamflowMetadataPDA : null,
      streamflowAccount: streamflowAccount ?? null,
      stakingPositions: stakePositionAccountAddress,
    };

    return await program.methods.updateVoterWeight(action).accounts(accounts).rpc();
  }

  async function getUserStakingAmountPerCoordinator(): Promise<Map<string, bigint>> {
    const wallet = requireWallet();
    const walletPublicKey = wallet.publicKey!;

    const userStakingAccountPDA = getStakingAccountAddress(walletPublicKey);

    const userStakingPositionsAccountPDA = getStakingPositionsAddress(userStakingAccountPDA);

    const stakingPositions = convertBNToBigInt(
      await program.account.stakingPositions.fetchNullable(userStakingPositionsAccountPDA)
    );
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

  return {
    getUserCrnchATA,
    getDepositCrnchAccount,
    getUserStakingAccount,
    getUserStakingPositions,
    createVoterRecord,
    updateVoterWeight,
    getUserStakingAmountPerCoordinator,
    withCreateStakeAccount,
    getDynamicPositionsAccountAddressWithSeed,
  };
};

export const getStakingProgram = (provider: AnchorProvider) => {
  return new Program(StakingIDL as Staking, provider);
};
