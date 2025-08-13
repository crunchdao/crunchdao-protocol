import { PublicKey } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import { Coordinator } from "../../../../../target/types/coordinator";
import { acceptCoordinatorAuthority } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

export class AcceptCoordinatorAuthorityCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      log.info("🚀 Accepting coordinator authority...");
      log.info(`   Wallet: ${this.provider.wallet.publicKey.toBase58()}`);
      log.info(`   Network: ${this.network}`);
      
      if (this.isMultisigMode()) {
        log.info(`   Mode: 🔒 Multisig Proposal`);
      } else {
        log.info(`   Mode: ⚡ Direct Execution`);
      }
      
      // Use the new executeOrPropose method
      await this.executeOrPropose(async () => {
        return await acceptCoordinatorAuthority(this.program);
      });
      
      if (!this.isMultisigMode()) {
        log.info("✅ Successfully accepted coordinator authority");
      }
    } catch (error) {
      log.error("❌ Error accepting coordinator authority:", error);
      throw error;
    }
  }
}