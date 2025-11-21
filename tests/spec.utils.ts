import { Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import * as anchor from "@coral-xyz/anchor";
import { Coordinator, CoordinatorIDL, Staking, StakingIDL } from "@crunchdao/programs";
import { Prize, log, SEASONS_SEED } from "@crunchdao/sdk";
import { CoordinatorPool, CoordinatorPoolIDL } from "@crunchdao/programs";
import { getMint } from "@solana/spl-token";

const COORDINATOR_POOL_PROGRAM_ID = new PublicKey(CoordinatorPoolIDL.address);

import * as fs from "fs";
import { CRNCH_TOKEN } from "./spec.accounts.initialize";

export const convert_to_smallest_crunch_unit = async (connection: Connection, amount: number) => {
  const mint = await getMint(connection, CRNCH_TOKEN);
  return BigInt(Math.floor(amount * Math.pow(10, mint.decimals)));
};

export async function setupProgram(walletKeypair: Keypair) {
  let provider = anchor.AnchorProvider.env();
  const walletWrapper = new anchor.Wallet(walletKeypair);
  provider = new AnchorProvider(provider.connection, walletWrapper, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  return new Program<Coordinator>(CoordinatorIDL, provider);
}

// Helper to derive Seasons PDA
export const getSeasonsAddress = () => {
  const [seasonsPda] = PublicKey.findProgramAddressSync(
    [Buffer.from(SEASONS_SEED)],
    COORDINATOR_POOL_PROGRAM_ID
  );
  return seasonsPda;
};

export async function setupCoordinatorPoolProgram(walletKeypair: Keypair) {
  let provider = anchor.AnchorProvider.env();
  const walletWrapper = new anchor.Wallet(walletKeypair);
  provider = new AnchorProvider(provider.connection, walletWrapper, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  return new Program<CoordinatorPool>(CoordinatorPoolIDL, provider);
}

export async function setupStakingProgram(walletKeypair: Keypair) {
  let provider = anchor.AnchorProvider.env();
  const walletWrapper = new anchor.Wallet(walletKeypair);
  provider = new AnchorProvider(provider.connection, walletWrapper, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  return new Program<Staking>(StakingIDL, provider);
}

//set it to now
const LAST_PRIZE_TIMESTAMP = new Date().getTime();
const NUMBER_OF_PRIZES = 10;

const MODELS_IDS = ["id_1", "id_2"];

export const getLastPrizeTimestamp = async (): Promise<number> => LAST_PRIZE_TIMESTAMP;

type PrizeOptions = {
  model?: string | null;
  length?: number;
  prizeMultiplier?: number;
};

export const getPrizes = async ({
  model,
  length,
  prizeMultiplier,
}: PrizeOptions): Promise<Prize[]> => {
  //return a random list of N of prizes
  const numberOfPrizes = length ?? NUMBER_OF_PRIZES;
  const prizes: Prize[] = [];
  for (let i = 0; i < numberOfPrizes; i++) {
    prizes.push({
      prizeId: `prize_${i}`,
      model: model ?? MODELS_IDS[i % MODELS_IDS.length],
      prize: (i + 1) * (prizeMultiplier ?? 1),
      timestamp: Date.now(),
    });
  }
  return prizes;
};

export const signRemotePayer = async (transaction: Buffer) => {
  const backendSigner = Keypair.fromSecretKey(
    new Uint8Array(JSON.parse(fs.readFileSync("./accounts/deploy-keypair.json", "utf-8")))
  );

  // Decode and deserialize transaction
  log.debug("body.transaction", transaction);
  const tx = Transaction.from(transaction);
  log.debug("tx", tx);
  log.debug("backendSigner", backendSigner.publicKey.toBase58());
  // Overwrite fee payer with the backend's keypair
  tx.feePayer = backendSigner.publicKey;
  tx.partialSign(backendSigner);
  log.debug("tx", tx);
  log.debug("tx.signatures", tx.signatures);

  // Serialize the signed transaction
  const signedTx = tx.serialize({
    requireAllSignatures: false, // Allows unsigned transactions to be serialized
    verifySignatures: false,
  });
  return { signedTransaction: Buffer.from(signedTx).toString("base64") };
};
