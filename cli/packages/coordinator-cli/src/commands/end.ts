import { BaseCommand } from "../../../../shared/index";
import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import log from "../../../../../lib/utils/logging";

export class EndCommand extends BaseCommand {
  private getCrunchService() {
    return CrunchServiceWithContext({
      program: this.program,
    });
  }

  async execute(crunchName: string): Promise<void> {
    try {
      const crunchService = this.getCrunchService();
      await crunchService.endCrunch(crunchName);
      log.info("Ended crunch", crunchName);
    } catch (error) {
      log.error("Error ending crunch:", error);
    }
  }
}
