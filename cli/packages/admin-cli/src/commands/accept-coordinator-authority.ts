import { PublicKey } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import { Coordinator } from "../../../../../target/types/coordinator";
import { acceptCoordinatorAuthority, acceptCoordinatorAuthorityInstruction } from "../../../../../lib/services/coordinator.service";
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
      
      // Use the new instruction-based approach for better multisig support
      await this.executeOrProposeInstructions(async () => {
        // In multisig mode, use the multisig address as the signer
        const signer = this.isMultisigMode() ? this.multisigService!.multisigPda : undefined;
        return [await acceptCoordinatorAuthorityInstruction(this.program, signer)];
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