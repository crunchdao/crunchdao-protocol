import { AnchorProvider, Program, IdlAccounts } from "@coral-xyz/anchor";
import type { AnchorWallet } from "@solana/wallet-adapter-react";

import { Keypair, PublicKey, TransactionSignature } from "@solana/web3.js";

import { Coordinator, CoordinatorIDL } from "@crunchdao/programs";
import { ClientConfig } from "./utils/client";
import { getHotkeyAddress } from "./pdas";
import { getPriorityFeeMedian } from "./services/priorityfee";
import { CruncherServiceWithContext, CruncherService } from "./services/cruncher";

export type SmpHotkey = IdlAccounts<Coordinator>["smpHotkey"];

export type CruncherContext = {
  CRUNCH_FEE_RELAYER_WALLET?: PublicKey;
  remoteSigner?: (tx: Buffer) => Promise<{ signedTransaction: string }>;
};

export class SmpHotkeyClient {
  private wallet: AnchorWallet;
  private provider: AnchorProvider;
  private coordinatorProgram: Program<Coordinator>;
  private cruncherService: CruncherService;
  private cruncherContext: CruncherContext;

  constructor(config: ClientConfig, cruncherContext: CruncherContext) {
    const { connection, wallet } = config;

    this.wallet = wallet;

    this.provider = new AnchorProvider(connection, this.wallet, {
      skipPreflight: true,
    });

    this.coordinatorProgram = new Program(CoordinatorIDL as Coordinator, this.provider);
    this.cruncherContext = cruncherContext;

    this.cruncherService = CruncherServiceWithContext({
      program: this.coordinatorProgram,
      getPriorityFee: getPriorityFeeMedian,
      ...cruncherContext,
    });
  }

  async getHotkey(): Promise<SmpHotkey | null> {
    const hotkeyAccountPDA = getHotkeyAddress(this.coordinatorProgram, this.wallet.publicKey);
    return await this.coordinatorProgram.account.smpHotkey.fetchNullable(hotkeyAccountPDA);
  }

  async resetHotkey(): Promise<{ signature: TransactionSignature; hotkey: PublicKey }> {
    const hotkey = Keypair.generate().publicKey;
    const tx = await this.coordinatorProgram.methods
      .resetHotkey(hotkey)
      .accounts({
        payer: this.cruncherContext.CRUNCH_FEE_RELAYER_WALLET || this.wallet.publicKey,
      })
      .transaction();
    const signature = await this.cruncherService.useCrunchFeeRelayerWallet(tx);
    return { signature, hotkey };
  }
}
