import { PublicKey } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import { Coordinator } from "../../../../../target/types/coordinator";
import { getCoordinatorConfig, getCoordinatorConfigAddress } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

export class ShowConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const config = await getCoordinatorConfig(this.program);
      log.info(
        "Coordinator config created on address:",
        getCoordinatorConfigAddress(this.program).toBase58()
      );
      log.info(
        "Coordinator config:",
        config
      );
    } catch (error) {
      log.error("Error getting coordinator config:", error);
    }
  }
}