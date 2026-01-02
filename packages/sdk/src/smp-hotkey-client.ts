import { AnchorProvider, Program, IdlAccounts } from "@coral-xyz/anchor";
import type { AnchorWallet } from "@solana/wallet-adapter-react";

import { Connection, PublicKey, TransactionSignature } from "@solana/web3.js";

import { Coordinator, CoordinatorIDL } from "@crunchdao/programs";
import { ClientConfig } from "./utils/client";
import { getHotkeyAddress } from "./pdas";

export type SmpHotkey = IdlAccounts<Coordinator>["smpHotkey"];

export class SmpHotkeyClient {
  private connection: Connection;
  private wallet: AnchorWallet;
  private provider: AnchorProvider;
  private coordinatorProgram: Program<Coordinator>;

  constructor(config: ClientConfig) {
    const { connection, wallet } = config;

    this.connection = connection;
    this.wallet = wallet;

    this.provider = new AnchorProvider(this.connection, this.wallet, {
      skipPreflight: true,
    });

    this.coordinatorProgram = new Program(CoordinatorIDL as Coordinator, this.provider);
  }

  async getHotkey(): Promise<SmpHotkey | null> {
    const hotkeyAddress = getHotkeyAddress(this.coordinatorProgram, this.wallet.publicKey);
    const hotkeyAddressAccount =
      this.coordinatorProgram.account.smpHotkey.fetchNullable(hotkeyAddress);
    return hotkeyAddressAccount;
  }

  async resetHotkey(): Promise<TransactionSignature> {
    const new_hotkey = PublicKey.unique();
    return this.coordinatorProgram.methods.resetHotkey(new_hotkey).rpc();
  }
}
