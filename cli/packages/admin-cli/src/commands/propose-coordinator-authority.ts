import { PublicKey } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import { Coordinator } from "../../../../../target/types/coordinator";
import { getCoordinatorConfig, proposeCoordinatorAuthority } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

export class ProposeCoordinatorAuthorityCommand extends BaseCommand {
  async execute(key: PublicKey): Promise<void> {
    try {
      log.info(
        "Handing over authority to:",
        key
      );
      await proposeCoordinatorAuthority(this.program, key);
      log.info("Successfully proposed coordinator authority");
    } catch (error) {
      log.error("Error getting coordinator config:", error);
    }
  }
}