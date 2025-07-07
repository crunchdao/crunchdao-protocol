import { PublicKey } from "@solana/web3.js";
import { getCoordinator } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "@shared/commands/base-command";

export class GetCommand extends BaseCommand {
  async execute(owner: string): Promise<void> {
    try {
      const coordinator = await getCoordinator(this.program, new PublicKey(owner));
      log.info("Coordinator details:", coordinator);
    } catch (error) {
      log.error("Error fetching coordinator:", error);
    }
  }
}