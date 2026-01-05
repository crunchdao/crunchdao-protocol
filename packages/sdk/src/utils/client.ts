import { Connection } from "@solana/web3.js";
import type { AnchorWallet } from "@solana/wallet-adapter-react";

export type Network = "mainnet" | "devnet" | "localnet";

export type ClientConfig = {
  connection: Connection;
  network?: Network;
  wallet: AnchorWallet;
};
