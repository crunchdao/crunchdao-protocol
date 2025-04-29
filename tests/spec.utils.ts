/* eslint-disable @typescript-eslint/no-require-imports */
import { Keypair, Transaction } from "@solana/web3.js";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import * as anchor from "@coral-xyz/anchor";
import { Coordinator } from "../target/types/coordinator";
import { Prize } from "../lib/services/types";

import * as fs from "fs";

import logger from "../lib/utils/logging";

const IDL = require("../target/idl/coordinator.json");

export async function setupProgram(walletKeypair: Keypair) {
  let provider = anchor.AnchorProvider.env();
  const walletWrapper = new anchor.Wallet(walletKeypair);
  provider = new AnchorProvider(provider.connection, walletWrapper, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  return new Program<Coordinator>(IDL, provider);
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
  logger.debug("body.transaction", transaction);
  const tx = Transaction.from(transaction);
  logger.debug("tx", tx);
  logger.debug("backendSigner", backendSigner.publicKey.toBase58());
  // Overwrite fee payer with the backend's keypair
  tx.feePayer = backendSigner.publicKey;
  tx.partialSign(backendSigner);
  logger.debug("tx", tx);
  logger.debug("tx.signatures", tx.signatures);

  // Serialize the signed transaction
  const signedTx = tx.serialize({
    requireAllSignatures: false, // Allows unsigned transactions to be serialized
    verifySignatures: false,
  });
  return { signedTransaction: Buffer.from(signedTx).toString("base64") };
};
