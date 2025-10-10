import {Program, BN, AnchorProvider} from "@coral-xyz/anchor";
import { CoordinatorPool } from "@crunchdao/programs";
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { log } from "../utils";

export const COORDINATOR_POOL_CONFIG = "coordinator_pool_config";
export const DELEGATION_RECORD = "delegation_record";

//type CoordinatorPoolConfig = IdlAccounts<CoordinatorPool>["coordinatorPoolConfig"];

const COORDINATOR_POOL_DATA_SPACE = 2_000_008;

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

  instructions.push(await coordinatorPoolProgram.methods.initializePool(rewardProgramAuthority, y)
    .accounts({
        payer: provider.wallet.publicKey,
        poolData: poolDataKeypair.publicKey
    }).instruction());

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

/*
  // 3) create the account
  
  return await coordinatorPoolProgram.methods.initializePool(rewardProgramAuthority, y)
    .accounts({
        payer: provider.wallet.publicKey,
        configAccount,                 // staking config PDA
        poolData: poolDataKp.publicKey,
        poolConfig: poolConfigPda,     // PDA derived on chain
        systemProgram: SystemProgram.programId,
    }).rpc();*/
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

  const tx = await coordinatorPoolProgram.methods.setupCoordinatorStakingPoolAccount()
    .accounts({
      signer: signer.publicKey,
      stakingAccount: stakingAccount,
      newStakeAccountPositionsOption: null,
      currentStakeAccountPositionsOption: null,
    }).transaction();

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