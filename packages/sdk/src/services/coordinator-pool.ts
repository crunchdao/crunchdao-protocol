import { Program, BN, AnchorProvider } from "@coral-xyz/anchor";
import { CoordinatorPool, CoordinatorPoolIDL, StakingIDL } from "@crunchdao/programs";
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
const COORDINATOR_POOL_DATA_SPACE = 2_000_008;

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

export async function initializeCoordinatorPool(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  rewardProgramAuthority: PublicKey,
  y: BN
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
  log.debug("rewardProgramAuthority", rewardProgramAuthority.toBase58());
  log.debug("y", y.toString());

  log.debug("poolDataKeypair", poolDataKeypair.publicKey.toBase58());

  instructions.push(
    await coordinatorPoolProgram.methods
      .initializePool(rewardProgramAuthority, y)
      .accounts({
        payer: provider.wallet.publicKey,
        coordinatorPoolData: poolDataKeypair.publicKey,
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

export async function updateCoordinatorPoolAccount(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  coordinatorPoolData: PublicKey
): Promise<string> {
  const provider = coordinatorPoolProgram.provider as AnchorProvider;

  const tx = await coordinatorPoolProgram.methods
    .updateCoordinatorPoolAccount()
    .accountsPartial({
      rewardProgramAuthority: provider.wallet.publicKey,
      coordinatorPoolData,
    })
    .rpc();

  log.debug("Updated coordinator pool account to", coordinatorPoolData.toBase58());
  return tx;
}

export async function createCoordinatorPoolDataAccount(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<{ signature: string; poolDataPublicKey: PublicKey }> {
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

  instructions.push(
    await coordinatorPoolProgram.methods
      .updateCoordinatorPoolAccount()
      .accountsPartial({
        rewardProgramAuthority: provider.wallet.publicKey,
        coordinatorPoolData: poolDataKeypair.publicKey,
      })
      .instruction()
  );

  const transaction = new Transaction().add(...instructions);
  const blockhash = await connection.getLatestBlockhash();
  transaction.recentBlockhash = blockhash.blockhash;
  transaction.feePayer = provider.wallet.publicKey;

  transaction.partialSign(poolDataKeypair);

  const signed = await provider.wallet.signTransaction(transaction);
  const signature = await connection.sendRawTransaction(signed.serialize());

  log.debug("Created new coordinator pool data account", poolDataKeypair.publicKey.toBase58());
  log.debug("Transaction sent: ", signature);

  return {
    signature,
    poolDataPublicKey: poolDataKeypair.publicKey,
  };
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

export async function setupCoordinatorStakingPoolAccount(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  signer: Keypair,
  stakingAccount: PublicKey
): Promise<string> {
  const provider = coordinatorPoolProgram.provider as AnchorProvider;
  const connection = provider.connection;

  const tx = await coordinatorPoolProgram.methods
    .setupCoordinatorStakingPoolAccount()
    .accounts({
      signer: signer.publicKey,
      stakingAccount: stakingAccount,
      newStakeAccountOption: stakingAccount,
      currentStakeAccountOption: null,
    })
    .transaction();

  // Sign transaction, broadcast, and confirm
  const blockhash = await connection.getLatestBlockhash();
  tx.recentBlockhash = blockhash.blockhash;
  tx.feePayer = provider.wallet.publicKey;

  // Sign with the poolData keypair first
  tx.partialSign(signer);

  // Then sign with wallet
  const signed = await provider.wallet.signTransaction(tx);
  const signature = await connection.sendRawTransaction(signed.serialize());
  log.debug("Transaction sent: ", signature);
  return signature;
}

export async function addCoordinatorToPoolData(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  coordinator: PublicKey
): Promise<string> {
  const tx = await coordinatorPoolProgram.methods.addCoordinator(coordinator).rpc();

  return tx;
}

export type CoordinatorPoolService = {
  delegate: (amount: BN, coordinator: PublicKey) => Promise<string>;
  undelegate: (positionIndex: number, amount: BN, coordinator: PublicKey) => Promise<string>;
  claim: (coordinator: PublicKey) => Promise<string>;
  claimAll: () => Promise<{ coordinator: PublicKey; signature: string }[]>;
  getCoordinatorPoolDataProxy: () => Promise<CoordinatorPoolDataProxy>;
};

type CoordinatorPoolContext = {
  program: Program<CoordinatorPool>;
};

export const CoordinatorPoolServiceWithContext = function (
  context: CoordinatorPoolContext
): CoordinatorPoolService {
  const { program } = context;

  async function delegate(amount: BN, coordinator: PublicKey): Promise<string> {
    return await program.methods
      .delegate(amount)
      .accounts({
        coordinator,
      })
      .rpc();
  }

  async function undelegate(
    positionIndex: number,
    amount: BN,
    coordinator: PublicKey
  ): Promise<string> {
    return await program.methods
      .undelegate(positionIndex, amount)
      .accounts({
        coordinator,
      })
      .rpc();
  }

  async function claim(coordinator: PublicKey): Promise<string> {
    const provider = program.provider as AnchorProvider;
    const userKey = provider.wallet.publicKey;

    const stakingProgramId = new PublicKey(StakingIDL.address);

    // First derive the user's stake account
    const [userStakeAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from("staking_account"), userKey.toBuffer()],
      stakingProgramId
    );

    // Then derive the user's staking positions PDA from the stake account
    const [stakeAccountPositions] = PublicKey.findProgramAddressSync(
      [Buffer.from("staking_positions"), userStakeAccount.toBuffer()],
      stakingProgramId
    );

    return await program.methods
      .claim()
      .accounts({
        coordinator,
        stakeAccountPositions,
      })
      .rpc();
  }

  async function claimAll(): Promise<{ coordinator: PublicKey; signature: string }[]> {
    const proxy = await getCoordinatorPoolDataProxy();
    const coordinators = proxy.getCoordinators();

    const results: { coordinator: PublicKey; signature: string }[] = [];

    for (const coordinator of coordinators) {
      try {
        const signature = await claim(coordinator);
        results.push({ coordinator, signature });
        log.debug(`Claimed rewards for coordinator ${coordinator.toBase58()}: ${signature}`);
      } catch (error) {
        log.debug(`Failed to claim rewards for coordinator ${coordinator.toBase58()}: ${error}`);
      }
    }

    return results;
  }

  const getCoordinatorPoolDataProxy = async (): Promise<CoordinatorPoolDataProxy> => {
    return await CoordinatorPoolDataProxy.createCoordinatorPoolDataProxy(program);
  };

  return {
    delegate,
    undelegate,
    claim,
    getCoordinatorPoolDataProxy,
    claimAll,
  };
};

export const getCoordinatorPoolProgram = (provider: AnchorProvider) => {
  return new Program(CoordinatorPoolIDL as CoordinatorPool, provider);
};
