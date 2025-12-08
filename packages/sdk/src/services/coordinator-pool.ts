import { Program, BN, AnchorProvider } from "@coral-xyz/anchor";
import { CoordinatorPool, CoordinatorPoolIDL } from "@crunchdao/programs";
import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
} from "@solana/spl-token";
import { log } from "../utils";
import { CoordinatorPoolDataProxy } from "./coordinator-pool/coordinator-pool-proxy";
import { CoordinatorPoolData } from "../types";

export {
  getCoordinatorPoolConfigPDA,
  getCoordinatorPoolConfig,
} from "./coordinator-pool/coordinator-pool-proxy";
export { COORDINATOR_POOL_CONFIG } from "./coordinator-pool/constants";
export { SEASONS_SEED } from "./coordinator-pool/constants";
// Must match CoordinatorPoolData::LEN in Rust (1 MB)
// Actual size needed: ~834,536 bytes
const COORDINATOR_POOL_DATA_SPACE = 1 * 1024 * 1024 + 8; // 1 MB + discriminator

/**
 * Get the reward custody token account address for the coordinator pool
 */
export async function getRewardCustodyAddress(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<PublicKey> {
  const { getCoordinatorPoolConfigPDA, getCoordinatorPoolConfig } = await import(
    "./coordinator-pool/coordinator-pool-proxy"
  );

  const configPDA = await getCoordinatorPoolConfigPDA(coordinatorPoolProgram);
  const config = await getCoordinatorPoolConfig(coordinatorPoolProgram);

  return getAssociatedTokenAddressSync(
    config.crnchMint,
    configPDA,
    true // allowOwnerOffCurve - PDA can be owner
  );
}

/**
 * Get the slash custody token account address for the coordinator pool
 * Uses the same derivation as reward custody (ATA owned by config PDA)
 */
export async function getSlashCustodyAddress(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  crunchMint: PublicKey
): Promise<PublicKey> {
  const { getCoordinatorPoolConfigPDA } = await import("./coordinator-pool/coordinator-pool-proxy");

  const configPDA = await getCoordinatorPoolConfigPDA(coordinatorPoolProgram);

  return getAssociatedTokenAddressSync(
    crunchMint,
    configPDA,
    true // allowOwnerOffCurve - PDA can be owner
  );
}

/**
 * Create the coordinator pool reward custody token account
 * Returns the signature of the transaction, or null if account already exists
 */
export async function createRewardCustodyAccount(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<string | null> {
  const provider = coordinatorPoolProgram.provider as AnchorProvider;
  const { getCoordinatorPoolConfigPDA, getCoordinatorPoolConfig } = await import(
    "./coordinator-pool/coordinator-pool-proxy"
  );

  // Get the coordinator pool config
  const configPDA = await getCoordinatorPoolConfigPDA(coordinatorPoolProgram);
  const config = await getCoordinatorPoolConfig(coordinatorPoolProgram);

  // Derive the ATA for the coordinator pool config
  const rewardCustodyATA = getAssociatedTokenAddressSync(
    config.crnchMint,
    configPDA,
    true // allowOwnerOffCurve - PDA can be owner
  );

  log.debug(`Coordinator Pool Config: ${configPDA.toBase58()}`);
  log.debug(`CRNCH Mint: ${config.crnchMint.toBase58()}`);
  log.debug(`Reward Custody ATA: ${rewardCustodyATA.toBase58()}`);

  // Check if account already exists
  const accountInfo = await provider.connection.getAccountInfo(rewardCustodyATA);

  if (accountInfo) {
    log.debug("Reward custody account already exists");
    return null;
  }

  // Create the associated token account
  const createATAIx = createAssociatedTokenAccountInstruction(
    provider.wallet.publicKey, // payer
    rewardCustodyATA, // ata
    configPDA, // owner (the config PDA)
    config.crnchMint // mint
  );

  const transaction = new Transaction().add(createATAIx);
  const signature = await provider.sendAndConfirm(transaction);

  log.debug(`Reward custody created: ${signature}`);
  log.debug(`ATA Address: ${rewardCustodyATA.toBase58()}`);

  return signature;
}

/**
 * Create and set the slash custody token account for the coordinator pool
 * This creates the ATA and calls the update_slash_custody instruction to register it
 * Returns the signature of the transaction, or null if account already exists and is set
 */
export async function createAndSetSlashCustodyAccount(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<string | null> {
  const provider = coordinatorPoolProgram.provider as AnchorProvider;
  const { getCoordinatorPoolConfigPDA, getCoordinatorPoolConfig } = await import(
    "./coordinator-pool/coordinator-pool-proxy"
  );

  // Get the coordinator pool config
  const configPDA = await getCoordinatorPoolConfigPDA(coordinatorPoolProgram);
  const config = await getCoordinatorPoolConfig(coordinatorPoolProgram);

  // Derive the ATA for the coordinator pool config
  const slashCustodyATA = getAssociatedTokenAddressSync(
    config.crnchMint,
    configPDA,
    true // allowOwnerOffCurve - PDA can be owner
  );

  log.debug(`Coordinator Pool Config: ${configPDA.toBase58()}`);
  log.debug(`CRNCH Mint: ${config.crnchMint.toBase58()}`);
  log.debug(`Slash Custody ATA: ${slashCustodyATA.toBase58()}`);

  // Check if account already exists and is already set in config
  const accountInfo = await provider.connection.getAccountInfo(slashCustodyATA);
  const isAlreadySet = config.slashCustody.equals(slashCustodyATA);

  if (accountInfo && isAlreadySet) {
    log.debug("Slash custody account already exists and is set in config");
    return null;
  }

  const instructions: TransactionInstruction[] = [];

  // Create the ATA if it doesn't exist
  if (!accountInfo) {
    log.debug("Creating slash custody ATA");
    const createATAIx = createAssociatedTokenAccountInstruction(
      provider.wallet.publicKey, // payer
      slashCustodyATA, // ata
      configPDA, // owner (the config PDA)
      config.crnchMint // mint
    );
    instructions.push(createATAIx);
  }

  // Update the config to point to the slash custody
  log.debug("Setting slash custody in config");
  const updateSlashCustodyIx = await coordinatorPoolProgram.methods
    .updateSlashCustody()
    .accounts({
      slashCustody: slashCustodyATA,
    })
    .instruction();
  instructions.push(updateSlashCustodyIx);

  const transaction = new Transaction().add(...instructions);
  const signature = await provider.sendAndConfirm(transaction);

  log.debug(`Slash custody created and set: ${signature}`);
  log.debug(`ATA Address: ${slashCustodyATA.toBase58()}`);

  return signature;
}

export async function advanceEpoch(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<string> {
  const { getCoordinatorPoolConfigPDA, getCoordinatorPoolConfig } = await import(
    "./coordinator-pool/coordinator-pool-proxy"
  );

  const configPDA = await getCoordinatorPoolConfigPDA(coordinatorPoolProgram);
  const config = await getCoordinatorPoolConfig(coordinatorPoolProgram);

  // Derive reward custody ATA
  const rewardCustodyAddress = getAssociatedTokenAddressSync(config.crnchMint, configPDA, true);

  const tx = await coordinatorPoolProgram.methods
    .advanceEpoch()
    .accountsPartial({
      coordinatorPoolData: config.coordinatorPoolData,
      coordinatorPoolConfig: configPDA,
      coordinatorPoolRewardCustody: rewardCustodyAddress,
    })
    .rpc();
  return tx;
}

export async function getCoordinatorPoolDataProxy(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<CoordinatorPoolDataProxy> {
  const coordinatorPoolDataProxy = await CoordinatorPoolDataProxy.createCoordinatorPoolDataProxy(
    coordinatorPoolProgram
  );
  return coordinatorPoolDataProxy;
}

export async function getCoordinatorPoolData(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<CoordinatorPoolData> {
  const proxy = await getCoordinatorPoolDataProxy(coordinatorPoolProgram);
  return await proxy.getData();
}

export type CoordinatorPoolConfigOptions = {
  rewardAuthority: Keypair;
  base_emission: BN;
  coordinatorMinActivationSelfstake: BN;
  coordinatorMinActiveStake: BN;
  coordinatorMaxEffectiveStake: BN;
  coordinatorFundPct: BN;
  stakerFundPct: BN;
};

export async function initializeCoordinatorPool(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  coordinatorPoolConfigOptions: CoordinatorPoolConfigOptions,
  crunchMint: PublicKey
): Promise<string> {
  const provider = coordinatorPoolProgram.provider as AnchorProvider;
  const connection = provider.connection;
  const lamports = await connection.getMinimumBalanceForRentExemption(COORDINATOR_POOL_DATA_SPACE);

  const instructions: TransactionInstruction[] = [];
  const { poolDataKeypair } = await withCreatePoolData(
    provider.wallet.publicKey,
    lamports,
    coordinatorPoolProgram.programId,
    instructions
  );

  //only here so build does not trip over unused variable
  log.debug(
    "rewardProgramAuthority",
    coordinatorPoolConfigOptions.rewardAuthority.publicKey.toBase58()
  );

  log.debug("poolDataKeypair", poolDataKeypair.publicKey.toBase58());

  const slashCustodyAddress = await getSlashCustodyAddress(coordinatorPoolProgram, crunchMint);
  instructions.push(
    await coordinatorPoolProgram.methods
      .initializePool(
        coordinatorPoolConfigOptions.rewardAuthority.publicKey,
        coordinatorPoolConfigOptions.base_emission,
        coordinatorPoolConfigOptions.coordinatorMinActivationSelfstake,
        coordinatorPoolConfigOptions.coordinatorMinActiveStake,
        coordinatorPoolConfigOptions.coordinatorMaxEffectiveStake,
        coordinatorPoolConfigOptions.coordinatorFundPct,
        coordinatorPoolConfigOptions.stakerFundPct
      )
      .accounts({
        payer: provider.wallet.publicKey,
        coordinatorPoolData: poolDataKeypair.publicKey,
        slashCustody: slashCustodyAddress,
      })
      .instruction()
  );

  const transaction = new Transaction().add(...instructions);

  // Sign transaction, broadcast, and confirm
  const blockhash = await connection.getLatestBlockhash();
  transaction.recentBlockhash = blockhash.blockhash;
  transaction.feePayer = provider.wallet.publicKey;

  // Sign with the poolData keypair first
  transaction.partialSign(poolDataKeypair);

  // Then sign with wallet
  const signed = await provider.wallet.signTransaction(transaction);
  const signature = await connection.sendRawTransaction(signed.serialize());
  log.debug("Transaction sent: ", signature);
  return signature;
}

export async function withCreatePoolData(
  payer: PublicKey,
  lamports: number,
  programId: PublicKey,
  instructions: TransactionInstruction[]
): Promise<{ poolDataPublicKey: PublicKey; poolDataKeypair: Keypair }> {
  const poolDataKp = Keypair.generate();

  instructions.push(
    SystemProgram.createAccount({
      fromPubkey: payer,
      newAccountPubkey: poolDataKp.publicKey,
      lamports: lamports,
      space: COORDINATOR_POOL_DATA_SPACE,
      programId: programId,
    })
  );

  return {
    poolDataPublicKey: poolDataKp.publicKey,
    poolDataKeypair: poolDataKp,
  };
}

export async function addCoordinatorToPoolData(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  coordinator: PublicKey
): Promise<string> {
  const tx = await coordinatorPoolProgram.methods.addCoordinator(coordinator).rpc();

  return tx;
}

export async function updateCoordinatorEmissionConfigInstruction(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  coordinator: PublicKey,
  coordinatorPct: bigint,
  stakerPct: bigint,
  crunchFundPct: bigint
): Promise<TransactionInstruction> {
  const { getCoordinatorPoolConfigPDA, getCoordinatorPoolConfig } = await import(
    "./coordinator-pool/coordinator-pool-proxy"
  );
  const { getSeasonsAddress } = await import("../pdas");

  const poolConfigPDA = await getCoordinatorPoolConfigPDA(coordinatorPoolProgram);
  const config = await getCoordinatorPoolConfig(coordinatorPoolProgram);
  const seasonsAddress = getSeasonsAddress();

  return await coordinatorPoolProgram.methods
    .updateCoordinatorEmissionConfig(
      new BN(coordinatorPct),
      new BN(stakerPct),
      new BN(crunchFundPct)
    )
    .accountsPartial({
      coordinator: coordinator,
      poolConfig: poolConfigPDA,
      coordinatorPoolData: config.coordinatorPoolData,
      seasons: seasonsAddress,
    })
    .instruction();
}

export type CoordinatorPoolService = {
  getCoordinatorPoolDataProxy: () => Promise<CoordinatorPoolDataProxy>;
};

type CoordinatorPoolContext = {
  program: Program<CoordinatorPool>;
};

export const CoordinatorPoolServiceWithContext = function (
  context: CoordinatorPoolContext
): CoordinatorPoolService {
  const { program } = context;

  const getCoordinatorPoolDataProxy = async (): Promise<CoordinatorPoolDataProxy> => {
    return await CoordinatorPoolDataProxy.createCoordinatorPoolDataProxy(program);
  };

  return {
    getCoordinatorPoolDataProxy,
  };
};

export const getCoordinatorPoolProgram = (provider: AnchorProvider) => {
  return new Program(CoordinatorPoolIDL as CoordinatorPool, provider);
};
