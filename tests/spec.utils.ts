/* eslint-disable @typescript-eslint/no-require-imports */
import { Keypair } from "@solana/web3.js";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import * as anchor from "@coral-xyz/anchor";
import { Coordinator } from "../target/types/coordinator";
import { Prize } from "../lib/services/types";

const IDL = require("../target/idl/coordinator.json");

export async function setupProgram(walletKeypair: Keypair) {
  let provider = anchor.AnchorProvider.env();
  const walletWrapper = new anchor.Wallet(walletKeypair);
  provider = new AnchorProvider(provider.connection, walletWrapper);
  return new Program(IDL as Coordinator, provider);
}

//set it to now
const LAST_PRIZE_TIMESTAMP = new Date().getTime();
const NUMBER_OF_PRIZES = 10;

const PLAYER_IDS = ["id_1", "id_2"];

export const getLastPrizeTimestamp = async (): Promise<number> =>
  LAST_PRIZE_TIMESTAMP;

export const getPrizes = async (
  from: number,
  to: number,
  player?: string | null,
  length?: number
): Promise<Prize[]> => {
  //return a random list of N of prizes
  const numberOfPrizes = length ?? NUMBER_OF_PRIZES;
  const prizes: Prize[] = [];
  for (let i = 0; i < numberOfPrizes; i++) {
    prizes.push({
      prizeId: `prize_${i}`,
      player: player ?? PLAYER_IDS[i % PLAYER_IDS.length],
      prize: Math.floor(Math.random() * 10) + 1,
      timestamp: Date.now(),
    });
  }
  return prizes;
};
