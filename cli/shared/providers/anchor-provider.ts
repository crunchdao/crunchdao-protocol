import * as anchor from "@coral-xyz/anchor";
import { Connection } from "@solana/web3.js";
import { loadKeypair } from "../../../app/utils/keys";

export const NETWORKS = {
  localnet: "http://127.0.0.1:8899",
  devnet: "https://devnet.helius-rpc.com/?api-key=4d96182e-e611-482d-b8dc-c29b19dc8f7a",
  mainnet: "https://mainnet.helius-rpc.com/?api-key=4d96182e-e611-482d-b8dc-c29b19dc8f7a",
};

export function createAnchorProvider(network: string, walletKeypairPath: string) {
  const walletKeypair = loadKeypair(walletKeypairPath);
  const connection = new Connection(NETWORKS[network as keyof typeof NETWORKS], "confirmed");
  const walletWrapper = new anchor.Wallet(walletKeypair);

  return new anchor.AnchorProvider(connection, walletWrapper, {
    preflightCommitment: "confirmed",
  });
}
