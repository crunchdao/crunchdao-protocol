import { Program, BN, AnchorProvider } from "@coral-xyz/anchor";
import { CoordinatorPool, CoordinatorPoolIDL } from "@crunchdao/programs";
import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { log } from "../utils";
import { IdlAccounts } from "@coral-xyz/anchor";

export const COORDINATOR_POOL_CONFIG = "coordinator_pool_config";
export const DELEGATION_RECORD = "delegation_record";
export const SEASONS_SEED = "seasons";

type CoordinatorPoolConfig = IdlAccounts<CoordinatorPool>["coordinatorPoolConfig"];
type CoordinatorPoolData = IdlAccounts<CoordinatorPool>["coordinatorPoolData"];

const COORDINATOR_POOL_DATA_SPACE = 2_000_008;

export async function advanceEpoch(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<string> {
  const tx = await coordinatorPoolProgram.methods.advanceEpoch().rpc();
  return tx;
}

export async function getCoordinatorPoolConfigPDA(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<PublicKey> {
  const [coordinatorPoolDataPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from(COORDINATOR_POOL_CONFIG)],
    coordinatorPoolProgram.programId
  );
  return coordinatorPoolDataPDA;
}

export async function getCoordinatorPoolConfig(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<CoordinatorPoolConfig> {
  return await coordinatorPoolProgram.account.coordinatorPoolConfig.fetch(
    await getCoordinatorPoolConfigPDA(coordinatorPoolProgram)
  );
}

export async function getCoordinatorPoolData(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<CoordinatorPoolData> {
  const config = await getCoordinatorPoolConfig(coordinatorPoolProgram);
  return await coordinatorPoolProgram.account.coordinatorPoolData.fetch(
    config.coordinatorPoolData
  );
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

  return {
    delegate,
    undelegate,
  };
};

export const getCoordinatorPoolProgram = (provider: AnchorProvider) => {
  return new Program(CoordinatorPoolIDL as CoordinatorPool, provider);
};
