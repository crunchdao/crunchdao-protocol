import { registerCoordinator } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/index";

export class RegisterCommand extends BaseCommand {
  async execute(name: string): Promise<void> {
    try {
      const tx = await registerCoordinator(this.program, name);
      log.info("Coordinator registered with transaction:", tx);
    } catch (error) {
      log.error("Error registering coordinator:", error);
    }
  }
}