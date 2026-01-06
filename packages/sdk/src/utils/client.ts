import { Connection } from "@solana/web3.js";
import type { AnchorWallet } from "@solana/wallet-adapter-react";
import * as anchor from "@coral-xyz/anchor";

export type Network = "mainnet" | "devnet" | "localnet";

export type ClientConfig = {
  connection: Connection;
  network?: Network;
  wallet: AnchorWallet;
};

export function clientConfigFromProgram(program: anchor.Program<any>): ClientConfig {
  return {
    connection: program.provider.connection,
    wallet: (program.provider as anchor.AnchorProvider).wallet,
  };
}
