import * as anchor from "@coral-xyz/anchor";
import { Connection } from "@solana/web3.js";
import { loadKeypair } from "../../../../../app/utils/keys";

export const NETWORKS = {
  localnet: "http://127.0.0.1:8899",
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
};

export function createAnchorProvider(network: string, walletKeypairPath: string) {
  const walletKeypair = loadKeypair(walletKeypairPath);
  const connection = new Connection(NETWORKS[network as keyof typeof NETWORKS], "confirmed");
  const walletWrapper = new anchor.Wallet(walletKeypair);

  return new anchor.AnchorProvider(connection, walletWrapper, {
    preflightCommitment: "confirmed",
  });
}