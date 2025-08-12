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
      log.info(
        "Claiming authority:", this.provider.wallet
      );
      await acceptCoordinatorAuthority(this.program);
      log.info("Successfully accepted coordinator authority");
    } catch (error) {
      log.error("Error getting coordinator config:", error);
    }
  }
}