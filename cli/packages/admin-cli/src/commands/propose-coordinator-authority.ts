import { PublicKey } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import { Coordinator } from "../../../../../target/types/coordinator";
import { proposeCoordinatorAuthorityInstruction } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

export class ProposeCoordinatorAuthorityCommand extends BaseCommand {
  async execute(key: PublicKey): Promise<void> {
    try {
      log.info("You are handing over authority to:", key.toBase58());
      await this.executeOrProposeInstructions(async () => {
        return [await proposeCoordinatorAuthorityInstruction(this.program, key, this.getSigner())];
      });
      if(!this.isMultisigMode()) {
        log.info("Successfully proposed coordinator authority");
      } 
    } catch (error) {
      log.error("Error getting coordinator config:", error);
    }
  }
}