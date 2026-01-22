import { Program, BN, AnchorProvider } from "@coral-xyz/anchor";
import { CoordinatorPool, CoordinatorPoolIDL, Staking } from "@crunchdao/programs";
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
import { STAKING_POSITIONS_SEED } from "./staking";
import { getCoordinatorAddress } from "../pdas";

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
  const coordinatorAddress = getCoordinatorAddress(coordinator);
  const tx = await coordinatorPoolProgram.methods
    .addCoordinator(coordinator)
    .accountsPartial({
      coordinator: coordinatorAddress,
    })
    .rpc();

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

/**
 * Create a slash event for a coordinator
 * @param coordinatorPoolProgram - The coordinator pool program
 * @param coordinator - The coordinator public key
 * @param index - The slash event index (should match num_slash_events for this coordinator)
 * @param slashRatio - The slash ratio for the coordinator's own stake, in fixed-point format where 1,000,000 represents 100% (e.g., 10% = 100,000); valid range: 0–1,000,000.
 * @param delegateSlashRatio - The slash ratio for delegated stakes, in fixed-point format where 1,000,000 represents 100% (e.g., 10% = 100,000); valid range: 0–1,000,000.
 * @returns Transaction signature
 */
export async function createSlashEvent(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  coordinator: PublicKey,
  index: number,
  slashRatio: number,
  delegateSlashRatio: number
): Promise<string> {
  const tx = await coordinatorPoolProgram.methods
    .createSlashEvent(new BN(index), new BN(slashRatio), new BN(delegateSlashRatio))
    .accounts({
      coordinator: coordinator,
    })
    .rpc();

  return tx;
}

/**
 * Get the slash event index for a coordinator from the coordinator pool data
 * @param coordinatorPoolProgram - The coordinator pool program
 * @param coordinator - The coordinator public key
 * @returns The current number of slash events (which is the next index to use)
 */
export async function getNextSlashEventIndex(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  coordinator: PublicKey
): Promise<number> {
  const proxy = await getCoordinatorPoolDataProxy(coordinatorPoolProgram);
  const data = await proxy.getData();

  const coordinatorIndex = data.coordinators.findIndex((c) => c.equals(coordinator));

  if (coordinatorIndex === -1) {
    throw new Error(`Coordinator ${coordinator.toBase58()} not found in pool data`);
  }

  return Number(data.numSlashEvents[coordinatorIndex]);
}

/**
 * Slash a single delegation record
 * @param coordinatorPoolProgram - The coordinator pool program
 * @param stakingProgram - The staking program
 * @param coordinator - The coordinator public key
 * @param stakeAccount - The stake account public key
 * @param slashEventIndex - The slash event index to apply
 * @returns Transaction signature
 */
export async function slashDelegationRecord(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  stakingProgram: Program<Staking>,
  coordinator: PublicKey,
  stakeAccount: PublicKey,
  slashEventIndex: number
): Promise<string> {
  const { getCoordinatorPoolConfig } = await import("./coordinator-pool/coordinator-pool-proxy");

  const config = await getCoordinatorPoolConfig(coordinatorPoolProgram);

  // Get staking account info
  const stakeAccountData = await stakingProgram.account.stakingAccount.fetch(stakeAccount);
  const stakeAccountOwner = stakeAccountData.userKey;

  const stakePositionsAddress = await PublicKey.createWithSeed(
    stakeAccountOwner,
    STAKING_POSITIONS_SEED,
    stakingProgram.programId
  );

  const tx = await coordinatorPoolProgram.methods
    .slash(new BN(slashEventIndex))
    .accountsPartial({
      stakePositions: stakePositionsAddress,
      stakeAccountOwner: stakeAccountOwner,
      slashCustody: config.slashCustody,
      coordinator: coordinator,
    })
    .rpc();

  return tx;
}

/**
 * Get all delegation records for a coordinator by checking all staking accounts
 * @param connection - The Solana connection
 * @param stakingProgramId - The staking program ID
 * @param coordinatorPoolProgramId - The coordinator pool program ID
 * @param coordinator - The coordinator public key
 * @returns Array of stake accounts that have delegation records with this coordinator
 */
export async function getAllDelegationRecordsForCoordinator(
  stakingProgram: Program<Staking>,
  provider: AnchorProvider,
  coordinator: PublicKey
): Promise<Array<{ delegationRecord: PublicKey; stakeAccount: PublicKey }>> {
  const { getDelegationRecordAddress } = await import("../pdas");
  // Get all staking accounts
  const stakingAccounts = await stakingProgram.account.stakingAccount.all();

  const delegationRecords: Array<{ delegationRecord: PublicKey; stakeAccount: PublicKey }> = [];

  // For each staking account, check if a delegation record exists
  for (const stakeAccount of stakingAccounts) {
    try {
      const delegationRecordPDA = getDelegationRecordAddress(coordinator, stakeAccount.publicKey);

      // Check if the delegation record account exists
      const accountInfo = await provider.connection.getAccountInfo(delegationRecordPDA);

      if (accountInfo) {
        delegationRecords.push({
          delegationRecord: delegationRecordPDA,
          stakeAccount: stakeAccount.publicKey,
        });
      }
    } catch (e) {
      // Skip if there's an error
      log.error(`Error checking delegation record for ${stakeAccount.publicKey.toBase58()}:`, e);
    }
  }

  return delegationRecords;
}

/**
 * Propose a new reward program authority for the coordinator pool
 */
export async function proposeRewardProgramAuthorityInstruction(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  proposedAuthority: PublicKey,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await coordinatorPoolProgram.methods
    .proposeRewardProgramAuthority(proposedAuthority)
    .accounts({
      rewardProgramAuthority: signer,
    })
    .instruction();
}

/**
 * Accept the reward program authority for the coordinator pool
 */
export async function acceptRewardProgramAuthorityInstruction(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await coordinatorPoolProgram.methods
    .acceptRewardProgramAuthority()
    .accounts({
      proposedAuthority: signer,
    })
    .instruction();
}
