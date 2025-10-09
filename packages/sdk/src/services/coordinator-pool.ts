import {Program, BN, AnchorProvider} from "@coral-xyz/anchor";
import { CoordinatorPool } from "@crunchdao/programs";
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";

export const STAKING_POOL_CONFIG = "staking_pool_config";
export const DELEGATION_RECORD = "delegation_record";

//type CoordinatorPoolConfig = IdlAccounts<CoordinatorPool>["coordinatorPoolConfig"];

const STAKING_POOL_DATA_SPACE = 2_000_008;

export async function initializeCoordinatorPool(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  rewardProgramAuthority: PublicKey,
  y: BN
): Promise<string> {
  const provider = coordinatorPoolProgram.provider as AnchorProvider;
  const connection = provider.connection;
  const lamports = await connection.getMinimumBalanceForRentExemption(STAKING_POOL_DATA_SPACE);

  const instructions: TransactionInstruction[] = [];
  const { poolDataKeypair } = await withCreatePoolData(
    provider.wallet.publicKey,
    lamports,
    coordinatorPoolProgram.programId,
    instructions
  );

  console.log("rewardProgramAuthority HELLOO", rewardProgramAuthority.toBase58());
  console.log("y", y.toString());
  console.log("lamports", lamports);
  console.log("instructions", instructions.length);
  console.log("poolDataKeypair", poolDataKeypair.publicKey.toBase58());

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
  console.log("Transaction sent: ", signature);
  return signature;

/*
  // 3) create the account
  const poolDataKp = Keypair.generate();
  const createIx = SystemProgram.createAccount({
    fromPubkey: provider.wallet.publicKey,
    newAccountPubkey: poolDataKp.publicKey,
    lamports,
    space: STAKING_POOL_DATA_SPACE,
    programId: coordinatorPoolProgram.programId, // must be owned by your program
  });
  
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
      space: STAKING_POOL_DATA_SPACE,
      programId: programId,
    })
  );

  return {
    poolDataPublicKey: poolDataKp.publicKey,
    poolDataKeypair: poolDataKp,
  };
}