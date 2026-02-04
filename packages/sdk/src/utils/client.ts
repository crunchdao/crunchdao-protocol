import { ConfirmOptions, Connection, PublicKey } from "@solana/web3.js";
import type { AnchorWallet } from "@solana/wallet-adapter-react";
import * as anchor from "@coral-xyz/anchor";

export type Network = "mainnet" | "devnet" | "localnet";

export type ClientConfig = {
  connection: Connection;
  wallet: AnchorWallet;
  confirmOptions?: ConfirmOptions;
  network?: Network;
  /** Override the owner/staker identity for PDA derivation (e.g., multisig vault).
   *  If not set, defaults to wallet.publicKey.
   *  The wallet is still used for signing transactions. */
  owner?: PublicKey;
};

export function clientConfigFromProgram(program: anchor.Program<any>): ClientConfig {
  return {
    connection: program.provider.connection,
    wallet: (program.provider as anchor.AnchorProvider).wallet,
  };
}
