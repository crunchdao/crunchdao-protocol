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

// Space calculations based on MAX_COORDINATORS=30, MAX_ADDRESS_INDICES=10,000
const COORDINATOR_POOL_DATA_SPACE = 997_056; // 0.88 MB - 30 coordinators × 52 events with fund budgets
const EMISSION_CHECKPOINTS_BUFFER_SPACE = 207_456; // 0.18 MB - 30 coordinators × 12 checkpoints (520 bytes each)
const ADDRESS_INDEX_MAP_SPACE = 400_008; // 0.34 MB - 10,000 addresses at 36 bytes each (Pubkey + u32 index)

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

export async function advanceEpoch(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  epochsToProcess: number | BN = 1
): Promise<string> {
  const { getCoordinatorPoolConfigPDA, getCoordinatorPoolConfig } = await import(
    "./coordinator-pool/coordinator-pool-proxy"
  );

  const configPDA = await getCoordinatorPoolConfigPDA(coordinatorPoolProgram);
  const config = await getCoordinatorPoolConfig(coordinatorPoolProgram);

  // Derive reward custody ATA
  const rewardCustodyAddress = getAssociatedTokenAddressSync(config.crnchMint, configPDA, true);

  const epochsArg = BN.isBN(epochsToProcess) ? epochsToProcess : new BN(epochsToProcess);

  const tx = await coordinatorPoolProgram.methods
    .advanceEpoch(epochsArg)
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
  rewardAuthority: PublicKey;
  base_emission: BN;
  coordinatorMinActivationSelfstake: BN;
  coordinatorMinActiveStake: BN;
  coordinatorMaxEffectiveStake: BN;
  coordinatorFundPct: BN;
  stakerFundPct: BN;
  slashCustody: PublicKey;
};

export async function initializeCoordinatorPool(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  coordinatorPoolConfigOptions: CoordinatorPoolConfigOptions
): Promise<string> {
  const provider = coordinatorPoolProgram.provider as AnchorProvider;
  const connection = provider.connection;
  const poolDataLamports = await connection.getMinimumBalanceForRentExemption(
    COORDINATOR_POOL_DATA_SPACE
  );
  const emissionCheckpointsLamports = await connection.getMinimumBalanceForRentExemption(
    EMISSION_CHECKPOINTS_BUFFER_SPACE
  );
  const addressIndexMapLamports = await connection.getMinimumBalanceForRentExemption(
    ADDRESS_INDEX_MAP_SPACE
  );

  // Check if wallet has sufficient balance
  const totalLamportsNeeded =
    poolDataLamports + emissionCheckpointsLamports + addressIndexMapLamports;
  const walletBalance = await connection.getBalance(provider.wallet.publicKey);

  if (walletBalance < totalLamportsNeeded) {
    const shortfall = totalLamportsNeeded - walletBalance;
    const totalSol = totalLamportsNeeded / 1e9;
    const currentSol = walletBalance / 1e9;
    const shortfallSol = shortfall / 1e9;

    throw new Error(
      `Insufficient balance to initialize CoordinatorPool.\n` +
        `Required: ${totalSol.toFixed(9)} SOL (${totalLamportsNeeded} lamports)\n` +
        `  - Pool Data: ${(poolDataLamports / 1e9).toFixed(9)} SOL\n` +
        `  - Emission Checkpoints: ${(emissionCheckpointsLamports / 1e9).toFixed(9)} SOL\n` +
        `  - Address Index Map: ${(addressIndexMapLamports / 1e9).toFixed(9)} SOL\n` +
        `Current Balance: ${currentSol.toFixed(9)} SOL (${walletBalance} lamports)\n` +
        `Shortfall: ${shortfallSol.toFixed(9)} SOL (${shortfall} lamports)`
    );
  }

  // Create address index map in a separate transaction first (too large to fit with other accounts)
  const addressIndexMapInstructions: TransactionInstruction[] = [];
  const addressIndexMapBufferKeypair = await withCreateAddressIndexMap(
    provider.wallet.publicKey,
    addressIndexMapLamports,
    coordinatorPoolProgram.programId,
    addressIndexMapInstructions
  );

  const addressIndexMapTx = new Transaction().add(...addressIndexMapInstructions);
  const addressIndexMapBlockhash = await connection.getLatestBlockhash();
  addressIndexMapTx.recentBlockhash = addressIndexMapBlockhash.blockhash;
  addressIndexMapTx.feePayer = provider.wallet.publicKey;
  addressIndexMapTx.partialSign(addressIndexMapBufferKeypair);
  const signedAddressIndexMapTx = await provider.wallet.signTransaction(addressIndexMapTx);
  const addressIndexMapSignature = await connection.sendRawTransaction(
    signedAddressIndexMapTx.serialize()
  );
  log.debug("Address index map transaction sent: ", addressIndexMapSignature);

  // Wait for confirmation before proceeding
  await connection.confirmTransaction(
    {
      signature: addressIndexMapSignature,
      blockhash: addressIndexMapBlockhash.blockhash,
      lastValidBlockHeight: addressIndexMapBlockhash.lastValidBlockHeight,
    },
    "confirmed"
  );
  log.debug("Address index map created and confirmed");

  // Now create the main pool initialization transaction
  const instructions: TransactionInstruction[] = [];

  const { poolDataKeypair } = await withCreatePoolData(
    provider.wallet.publicKey,
    poolDataLamports,
    coordinatorPoolProgram.programId,
    instructions
  );

  const { emissionCheckpointsBufferKeypair } = await withCreateEmissionCheckpointsBuffer(
    provider.wallet.publicKey,
    emissionCheckpointsLamports,
    coordinatorPoolProgram.programId,
    instructions
  );

  //only here so build does not trip over unused variable
  log.debug("rewardProgramAuthority", coordinatorPoolConfigOptions.rewardAuthority.toBase58());

  log.debug("poolDataKeypair", poolDataKeypair.publicKey.toBase58());
  log.debug(
    "emissionCheckpointsBufferKeypair",
    emissionCheckpointsBufferKeypair.publicKey.toBase58()
  );
  log.debug("addressIndexMapBufferKeypair", addressIndexMapBufferKeypair.publicKey.toBase58());

  instructions.push(
    await coordinatorPoolProgram.methods
      .initializePool(
        coordinatorPoolConfigOptions.rewardAuthority,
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
        slashCustody: coordinatorPoolConfigOptions.slashCustody,
        emissionCheckpointsBuffer: emissionCheckpointsBufferKeypair.publicKey,
        addressIndexMap: addressIndexMapBufferKeypair.publicKey,
      })
      .instruction()
  );

  const transaction = new Transaction().add(...instructions);

  // Sign transaction, broadcast, and confirm
  const blockhash = await connection.getLatestBlockhash();
  transaction.recentBlockhash = blockhash.blockhash;
  transaction.feePayer = provider.wallet.publicKey;

  // Sign with the poolData and emissionCheckpointsBuffer keypairs first
  transaction.partialSign(poolDataKeypair, emissionCheckpointsBufferKeypair);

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

export async function setCoordinatorEmissionConfigInstruction(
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
    .setCoordinatorEmissionConfig(new BN(coordinatorPct), new BN(stakerPct), new BN(crunchFundPct))
    .accountsPartial({
      coordinator: coordinator,
      poolConfig: poolConfigPDA,
      coordinatorPoolData: config.coordinatorPoolData,
      seasons: seasonsAddress,
    })
    .instruction();
}

export async function withCreateEmissionCheckpointsBuffer(
  payer: PublicKey,
  lamports: number,
  programId: PublicKey,
  instructions: TransactionInstruction[]
): Promise<{
  emissionCheckpointsBufferPublicKey: PublicKey;
  emissionCheckpointsBufferKeypair: Keypair;
}> {
  const emissionCheckpointsBufferKp = Keypair.generate();

  instructions.push(
    SystemProgram.createAccount({
      fromPubkey: payer,
      newAccountPubkey: emissionCheckpointsBufferKp.publicKey,
      lamports: lamports,
      space: EMISSION_CHECKPOINTS_BUFFER_SPACE,
      programId: programId,
    })
  );

  return {
    emissionCheckpointsBufferPublicKey: emissionCheckpointsBufferKp.publicKey,
    emissionCheckpointsBufferKeypair: emissionCheckpointsBufferKp,
  };
}

export async function withCreateAddressIndexMap(
  payer: PublicKey,
  lamports: number,
  programId: PublicKey,
  instructions: TransactionInstruction[]
): Promise<Keypair> {
  const addressIndexMapBufferKp = Keypair.generate();

  instructions.push(
    SystemProgram.createAccount({
      fromPubkey: payer,
      newAccountPubkey: addressIndexMapBufferKp.publicKey,
      lamports: lamports,
      space: ADDRESS_INDEX_MAP_SPACE,
      programId: programId,
    })
  );

  return addressIndexMapBufferKp;
}

export async function addCoordinatorToPoolData(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  coordinator: PublicKey
): Promise<string> {
  const tx = await coordinatorPoolProgram.methods.addCoordinator(coordinator).rpc();

  return tx;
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
