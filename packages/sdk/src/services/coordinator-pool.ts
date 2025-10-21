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
import { CoordinatorPoolDataProxy, CoordinatorPoolData } from "./coordinator-pool/coordinator-pool-proxy";
import { getUserPositionsAccount } from "./staking";
export { getCoordinatorPoolConfigPDA, getCoordinatorPoolConfig } from "./coordinator-pool/coordinator-pool-proxy";
export { COORDINATOR_POOL_CONFIG } from "./coordinator-pool/constants";
export {SEASONS_SEED } from "./coordinator-pool/constants";
const COORDINATOR_POOL_DATA_SPACE = 2_000_008;

export async function advanceEpoch(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<string> {
  const tx = await coordinatorPoolProgram.methods.advanceEpoch().rpc();
  return tx;
}

export function getCoordinatorPoolDataProxy(
  coordinatorPoolProgram: Program<CoordinatorPool>
): CoordinatorPoolDataProxy {
  return new CoordinatorPoolDataProxy(coordinatorPoolProgram);
}

export async function getCoordinatorPoolData(
  coordinatorPoolProgram: Program<CoordinatorPool>
): Promise<CoordinatorPoolData> {
  const proxy = new CoordinatorPoolDataProxy(coordinatorPoolProgram);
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
  getCoordinatorPoolDataProxy: () => CoordinatorPoolDataProxy;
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

  async function undelegateAmount(
    amount: BN,
    coordinator: PublicKey
  ): Promise<string> {
    //fetch all positions and undelegate from the first one that has enough balance to cover the amount
    const walletPK = (program.provider as AnchorProvider).wallet.publicKey;
    const positions = await getUserPositionsAccount(walletPK);
    if (!positions) {
      throw new Error("No staking positions found for user");
    }
    else {
      for (let i = 0; i < positions.positions.length; i++) {
        const position = positions.positions[i];
        if (positions.positions[i].stakedAmount.gte(amount)) {
        const position = positions![i];
        if (position.stakedAmount.gte(amount)) {
          return await undelegate(i, amount, coordinator);
        }
      }
    }
    throw new Error("No position has enough balance to undelegate the requested amount");
  }
   
  const getCoordinatorPoolDataProxy = (): CoordinatorPoolDataProxy => new CoordinatorPoolDataProxy(program);

  return {
    delegate,
    undelegate,
    undelegateAmount,
    getCoordinatorPoolDataProxy
  };
};

export const getCoordinatorPoolProgram = (provider: AnchorProvider) => {
  return new Program(CoordinatorPoolIDL as CoordinatorPool, provider);
};
