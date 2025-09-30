import { PublicKey } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import { Coordinator } from "../../../../../../target/types/coordinator";
import { proposeCoordinatorAuthorityInstruction } from "../../../../../../lib/services/coordinator.service";
import log from "../../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../../shared/commands/base-command";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

export class ProposeCoordinatorAuthorityCommand extends BaseCommand {
  async execute(key: PublicKey): Promise<void> {
    try {
      this.displayAction("Propose coordinator authority:", key.toBase58());
      await this.executeOrProposeInstructions(async () => {
        return [await proposeCoordinatorAuthorityInstruction(this.program, key, this.getSigner())];
      }, `Propose coordinator authority to ${key.toBase58()}`);

      this.displayActionComplete("Propose coordinator authority", this.isMultisigMode());
      
    } catch (error) {
      log.error("Error getting coordinator config:", error);
    }
  }
}