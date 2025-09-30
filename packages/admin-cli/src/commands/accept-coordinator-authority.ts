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
      this.displayAction("Accepting coordinator authority");
      // This instructions should be allowed to be executed directly or as a proposal in multisig mode
      await this.executeOrProposeInstructions(async () => {
        return [await acceptCoordinatorAuthorityInstruction(this.program, this.getSigner())];
      }, "Accept coordinator authority transfer");
      this.displayActionComplete("Accept coordinator authority", this.isMultisigMode());
    } catch (error) {
      log.error("❌ Error accepting coordinator authority:", error);
      throw error;
    }
  }
}