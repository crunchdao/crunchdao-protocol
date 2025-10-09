import {Program, BN, AnchorProvider} from "@coral-xyz/anchor";
import { CoordinatorPool } from "@crunchdao/programs";
import { PublicKey } from "@solana/web3.js";

export const STAKING_POOL_CONFIG = "staking_pool_config";
export const DELEGATION_RECORD = "delegation_record";

//type CoordinatorPoolConfig = IdlAccounts<CoordinatorPool>["coordinatorPoolConfig"];



export async function initializeCoordinatorPool(
  coordinatorPoolProgram: Program<CoordinatorPool>,
  rewardProgramAuthority: PublicKey,
  y: BN
): Promise<string> {
  const provider = coordinatorPoolProgram.provider as AnchorProvider;
  const connection = provider.connection;
  const STAKING_POOL_DATA_SPACE = 2_000_008;

  console.log("rewardProgramAuthority: " + rewardProgramAuthority);
  console.log("y: " + y);
  // 2) rent
  const lamports = await connection.getMinimumBalanceForRentExemption(STAKING_POOL_DATA_SPACE);
  console.log("lamports: " + lamports);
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
    return "sdf";
}

export async function createPoolData(coordinatorPoolProgram: Program<CoordinatorPool>) {
  console.log("Creating pool data" + coordinatorPoolProgram.programId.toBase58());
}